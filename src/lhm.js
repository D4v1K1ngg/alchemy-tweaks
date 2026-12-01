// Sensores avancados via LibreHardwareMonitor (opcional): temperatura da CPU, ventoinhas, placa-mae e GPUs AMD/Intel.
// O componente NAO vem no repositorio: e instalado por `npm run get-sensors` (baixa a release oficial, mostra versao/tamanho/hash
// e so continua com --yes). Sem a DLL, tudo aqui degrada para "indisponivel" sem erro. A leitura roda em um PowerShell separado
// (somente leitura de sensores). Atencao: a biblioteca carrega um driver de kernel para ler registradores da CPU.
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const DIR = path.join(__dirname, '..', 'vendor', 'lhm');
const DLL = path.join(DIR, 'LibreHardwareMonitorLib.dll');
const installed = () => !process.env.ALCHEMY_NO_LHM && fs.existsSync(DLL);   // ALCHEMY_NO_LHM=1: nunca carrega a DLL (testes automatizados)
const info = () => { try { return JSON.parse(fs.readFileSync(path.join(DIR, 'SOURCE.json'), 'utf8')); } catch { return null; } };

const SCRIPT = (loop) => `$ErrorActionPreference = 'Stop'
$loop = ${loop ? '$true' : '$false'}
$c = $null
try {
  Add-Type -Path '${DLL.replace(/'/g, "''")}'
  $c = New-Object LibreHardwareMonitor.Hardware.Computer
  $c.IsCpuEnabled = $true; $c.IsGpuEnabled = $true; $c.IsMotherboardEnabled = $true; $c.IsControllerEnabled = $true
  $c.Open()
  while ($true) {
    $out = @()
    foreach ($h in $c.Hardware) {
      $h.Update(); $list = @()
      foreach ($s in $h.Sensors) { if ($s.Value -ne $null) { $list += [pscustomobject]@{ t = [string]$s.SensorType; n = [string]$s.Name; v = [math]::Round([double]$s.Value, 1) } } }
      foreach ($sh in $h.SubHardware) { $sh.Update(); foreach ($s in $sh.Sensors) { if ($s.Value -ne $null) { $list += [pscustomobject]@{ t = [string]$s.SensorType; n = [string]$s.Name; v = [math]::Round([double]$s.Value, 1) } } } }
      $out += [pscustomobject]@{ hw = [string]$h.Name; type = [string]$h.HardwareType; s = @($list) }
    }
    ConvertTo-Json -InputObject @($out) -Compress -Depth 5
    [Console]::Out.Flush()
    if (-not $loop) { break }
    Start-Sleep -Milliseconds 2000
  }
} catch {
  Write-Output ('{"error":"' + (($_.Exception.Message -replace '"', "'") -replace '[\\r\\n]+', ' ') + '"}')
} finally { if ($c) { try { $c.Close() } catch {} } }`;

