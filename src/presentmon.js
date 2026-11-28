// Analisador de jogo: captura FPS, 1% low, frametime e CPU/GPU busy com o PresentMon (Intel, codigo aberto) e interpreta o resultado.
// O PresentMon nao vem no repositorio: instale com `npm run get-presentmon -- --yes` (baixa so o .exe oficial e confere a assinatura).
// Exige administrador (rastreamento ETW). A captura nao altera nada: so le eventos de apresentacao de quadros.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const EXE = path.join(__dirname, '..', 'vendor', 'presentmon', 'PresentMon.exe');
const installed = () => fs.existsSync(EXE);
const info = () => { try { return JSON.parse(fs.readFileSync(path.join(path.dirname(EXE), 'SOURCE.json'), 'utf8')); } catch { return null; } };
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _.()+\-]{0,80}\.exe$/;

// ---------- CSV ----------
// O PresentMon 2.6 grava BOM no inicio e colunas "MsBetweenPresents", "MsCPUBusy", "MsGPUBusy"...; versoes/modos antigos usam
// "FrameTime", "CPUBusy", "msGPUActive". As chaves ficam em minusculas para aceitar todas as variantes.
function parseCsv(text) {
  const lines = String(text).replace(/^﻿/, '').split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return [];
  const head = lines[0].split(',').map(h => h.trim().toLowerCase());
  return lines.slice(1).map(l => { const c = l.split(','); const o = {}; head.forEach((h, i) => (o[h] = c[i])); return o; });
}
const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
const col = (r, ...names) => { for (const n of names) { const v = num(r[n.toLowerCase()]); if (v != null) return v; } return null; };
const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const pct = (sorted, p) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))] : null);
const r1 = x => (x == null ? null : Math.round(x * 10) / 10), r2 = x => (x == null ? null : Math.round(x * 100) / 100);

function analyze(rows, { refreshHz = null } = {}) {
  const ft = rows.map(r => col(r, 'MsBetweenPresents', 'FrameTime')).filter(v => v != null && v > 0 && v < 5000);
  if (ft.length < 30) return { ok: false, frames: ft.length, error: 'Poucos quadros capturados: o processo precisa estar visível e renderizando (em jogo, não no menu minimizado).' };
  const sorted = [...ft].sort((a, b) => a - b), n = sorted.length, total = ft.reduce((a, b) => a + b, 0);
  const worst = p => { const k = Math.max(1, Math.ceil(n * p)); return mean(sorted.slice(n - k)); };       // media dos piores p% quadros
  const med = pct(sorted, 0.5), avgFt = total / n;
  const busy = (...names) => mean(rows.map(r => col(r, ...names)).filter(v => v != null));
  const cpuBusy = busy('MsCPUBusy', 'CPUBusy'), cpuWait = busy('MsCPUWait', 'CPUWait'), gpuBusy = busy('MsGPUBusy', 'GPUBusy', 'MsGPUActive'), gpuWait = busy('MsGPUWait', 'GPUWait'), dispLat = busy('MsUntilDisplayed', 'DisplayLatency');
  const modes = {}; rows.forEach(r => { const m = r.presentmode; if (m && m !== 'NA') modes[m] = (modes[m] || 0) + 1; });
  const mode = Object.entries(modes).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const sync = mean(rows.map(r => col(r, 'SyncInterval')).filter(v => v != null));
  const hasDropCol = rows.some(r => r.dropped !== undefined);
  const dropped = hasDropCol ? rows.filter(r => /^(1|true)$/i.test(String(r.dropped))).length : null;
  const stutters = ft.filter(v => v > Math.max(med * 2.5, med + 8)).length;
  // serie para o grafico: no maximo ~240 pontos (maximo de cada janela, para nao esconder picos)
  const step = Math.max(1, Math.ceil(n / 240)), series = [];
  for (let i = 0; i < ft.length; i += step) series.push(r1(Math.max(...ft.slice(i, i + step))));
  const m = {
    ok: true, frames: n, seconds: r1(total / 1000), fpsAvg: r1(1000 / avgFt), fps1Low: r1(1000 / worst(0.01)), fps01Low: r1(1000 / worst(0.001)),
    ftAvg: r2(avgFt), ftP50: r2(med), ftP99: r2(pct(sorted, 0.99)), ftP999: r2(pct(sorted, 0.999)), ftMax: r2(sorted[n - 1]),
    cpuBusy: r2(cpuBusy), cpuWait: r2(cpuWait), gpuBusy: r2(gpuBusy), gpuWait: r2(gpuWait), displayLatency: r2(dispLat),
    mode, syncInterval: sync == null ? null : r1(sync), droppedPct: dropped == null ? null : r1(dropped / rows.length * 100), stutters, stutterPct: r1(stutters / n * 100), series,
  };
  return { ...m, ...interpret(m, refreshHz) };
}

