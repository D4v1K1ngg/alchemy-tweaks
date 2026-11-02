// Diagnostico de rede (somente leitura): adaptadores, ping rapido e teste de bufferbloat.
// Bufferbloat = latencia medida por conexoes TCP curtas enquanto a linha e saturada (download e upload)
// contra o endpoint publico de speed test da Cloudflare. Nada e alterado no sistema.
const net = require('net');
const { spawn } = require('child_process');

const TARGET = { host: '1.1.1.1', port: 443 };
const LOAD = { down: 'https://speed.cloudflare.com/__down?bytes=25000000', up: 'https://speed.cloudflare.com/__up' };

function ps(command) {
  return new Promise(resolve => {
    const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ErrorActionPreference='SilentlyContinue'; ${command}`], { windowsHide: true });
    let out = ''; p.stdout.on('data', d => (out += d)); p.on('close', () => resolve(out.trim()));
  });
}

async function adapters() {
  const out = await ps(`
    $gw = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' | Sort-Object RouteMetric | Select-Object -First 1).NextHop
    $up = @(Get-NetAdapter | Where-Object Status -eq 'Up' | ForEach-Object {
      $dns = @((Get-DnsClientServerAddress -InterfaceIndex $_.ifIndex -AddressFamily IPv4).ServerAddresses)
      [pscustomobject]@{ name=$_.Name; desc=$_.InterfaceDescription; speed=$_.LinkSpeed; media=[string]$_.PhysicalMediaType; dns=$dns }
    })
    [pscustomobject]@{ gateway=$gw; adapters=$up } | ConvertTo-Json -Compress -Depth 4`);
  try { const j = JSON.parse(out); j.adapters = [].concat(j.adapters || []); return j; } catch { return { gateway: null, adapters: [] }; }
}

// ping.exe: funciona em qualquer idioma do Windows (regex pega "tempo=12ms", "tempo<1ms", "time=12ms")
function ping(host, count = 10) {
  return new Promise(resolve => {
    const p = spawn('ping.exe', ['-n', String(count), '-w', '1500', host], { windowsHide: true });
    let out = ''; p.stdout.on('data', d => (out += d));
    p.on('close', () => {
      const rtts = [...out.matchAll(/(?:tempo|time)\s*([=<])\s*(\d+)\s*ms/gi)].map(m => (m[1] === '<' ? 0.5 : +m[2]));
      resolve(stats(rtts, count));
    });
  });
}

function stats(rtts, sent) {
  if (!rtts.length) return { host: null, sent, ok: 0, loss: 100, min: null, avg: null, max: null, jitter: null };
  const avg = rtts.reduce((a, b) => a + b, 0) / rtts.length;
  const jitter = rtts.length > 1 ? rtts.slice(1).reduce((a, v, i) => a + Math.abs(v - rtts[i]), 0) / (rtts.length - 1) : 0;
  const r = x => Math.round(x * 10) / 10;
  return { sent, ok: rtts.length, loss: Math.round((1 - rtts.length / sent) * 100), min: r(Math.min(...rtts)), avg: r(avg), max: r(Math.max(...rtts)), jitter: r(jitter) };
}

async function quick() {
  const info = await adapters();
  const targets = [...(info.gateway ? [{ label: 'Roteador', host: info.gateway }] : []), { label: 'Cloudflare', host: '1.1.1.1' }, { label: 'Google', host: '8.8.8.8' }];
  const results = await Promise.all(targets.map(async t => ({ ...t, ...(await ping(t.host, 10)) })));
  return { ...info, results };
}

// ---- bufferbloat ----
let current = null;

function rtt(timeout = 1500) {
  return new Promise(resolve => {
    const t0 = process.hrtime.bigint();
    const s = net.connect({ ...TARGET, timeout });
    const done = v => { s.destroy(); resolve(v); };
    s.once('connect', () => done(Number(process.hrtime.bigint() - t0) / 1e6));
    s.once('timeout', () => done(timeout)); s.once('error', () => done(null));
  });
}

function gradeFor(total) {
  const g = total < 5 ? ['A+', 'Elite — configuração perfeita para e-sports'] : total < 30 ? ['A', 'Excelente — latência mínima sob carga'] :
    total < 60 ? ['B', 'Bom — pequeno impacto com tráfego intenso'] : total < 100 ? ['C', 'Regular — lag perceptível em jogos competitivos sob tráfego'] :
    total < 150 ? ['D', 'Ruim — desempenho em jogos seriamente comprometido'] : ['F', 'Crítico — bufferbloat severo'];
  return { grade: g[0], description: g[1] };
}

async function bufferbloat(emit) {
  if (current) throw new Error('Já existe um teste em andamento.');
  const ctl = new AbortController();
  current = ctl;
  const phases = [['idle', 4000], ['down', 8000], ['up', 8000]];
  const samples = { idle: [], down: [], up: [] };
  const mbps = { down: 0, up: 0 };
  try {
    for (const [phase, ms] of phases) {
      if (ctl.signal.aborted) break;
      emit({ type: 'phase', phase });
      const phaseCtl = new AbortController();
      ctl.signal.addEventListener('abort', () => phaseCtl.abort(), { once: true });
      let bytes = 0; const t0 = Date.now(), loads = [];
      if (phase === 'down') for (let i = 0; i < 4; i++) loads.push((async () => {
        try { while (!phaseCtl.signal.aborted) { const r = await fetch(LOAD.down, { signal: phaseCtl.signal }); const rd = r.body.getReader(); for (;;) { const { done, value } = await rd.read(); if (done) break; bytes += value.length; } } } catch {}
      })());
      if (phase === 'up') { const body = Buffer.alloc(2 * 1024 * 1024, 1); for (let i = 0; i < 4; i++) loads.push((async () => {
        try { while (!phaseCtl.signal.aborted) { await fetch(LOAD.up, { method: 'POST', body, signal: phaseCtl.signal }); bytes += body.length; } } catch {}
      })()); }
      while (Date.now() - t0 < ms && !ctl.signal.aborted) {
        const v = await rtt();
        if (v != null) { samples[phase].push(v); emit({ type: 'sample', phase, ms: Math.round(v * 10) / 10 }); }
        await new Promise(r => setTimeout(r, 150));
      }
      phaseCtl.abort(); await Promise.allSettled(loads);
      if (phase !== 'idle') mbps[phase] = Math.round(bytes * 8 / ((Date.now() - t0) / 1000) / 1e6 * 10) / 10;
      // sem trafego de carga o resultado seria um falso "A+": aborta em vez de mentir
      if (phase !== 'idle' && !ctl.signal.aborted && mbps[phase] < 1) throw new Error(`Não foi possível gerar carga de ${phase === 'down' ? 'download' : 'upload'} (servidor de teste inacessível).`);
    }
    if (ctl.signal.aborted) return { cancelled: true };
    const s = k => stats(samples[k], samples[k].length);
    const idle = s('idle'), down = s('down'), up = s('up');
    if (!idle.ok) throw new Error('Sem conexão com a internet (1.1.1.1:443 inacessível).');
    const dBloat = Math.max(0, Math.round(((down.avg ?? idle.avg) - idle.avg) * 10) / 10);
    const uBloat = Math.max(0, Math.round(((up.avg ?? idle.avg) - idle.avg) * 10) / 10);
    return { idle, down, up, mbps, downloadBloat: dBloat, uploadBloat: uBloat, ...gradeFor(dBloat + uBloat), analysis: analyze(gradeFor(dBloat + uBloat).grade, dBloat, uBloat, idle) };
  } finally { current = null; }
}

const cancel = () => current?.abort();

// Diagnostico textual (portado do original, em blocos para a UI).
function analyze(grade, dBloat, uBloat, idle) {
  const causes = [], check = [], fix = [], gain = [];
  const jitter = idle.jitter ?? 0, ping = idle.avg ?? 0;
  if (dBloat > 50) { causes.push('Bufferbloat de download alto: o roteador não controla bem a fila de entrada quando a linha está cheia.'); check.push('Veja no roteador se TV, celular, console, launcher ou streaming consomem download durante o teste.'); fix.push('Ative QoS/Smart QoS e priorize seu PC. Se existir SQM/CAKE/FQ_CoDel, prefira essa opção.'); gain.push('Menos picos de ping quando alguém inicia downloads ou streaming.'); }
  if (uBloat > 50) { causes.push('Bufferbloat de upload alto: a fila de envio lota (pouco upload, backup em nuvem, câmeras, lives, torrents).'); check.push('Verifique OneDrive/Drive/Dropbox, câmeras IP, torrents ou backup em segundo plano.'); fix.push('Ative SQM/QoS limitando o upload a 70–90% do máximo real.'); gain.push('Melhor hit registration e voz no Discord com a casa usando a internet.'); }
  if (jitter > 10) { causes.push('Jitter elevado: sinais de Wi‑Fi fraco, interferência, cabo ruim ou roteador saturado.'); check.push('Se estiver no Wi‑Fi, teste no cabo; se já está no cabo, troque a porta LAN e use CAT5e/CAT6.'); fix.push('Para jogo competitivo, priorize conexão cabeada.'); gain.push('Menos microtravadas e teleporte de personagens.'); }
  if (ping > 50) { causes.push('Ping base alto: rota longa, congestionamento externo ou plano inadequado.'); check.push('Teste em horários diferentes e compare regiões de servidor.'); fix.push('Abra chamado no provedor com as evidências; avalie outro plano/provedor.'); gain.push('Reduz o ping base sem depender de tweaks do Windows.'); }
  if (!causes.length) causes.push('Nenhuma causa crítica detectada: latência base e resposta sob carga dentro do esperado.');
  const summary = { 'A+': 'Rede excelente para gaming competitivo; bufferbloat praticamente inexistente.', A: 'Rede muito boa; pouca variação sob carga.', B: 'Latência moderada sob carga; podem ocorrer lag spikes com uso simultâneo.', C: 'Bufferbloat relevante: a latência sobe além do ideal quando a rede está ocupada.', D: 'Bufferbloat severo; prejudica hitreg e tempo de reação.', F: 'Bufferbloat muito severo; o gargalo parece estar no roteador, no upload ou na saturação da rede.' }[grade];
  return { summary, causes, check, fix: [...new Set(fix)], gain, canFixLocal: ['B', 'C', 'D', 'F'].includes(grade),
    note: ['B', 'C', 'D', 'F'].includes(grade) ? 'Tweaks locais do Windows ajudam um pouco, mas o maior ganho costuma vir de QoS/SQM no roteador.' : '' };
}

module.exports = { adapters, quick, bufferbloat, cancel, ping, analyze, gradeFor };