// ---- resumo (funcao pura, testavel): transforma a lista bruta em campos que o app entende ----
const TEMP_PREF = [/tctl|tdie/i, /package/i, /core \(max\)/i, /cpu/i];
function summarize(raw) {
  const hw = Array.isArray(raw) ? raw : [];
  const val = (h, type, re) => h.s.find(s => s.t === type && re.test(s.n))?.v;
  const cpuH = hw.find(h => h.type === 'Cpu');
  let cpu = null;
  if (cpuH) {
    const temps = cpuH.s.filter(s => s.t === 'Temperature');
    const pref = TEMP_PREF.map(re => temps.find(s => re.test(s.n))).find(Boolean) || temps.sort((a, b) => b.v - a.v)[0];
    const cores = temps.filter(s => /^core #\d+|^ccd/i.test(s.n)).map(s => s.v);
    cpu = { name: cpuH.hw, temp: pref?.v ?? null, tempName: pref?.n ?? null, hottestCore: cores.length ? Math.max(...cores) : null, power: val(cpuH, 'Power', /package/i) ?? null, load: val(cpuH, 'Load', /total/i) ?? null };
  }
  const gpus = hw.filter(h => /^Gpu/.test(h.type)).map(h => ({
    name: h.hw, vendor: h.type.replace('Gpu', ''), temp: val(h, 'Temperature', /core|gpu/i) ?? h.s.find(s => s.t === 'Temperature')?.v ?? null,
    util: val(h, 'Load', /core|gpu/i) ?? null, clock: val(h, 'Clock', /core|gpu/i) ?? null, power: val(h, 'Power', /./) ?? null,
    fan: val(h, 'Control', /fan/i) ?? null, fanRpm: val(h, 'Fan', /./) ?? null, vramUsed: val(h, 'SmallData', /memory used/i) ?? null, vramTotal: val(h, 'SmallData', /memory total/i) ?? null,
  }));
  const fans = hw.flatMap(h => h.s.filter(s => s.t === 'Fan' && !/^Gpu/.test(h.type)).map(s => ({ name: s.n, rpm: s.v, source: h.hw })));
  const board = hw.filter(h => /Motherboard|SuperIO|EmbeddedController/.test(h.type)).flatMap(h => h.s.filter(s => s.t === 'Temperature').map(s => ({ name: s.n, temp: s.v })));
  return { cpu, gpus, fans, board };
}

// ---- leitura unica (usada pelo diagnostico) ----
function readOnce(timeout = 25000) {
  return new Promise(resolve => {
    if (!installed()) return resolve({ available: false, reason: 'Componente de sensores avançados não instalado (rode: npm run get-sensors).' });
    const file = path.join(os.tmpdir(), `alchemy-lhm-${process.pid}-${Date.now()}.ps1`);
    fs.writeFileSync(file, '﻿' + SCRIPT(false), 'utf8');
    const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true });
    let out = ''; const t = setTimeout(() => p.kill(), timeout);
    p.stdout.on('data', d => (out += d));
    p.on('close', () => { clearTimeout(t); fs.unlink(file, () => {}); resolve(parse(out)); });
  });
}
function parse(out) {
  try {
    const j = JSON.parse(String(out).trim().split(/\r?\n/).pop());
    if (j && j.error) return { available: false, reason: `Falha ao iniciar os sensores: ${j.error}. Verifique se o app está como administrador e se o antivírus não bloqueou o driver.` };
    return { available: true, ...summarize(j), at: Date.now() };
  } catch { return { available: false, reason: 'Os sensores não responderam (execute como administrador).' }; }
}

// ---- leitura continua (pagina Hardware): um processo vive enquanto houver quem use ----
let proc = null, last = null, users = 0, runs = 0;
function start() {
  users++;
  if (proc || !installed()) return;
  // arquivo proprio por processo: o fim de um antigo nao pode apagar o script nem derrubar a referencia do novo
  const file = path.join(os.tmpdir(), `alchemy-lhm-loop-${process.pid}-${++runs}.ps1`);
  fs.writeFileSync(file, '﻿' + SCRIPT(true), 'utf8');
  const mine = proc = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', file], { windowsHide: true });
  let buf = '';
  mine.stdout.on('data', d => { if (proc !== mine) return; buf += d; const lines = buf.split(/\r?\n/); buf = lines.pop(); for (const l of lines) if (l.trim()) last = parse(l); });
  mine.on('close', () => { if (proc === mine) proc = null; fs.unlink(file, () => {}); });
}
function stop() { users = Math.max(0, users - 1); if (!users) stopAll(); }
// parado: a leitura antiga não vale mais (a tela mostra "lendo" até chegar uma nova)
function stopAll() { users = 0; if (proc) { proc.kill(); proc = null; last = null; } }
const current = () => (!installed() ? { available: false, reason: 'Componente de sensores avançados não instalado (rode: npm run get-sensors).' } : last || { available: false, pending: true, reason: 'Iniciando os sensores…' });

const setSnapshot = snap => { last = snap; };   // a leitura unica do diagnostico alimenta o mesmo cache

module.exports = { setSnapshot, installed, info, readOnce, start, stop, stopAll, current, summarize, parse, DIR, DLL };