// diagnostico em linguagem simples a partir das medias (funcao pura, testada)
function interpret(m, refreshHz) {
  const advice = []; let bound = 'unknown', title;
  const ft = m.ftAvg, g = m.gpuBusy != null ? m.gpuBusy / ft : null, c = m.cpuBusy != null ? m.cpuBusy / ft : null;
  const capped = (m.syncInterval != null && m.syncInterval >= 1) || (refreshHz && Math.abs(m.fpsAvg - refreshHz) / refreshHz < 0.03);
  if (g != null && g >= 0.85) { bound = 'gpu'; title = 'Gargalo de GPU'; advice.push('A GPU passa a maior parte de cada quadro ocupada: reduzir resolução, sombras ou ray tracing, ou ativar DLSS/FSR, aumenta o FPS. Mais CPU ou tweaks de Windows quase não ajudam aqui.'); }
  // colado no teto (V-Sync/taxa do monitor) nao da para saber a folga da CPU: cai no ramo "cap" abaixo
  else if (!capped && c != null && c >= 0.85 && (g == null || g < 0.7)) { bound = 'cpu'; title = 'Gargalo de CPU'; advice.push('A CPU (thread principal do jogo) é quem limita os quadros. Reduzir configurações gráficas não ajuda; ajudam fechar programas em segundo plano, o Modo Jogo automático e, se for o caso, memória mais rápida (EXPO/XMP).'); }
  else if (capped && (g == null || g < 0.7)) { bound = 'cap'; title = 'Limitado por V-Sync ou limitador de FPS'; advice.push('O FPS está preso em um teto (V-Sync, G-SYNC/FreeSync ou limitador do jogo) e sobra folga de CPU e GPU. É o comportamento esperado; para medir o máximo, desative o limite no jogo.'); }
  else if (g != null && c != null) { bound = 'balanced'; title = 'Carga equilibrada'; advice.push('CPU e GPU dividem o trabalho sem um gargalo claro nesta captura. Repita em uma cena mais pesada para ver qual limita primeiro.'); }
  else { title = 'Sem dados de CPU/GPU'; advice.push('Esta captura não trouxe tempos de CPU/GPU; mesmo assim os números de FPS e frametime acima valem.'); }
  if (m.ftP99 > m.ftP50 * 2) advice.push(`Há picos de frametime: o p99 (${m.ftP99} ms) é mais que o dobro da mediana (${m.ftP50} ms), com ${m.stutters} quadro(s) bem acima do normal. Sensação de travadinha costuma vir de shaders compilando, disco, memória cheia ou drivers (veja o Diagnóstico e o teste de latência).`);
  else advice.push('Frametime estável: o p99 está perto da mediana.');
  if (m.fps1Low < m.fpsAvg * 0.6) advice.push(`O 1% low (${m.fps1Low} FPS) é bem menor que a média (${m.fpsAvg} FPS): a média esconde quedas que você sente na partida.`);
  if (m.droppedPct != null && m.droppedPct >= 2) advice.push(`${m.droppedPct}% dos quadros não chegaram à tela (descartados).`);
  if (m.mode && /composed|copy/i.test(m.mode)) advice.push(`Modo de apresentação "${m.mode}": o DWM compõe a janela e soma latência. Tela cheia exclusiva ou "Independent Flip" costuma ter menos latência.`);
  return { bound, title, advice };
}

// ---------- processos candidatos ----------
function listWindowed() {
  return new Promise(resolve => {
    const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', "[Console]::OutputEncoding=[Text.Encoding]::UTF8; $a = @(Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { [pscustomobject]@{ name = $_.ProcessName + '.exe'; pid = $_.Id; title = [string]$_.MainWindowTitle } }); ConvertTo-Json -InputObject $a -Compress"], { windowsHide: true });
    let out = ''; p.stdout.on('data', d => (out += d));
    p.on('close', () => { try { resolve([].concat(JSON.parse(out)).filter(x => NAME_RE.test(x.name))); } catch { resolve([]); } });
  });
}

// ---------- captura ----------
let current = null;
const stop = () => { if (current) { current.cancelled = true; try { current.child.kill(); } catch {} } };

function capture({ process: proc, seconds = 30, refreshHz = null }, emit) {
  return new Promise((resolve, reject) => {
    if (!installed()) return reject(new Error('PresentMon não instalado (rode: npm run get-presentmon -- --yes).'));
    if (current) return reject(new Error('Já existe uma captura em andamento.'));
    if (!NAME_RE.test(String(proc || ''))) return reject(new Error('Nome de processo inválido.'));
    seconds = Math.min(300, Math.max(5, Math.round(seconds)));
    const csv = path.join(os.tmpdir(), `alchemy-pm-${process.pid}-${Date.now()}.csv`);
    const args = ['--process_name', proc, '--output_file', csv, '--timed', String(seconds), '--terminate_after_timed', '--no_console_stats', '--stop_existing_session', '--session_name', 'AlchemyTweaksCapture'];
    const child = spawn(EXE, args, { windowsHide: true });
    const ctl = current = { child, cancelled: false };
    const t0 = Date.now(); let err = '';
    child.stderr.on('data', d => (err += d)); child.stdout.on('data', d => (err += d));
    const tick = setInterval(() => emit({ type: 'tick', elapsed: (Date.now() - t0) / 1000, seconds }), 500);
    const guard = setTimeout(() => child.kill(), (seconds + 25) * 1000);
    child.on('error', e => { clearInterval(tick); clearTimeout(guard); current = null; reject(e); });
    child.on('close', () => {
      clearInterval(tick); clearTimeout(guard); current = null;
      let rows = []; try { rows = parseCsv(fs.readFileSync(csv, 'utf8')); } catch {}
      try { fs.unlinkSync(csv); } catch {}
      if (ctl.cancelled && rows.length < 30) return resolve({ cancelled: true });
      const res = analyze(rows, { refreshHz });
      if (!res.ok && /access|administrador|elevat|privil/i.test(err)) res.error = 'O PresentMon precisa de administrador para rastrear quadros. Reinicie o Alchemy Tweaks como administrador.';
      resolve({ process: proc, at: new Date().toISOString(), requestedSeconds: seconds, cancelled: ctl.cancelled, ...res });
    });
  });
}

module.exports = { EXE, installed, info, listWindowed, capture, stop, parseCsv, analyze, interpret };
