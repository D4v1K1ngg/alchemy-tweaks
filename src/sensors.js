// Sensores e testes de hardware. Leituras sao somente leitura; os dois testes (estresse termico da CPU e latencia do
// sistema) apenas geram carga temporaria em processos descartaveis, sem alterar nenhuma configuracao.
// Limites honestos: sem driver de sensores o Windows nao expoe a temperatura da CPU; a GPU so vem do nvidia-smi (NVIDIA).
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const lhm = require('./lhm');
const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
function ps(script, timeout = 30000) {
  return new Promise(resolve => {
    const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ErrorActionPreference='SilentlyContinue'; ${script}`], { windowsHide: true });
    let out = ''; const t = setTimeout(() => p.kill(), timeout);
    p.stdout.on('data', d => (out += d)); p.on('close', () => { clearTimeout(t); try { resolve(JSON.parse(out)); } catch { resolve(null); } });
  });
}

// ---------- GPU NVIDIA (nvidia-smi) ----------
const SMI_FIELDS = ['name', 'temperature.gpu', 'utilization.gpu', 'clocks.sm', 'clocks.max.sm', 'power.draw', 'power.limit', 'memory.used', 'memory.total', 'pstate', 'fan.speed', 'clocks_throttle_reasons.active'];
const REASONS = [[0x1, 'idle', 'GPU ociosa (normal)'], [0x2, 'appclock', 'Clock fixado por configuração'], [0x4, 'power', 'Limite de potência'], [0x8, 'hw', 'Redução por hardware'], [0x10, 'sync', 'Sync boost'],
  [0x20, 'sw_thermal', 'Redução térmica (software)'], [0x40, 'hw_thermal', 'Redução térmica (hardware)'], [0x80, 'brake', 'Freio de potência externo'], [0x100, 'display', 'Clock de display']];
const decodeReasons = hex => { const v = parseInt(String(hex).replace(/[^0-9a-fx]/gi, ''), 16) || 0; return REASONS.filter(([bit]) => v & bit).map(([, id, label]) => ({ id, label })); };

function parseSmi(line) {
  const f = String(line).trim().split(/\s*,\s*/);
  if (f.length < SMI_FIELDS.length) return null;
  return { name: f[0], temp: num(f[1]), util: num(f[2]), clock: num(f[3]), clockMax: num(f[4]), power: num(f[5]), powerLimit: num(f[6]), vramUsed: num(f[7]), vramTotal: num(f[8]), pstate: f[9], fan: num(f[10]), reasons: decodeReasons(f[11]) };
}

function gpu() {
  const bins = ['nvidia-smi', 'C:\\Program Files\\NVIDIA Corporation\\NVSMI\\nvidia-smi.exe'];
  const tryBin = i => new Promise(resolve => {
    if (i >= bins.length) {
      const a = lhm.current(), g = a.available && a.gpus[0];
      if (g) return resolve({ available: true, source: 'LibreHardwareMonitor', name: g.name, temp: g.temp, util: g.util, clock: g.clock, clockMax: null, power: g.power, powerLimit: null, vramUsed: g.vramUsed, vramTotal: g.vramTotal, pstate: '', fan: g.fan, fanRpm: g.fanRpm, reasons: [] });
      return resolve({ available: false, reason: lhm.installed() ? 'Sem leitura da GPU nos sensores avançados (execute como administrador).' : 'Sem nvidia-smi (placa NVIDIA com driver) e sem o componente de sensores avançados (npm run get-sensors).' });
    }
    execFile(bins[i], [`--query-gpu=${SMI_FIELDS.join(',')}`, '--format=csv,noheader,nounits'], { windowsHide: true, timeout: 8000 }, (err, out) => {
      const g = err ? null : parseSmi(String(out).split(/\r?\n/)[0]);
      g ? resolve({ available: true, source: 'nvidia-smi', ...g }) : resolve(tryBin(i + 1));
    });
  });
  return tryBin(0);
}

// ---------- CPU: clock e desempenho (contadores do Windows) ----------
const S_CPU = `$p = Get-CimInstance Win32_PerfFormattedData_Counters_ProcessorInformation -Filter "Name='_Total'"
[pscustomobject]@{ mhz = [int]($p.ProcessorFrequency * $p.PercentProcessorPerformance / 100); base = [int]$p.ProcessorFrequency; perf = [int]$p.PercentProcessorPerformance; util = [int]$p.PercentProcessorUtility; ofMax = [int]$p.PercentofMaximumFrequency } | ConvertTo-Json -Compress`;
const S_ZONE = `$z = @(Get-CimInstance -Namespace root/wmi -ClassName MSAcpi_ThermalZoneTemperature | ForEach-Object { [math]::Round($_.CurrentTemperature / 10 - 273.15, 1) })
[pscustomobject]@{ zones = $z } | ConvertTo-Json -Compress`;

async function cpu() {
  const [c, z] = await Promise.all([ps(S_CPU), ps(S_ZONE)]);
  const zones = (z && [].concat(z.zones || [])).filter(t => t > 0 && t < 120);
  const adv = lhm.current(), a = adv.available ? adv.cpu : null;
  if (a && a.temp != null) return { ...(c || {}), cores: os.cpus().length, temp: a.temp, hottestCore: a.hottestCore, power: a.power, tempZone: null, tempNote: `Temperatura de ${a.tempName} (LibreHardwareMonitor).` };
  return { ...(c || {}), cores: os.cpus().length, temp: null, tempZone: zones.length ? Math.max(...zones) : null,
    tempNote: zones.length ? 'Temperatura de zona ACPI (referência; pode não ser a do núcleo da CPU).' : lhm.installed() ? 'Sensores avançados instalados, mas sem leitura (execute como administrador).' : 'Temperatura da CPU indisponível sem o componente de sensores avançados (npm run get-sensors).' };
}

// ---------- resolucao do timer do sistema ----------
async function timer() {
  const r = await ps(`Add-Type -TypeDefinition 'using System;using System.Runtime.InteropServices;public class AlchNt{[DllImport("ntdll.dll")]public static extern int NtQueryTimerResolution(out uint min,out uint max,out uint cur);}'
$a=[uint32]0;$b=[uint32]0;$c=[uint32]0; [void][AlchNt]::NtQueryTimerResolution([ref]$a,[ref]$b,[ref]$c)
[pscustomobject]@{ coarse=$a/10000.0; finest=$b/10000.0; current=$c/10000.0 } | ConvertTo-Json -Compress`);
  return r;
}

// ---------- bateria (notebooks) ----------
function parseBattery(xml) {
  const tag = t => (String(xml).match(new RegExp(`<${t}>([^<]*)</${t}>`)) || [])[1];
  const design = num(tag('DesignCapacity')), full = num(tag('FullChargeCapacity'));
  if (!design || !full) return null;
  return { design, full, wearPct: Math.max(0, Math.round((1 - full / design) * 1000) / 10), cycles: num(tag('CycleCount')), chemistry: tag('Chemistry') || null, manufacturer: tag('Manufacturer') || null };
}
async function battery() {
  const has = await ps(`[pscustomobject]@{ b = [bool](Get-CimInstance Win32_Battery) } | ConvertTo-Json -Compress`);
  if (!has?.b) return { present: false };
  const file = path.join(os.tmpdir(), `alchemy-battery-${process.pid}.xml`);
  await new Promise(r => execFile('powercfg.exe', ['/batteryreport', '/xml', '/output', file], { windowsHide: true, timeout: 20000 }, () => r()));
  let xml = ''; try { xml = fs.readFileSync(file, 'utf8'); fs.unlinkSync(file); } catch {}
  return { present: true, ...(parseBattery(xml) || { error: 'Não foi possível ler o relatório de bateria.' }) };
}

// ---------- testes sob demanda ----------
let current = null;
const stopCurrent = () => { if (current) { current.cancelled = true; current.kill?.(); } };
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

// Estresse termico: todos os nucleos em 100% por N s enquanto amostra o clock a cada ~0.8 s.
function analyzeStress(samples) {
  const ok = samples.filter(s => s.mhz > 0);
  const last = ok.at(-1)?.t ?? 0;
  const early = ok.filter(s => s.t >= 1.5 && s.t <= 8), late = ok.filter(s => s.t >= last - 5);   // janelas por tempo: a amostragem leva ~1 s por leitura
  if (ok.length < 5 || !early.length || !late.length) return { verdict: 'unknown', text: 'Amostras insuficientes para concluir (use 20 s ou mais).' };
  const start = median(early.map(s => s.mhz)), end = median(late.map(s => s.mhz));
  const loaded = ok.filter(s => s.t >= 2), avgUtil = Math.round(loaded.reduce((a, s) => a + (s.util || 0), 0) / loaded.length), drop = start ? Math.round((start - end) / start * 1000) / 10 : 0;
  const peak = Math.max(...ok.map(s => s.mhz)), min = Math.min(...ok.map(s => s.mhz));
  let verdict = 'ok', text = `O clock se manteve estável sob carga total (${start} → ${end} MHz).`;
  if (avgUtil < 80) { verdict = 'unknown'; text = `A carga aplicada foi baixa (${avgUtil}% de uso): feche outros programas e repita para um resultado confiável.`; }
  else if (drop >= 12) { verdict = 'warn'; text = `O clock caiu ${drop}% sob carga (${start} → ${end} MHz). Sinal de limite de temperatura ou de potência: verifique o cooler, a pasta térmica, o fluxo de ar e o plano de energia.`; }
  else if (drop >= 5) { verdict = 'info'; text = `O clock caiu ${drop}% sob carga (${start} → ${end} MHz): redução leve, comum com limite de potência ou aquecimento gradual.`; }
  return { verdict, text, start, end, drop, peak, min, avgUtil };
}

async function cpuStress(seconds, emit) {
  if (current) throw new Error('Já existe um teste em andamento.');
  const ctl = { cancelled: false, kids: [], kill() { this.kids.forEach(k => { try { k.kill(); } catch {} }); } };
  current = ctl;
  const samples = [];
  try {
    const code = `const e=Date.now()+${(seconds + 2) * 1000};let x=0;while(Date.now()<e){x+=Math.sqrt(Math.random())}`;
    for (let i = 0; i < os.cpus().length; i++) ctl.kids.push(spawn(process.execPath, ['-e', code], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, windowsHide: true, stdio: 'ignore' }));
    const sampler = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `while ($true) { $p = Get-CimInstance Win32_PerfFormattedData_Counters_ProcessorInformation -Filter "Name='_Total'"; [pscustomobject]@{ mhz=[int]($p.ProcessorFrequency * $p.PercentProcessorPerformance / 100); util=[int]$p.PercentProcessorUtility } | ConvertTo-Json -Compress; Start-Sleep -Milliseconds 500 }`], { windowsHide: true });
    ctl.kids.push(sampler);
    let buf = ''; const t0 = Date.now();
    sampler.stdout.on('data', d => { buf += d; const lines = buf.split(/\r?\n/); buf = lines.pop(); for (const l of lines) { try { const s = { t: Math.round((Date.now() - t0) / 100) / 10, ...JSON.parse(l) }; samples.push(s); emit({ type: 'sample', ...s }); } catch {} } });
    while (Date.now() - t0 < seconds * 1000 && !ctl.cancelled) await new Promise(r => setTimeout(r, 250));
    ctl.kill();
    if (ctl.cancelled) return { cancelled: true };
    return { samples, ...analyzeStress(samples) };
  } finally { ctl.kill(); current = null; }
}

// Latencia/jitter do escalonador: laco ocupado em 1 nucleo medindo intervalos entre iteracoes; "buracos" longos
// indicam interrupcoes/DPCs de drivers ou outro processo tomando o nucleo.
const LAT_CODE = (ms) => `const end=process.hrtime.bigint()+${BigInt(ms)}n*1000000n;let prev=process.hrtime.bigint(),max=0,n=0,it=0;const b={us250:0,us500:0,ms1:0,ms2:0};let lost=0n;
while(prev<end){it++;const t=process.hrtime.bigint();const g=Number(t-prev)/1000;if(g>250){n++;lost+=BigInt(Math.round(g));if(g>250)b.us250++;if(g>500)b.us500++;if(g>1000)b.ms1++;if(g>2000)b.ms2++;if(g>max)max=g}prev=t}
console.log(JSON.stringify({iters:it,maxUs:Math.round(max),buckets:b,lostMs:Number(lost)/1000}))`;
function analyzeLatency(r, seconds) {
  const per = Math.round(r.buckets.us500 / seconds * 10) / 10;
  let verdict = 'ok', text = `Sem interrupções relevantes: maior pausa ${(r.maxUs / 1000).toFixed(2)} ms e ${per} pausas > 0,5 ms por segundo.`;
  // um unico pico isolado nao basta para alertar
  if ((r.maxUs >= 4000 && per >= 1) || per >= 20) { verdict = 'warn'; text = `Latência irregular: maior pausa ${(r.maxUs / 1000).toFixed(1)} ms e ${per} pausas > 0,5 ms por segundo. Costuma vir de drivers (rede, áudio, vídeo, USB), antivírus ou outro programa; feche aplicativos e repita, e atualize drivers.`; }
  else if (r.maxUs >= 1500 || per >= 5) { verdict = 'info'; text = `Algumas pausas acima do ideal: maior ${(r.maxUs / 1000).toFixed(2)} ms e ${per} pausas > 0,5 ms por segundo. Aceitável para a maioria dos jogos.`; }
  return { verdict, text, perSec500: per };
}
async function latencyTest(seconds, emit) {
  if (current) throw new Error('Já existe um teste em andamento.');
  const child = spawn(process.execPath, ['-e', LAT_CODE(seconds * 1000)], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, windowsHide: true });
  current = { cancelled: false, kill: () => child.kill() };
  const ctl = current; let out = '';
  child.stdout.on('data', d => (out += d));
  const t0 = Date.now(); const tick = setInterval(() => emit({ type: 'progress', pct: Math.min(100, Math.round((Date.now() - t0) / (seconds * 10))) }), 400);
  try {
    await new Promise(r => child.on('close', r));
    if (ctl.cancelled) return { cancelled: true };
    const r = JSON.parse(out.trim().split(/\r?\n/).pop());
    return { ...r, seconds, ...analyzeLatency(r, seconds) };
  } catch { return { error: 'O teste de latência falhou.' }; } finally { clearInterval(tick); current = null; }
}

module.exports = { gpu, cpu, timer, battery, cpuStress, latencyTest, stopCurrent, parseSmi, decodeReasons, parseBattery, analyzeStress, analyzeLatency };
