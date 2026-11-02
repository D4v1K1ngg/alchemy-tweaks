// Ajustes avancados por alvo: prioridade persistente de CPU por .exe (IFEO), Control Flow Guard por .exe e MTU por interface.
// Leituras sao livres; escritas geram blocos com snapshot (mesmo mecanismo dos tweaks) e so rodam apos confirmacao na UI.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const q = s => `'${String(s).replace(/'/g, "''")}'`;
const IMG_RE = /^[A-Za-z0-9 _.()+\-]{1,120}\.exe$/i;
const PRIO = { 2: ['Normal', 'Normal'], 6: ['Acima do normal', 'AboveNormal'], 3: ['Alta', 'High'] };
const ifaceNames = new Set();

function ps(command) {
  return new Promise(resolve => {
    const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ErrorActionPreference='SilentlyContinue'; ${command}`], { windowsHide: true });
    let out = ''; p.stdout.on('data', d => (out += d)); p.on('close', () => resolve(out.trim()));
  });
}

function imageName(exePath) {
  const p = String(exePath || '').trim().replace(/^"|"$/g, '');
  if (!/\.exe$/i.test(p) || !fs.existsSync(p)) throw new Error('Selecione um .exe existente.');
  const name = path.basename(p);
  if (!IMG_RE.test(name)) throw new Error('Nome de executável não suportado.');
  return name;
}

// ---------- prioridade persistente (IFEO\PerfOptions) ----------
const prioKey = img => `HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Image File Execution Options\\${img}\\PerfOptions`;

async function prioStatus(exePath) {
  const img = imageName(exePath);
  const out = await ps(`(Get-ItemProperty -LiteralPath ${q(prioKey(img))}).CpuPriorityClass`);
  const v = out === '' ? null : Number(out);
  return { image: img, value: v, label: v == null ? 'Não configurada' : (PRIO[v]?.[0] || `Valor desconhecido (${v})`) };
}

function prioBlocks(exePath, value) {
  const img = imageName(exePath), key = prioKey(img), snap = `prio:${img}`, base = img.replace(/\.exe$/i, '');
  if (value == null) {   // remover regra
    return [{ id: snap, action: 'remove', script: `
$snap = Get-TweakRollbackSnapshot ${q(snap)}
if ($snap) { Restore-RegistryValueSnapshot -Path ${q(key)} -Name 'CpuPriorityClass' -Snapshot $snap.CpuPriorityClass; Remove-TweakRollbackSnapshot ${q(snap)} }
else { Remove-ItemProperty -LiteralPath ${q(key)} -Name 'CpuPriorityClass' -ErrorAction SilentlyContinue }
$k = ${q(key)}
if ((Test-Path -LiteralPath $k) -and -not (Get-Item -LiteralPath $k).GetValueNames() -and -not (Get-Item -LiteralPath $k).GetSubKeyNames()) { Remove-Item -LiteralPath $k -ErrorAction SilentlyContinue }` }];
  }
  if (!PRIO[value]) throw new Error('Prioridade inválida.');
  return [{ id: snap, action: 'apply', script: `
if (-not (Get-TweakRollbackSnapshot ${q(snap)})) {
  Set-TweakRollbackSnapshot ${q(snap)} @{ CpuPriorityClass = Get-RegistryValueSnapshot -Path ${q(key)} -Name 'CpuPriorityClass' }
}
if (-not (Test-Path -LiteralPath ${q(key)})) { New-Item -Path ${q(key)} -Force -ErrorAction Stop | Out-Null }
New-ItemProperty -LiteralPath ${q(key)} -Name 'CpuPriorityClass' -Value ${value} -PropertyType DWord -Force -ErrorAction Stop | Out-Null
if ((Get-ItemProperty -LiteralPath ${q(key)}).CpuPriorityClass -ne ${value}) { throw 'CpuPriorityClass nao foi gravado.' }
foreach ($p in @(Get-Process -Name ${q(base)} -ErrorAction SilentlyContinue)) { try { $p.PriorityClass = ${q(PRIO[value][1])} } catch { Write-Output ('Processo ' + $p.Id + ' aberto nao aceitou a prioridade agora: ' + $_.Exception.Message) } }` }];
}

// ---------- Control Flow Guard por executavel ----------
async function cfgStatus(exePath) {
  const img = imageName(exePath);
  // sem regra propria para o .exe o cmdlet devolve $null: vale a politica do sistema (NOTSET)
  const out = await ps(`if (-not (Get-Command Get-ProcessMitigation)) { 'INDISPONIVEL' } else { $m = Get-ProcessMitigation -Name ${q(img)}; if ($m) { [string]$m.CFG.Enable } else { 'NOTSET' } }`);
  return { image: img, state: out || 'INDISPONIVEL' };   // ON | OFF | NOTSET
}

function cfgBlocks(exePath, disable) {
  const img = imageName(exePath), snap = `cfg:${img}`;
  if (disable) return [{ id: snap, action: 'apply', script: `
if (-not (Get-Command Set-ProcessMitigation -ErrorAction SilentlyContinue)) { throw 'Set-ProcessMitigation indisponivel neste Windows.' }
$cur = Get-ProcessMitigation -Name ${q(img)}
if (-not (Get-TweakRollbackSnapshot ${q(snap)})) { Set-TweakRollbackSnapshot ${q(snap)} @{ CFG = $(if ($cur) { [string]$cur.CFG.Enable } else { 'NOTSET' }) } }
Set-ProcessMitigation -Name ${q(img)} -Disable CFG -ErrorAction Stop
if ([string](Get-ProcessMitigation -Name ${q(img)}).CFG.Enable -ne 'OFF') { throw 'CFG nao ficou desativado.' }` }];
  return [{ id: snap, action: 'remove', script: `
$snap = Get-TweakRollbackSnapshot ${q(snap)}
$was = if ($snap) { [string]$snap.CFG } else { 'NOTSET' }
if ($was -eq 'ON') { Set-ProcessMitigation -Name ${q(img)} -Enable CFG -ErrorAction Stop }
elseif ($was -eq 'OFF') { Set-ProcessMitigation -Name ${q(img)} -Disable CFG -ErrorAction Stop }
else { Set-ProcessMitigation -Name ${q(img)} -Remove -ErrorAction Stop }
if ($snap) { Remove-TweakRollbackSnapshot ${q(snap)} }` }];
}

// ---------- MTU ----------
async function interfaces() {
  // a interface da rota padrao vem primeiro: e a que o teste de MTU (via 1.1.1.1) realmente mede
  const out = await ps(`$def = (Get-NetRoute -DestinationPrefix '0.0.0.0/0' | Sort-Object RouteMetric | Select-Object -First 1).InterfaceIndex
@(Get-NetIPInterface -AddressFamily IPv4 | Where-Object { $_.ConnectionState -eq 'Connected' -and $_.InterfaceAlias -notmatch 'Loopback' } | Sort-Object { $_.InterfaceIndex -ne $def } | ForEach-Object { [pscustomobject]@{ name=$_.InterfaceAlias; mtu=[int]$_.NlMtu; isDefault=($_.InterfaceIndex -eq $def) } }) | ConvertTo-Json -Compress`);
  try { const l = [].concat(JSON.parse(out)); ifaceNames.clear(); l.forEach(i => ifaceNames.add(i.name)); return l; } catch { return []; }
}

function pingDf(size) {
  return new Promise(resolve => {
    const p = spawn('ping.exe', ['-n', '1', '-w', '1200', '-f', '-l', String(size), '1.1.1.1'], { windowsHide: true });
    let out = ''; p.stdout.on('data', d => (out += d));
    p.on('close', () => resolve(/(?:tempo|time)\s*[=<]\s*\d+\s*ms/i.test(out) && !/fragment/i.test(out.split('\n').find(l => /fragment/i.test(l)) || '')));
  });
}

// Maior payload que passa sem fragmentar (busca binaria) + 28 bytes de cabecalho IP/ICMP.
async function bestMtu() {
  if (!(await pingDf(1000))) return { error: 'Sem resposta do 1.1.1.1 — não foi possível medir o MTU.' };
  let lo = 1000, hi = 1472;
  while (lo < hi) { const mid = Math.ceil((lo + hi) / 2); (await pingDf(mid)) ? (lo = mid) : (hi = mid - 1); }
  return { mtu: lo + 28 };
}

function mtuBlocks(name, mtu) {
  if (!ifaceNames.has(name)) throw new Error('Interface desconhecida — atualize a lista.');
  const n = Number(mtu); if (!Number.isInteger(n) || n < 1280 || n > 1500) throw new Error('MTU deve estar entre 1280 e 1500.');
  const snap = `mtu:${name}`;
  return [{ id: snap, action: 'apply', script: `
if (-not (Get-TweakRollbackSnapshot ${q(snap)})) { Set-TweakRollbackSnapshot ${q(snap)} @{ Mtu = [int](Get-NetIPInterface -InterfaceAlias ${q(name)} -AddressFamily IPv4).NlMtu } }
netsh interface ipv4 set subinterface ${q(name)} mtu=${n} store=persistent
if ([int](Get-NetIPInterface -InterfaceAlias ${q(name)} -AddressFamily IPv4).NlMtu -ne ${n}) { throw 'MTU nao foi aplicado.' }` }];
}

function mtuRevertBlocks(name) {
  if (!ifaceNames.has(name)) throw new Error('Interface desconhecida — atualize a lista.');
  const snap = `mtu:${name}`;
  return [{ id: snap, action: 'remove', script: `
$snap = Get-TweakRollbackSnapshot ${q(snap)}
if (-not $snap) { throw 'Sem snapshot de MTU para esta interface: nada a reverter.' }
netsh interface ipv4 set subinterface ${q(name)} mtu=$([int]$snap.Mtu) store=persistent
Remove-TweakRollbackSnapshot ${q(snap)}` }];
}

module.exports = { prioStatus, prioBlocks, cfgStatus, cfgBlocks, interfaces, bestMtu, mtuBlocks, mtuRevertBlocks, imageName, PRIO };
