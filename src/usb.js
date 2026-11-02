// Perifericos USB: escaneia controladores xHCI (classificados por banco VID/DID: CPU / chipset / add-in)
// e mapeia mouse, teclado, controles e audio USB ate o controlador em que estao ligados. Scan = somente leitura.
// MSI: bloco de escrita separado (snapshot + reversao), usado so apos confirmacao na UI.
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const db = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'usb-db.json'), 'utf8'));
const VENDORS = { '1b21': 'ASMedia', '1106': 'VIA', '1b73': 'Fresco Logic', '1912': 'Renesas', '1b6f': 'Etron', '104c': 'Texas Instruments' };
const ID_RE = /^PCI\\VEN_[0-9A-Fa-f]{4}&DEV_[0-9A-Fa-f]{4}[A-Za-z0-9&_.\\-]*$/;

const scanScript = `
$ErrorActionPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8
$pnp = @(Get-PnpDevice -PresentOnly)
$ctrls = @($pnp | Where-Object { $_.InstanceId -match '^PCI\\\\' -and ("$($_.Class) $($_.FriendlyName) $($_.InstanceId)" -match '(?i)(xHCI|eXtensible|Extens[ií]vel|USB4|Thunderbolt|NHI|Host Controller|CC_0C03|Class_0C03)|(USB.*Controller)') } | Sort-Object InstanceId -Unique)
$ctrlIds = @{}; foreach ($c in $ctrls) { $ctrlIds[$c.InstanceId] = $true }
function Get-Msi($id) {
  $p = "HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\$id\\Device Parameters\\Interrupt Management"
  $m = (Get-ItemProperty -LiteralPath "$p\\MessageSignaledInterruptProperties").MSISupported
  $d = (Get-ItemProperty -LiteralPath "$p\\Affinity Policy").DevicePriority
  [pscustomobject]@{ msi = $m; priority = $d }
}
$outCtrls = @($ctrls | ForEach-Object { $m = Get-Msi $_.InstanceId; [pscustomobject]@{ id=$_.InstanceId; name=$_.FriendlyName; msi=$m.msi; priority=$m.priority } })
$cache = @{}
function Get-Parent($id) { if ($cache.ContainsKey($id)) { return $cache[$id] }; $p = (Get-PnpDeviceProperty -InstanceId $id -KeyName 'DEVPKEY_Device_Parent').Data; $cache[$id] = $p; $p }
$wanted = @($pnp | Where-Object { $_.Class -in 'Mouse','Keyboard' -or ($_.Class -eq 'HIDClass' -and $_.FriendlyName -match '(?i)game|joystick|controller|controlador') -or ($_.Class -eq 'MEDIA' -and $_.InstanceId -match '^USB\\\\') })
$devs = @(foreach ($w in $wanted) {
  $cur = $w.InstanceId; $usbNode = $null; $ctrl = $null
  for ($i=0; $i -lt 14 -and $cur; $i++) {
    if (-not $usbNode -and $cur -match '^USB\\\\VID_') { $usbNode = $cur }
    if ($ctrlIds.ContainsKey($cur)) { $ctrl = $cur; break }
    $cur = Get-Parent $cur
  }
  if (-not $usbNode) { continue }
  $desc = (Get-PnpDeviceProperty -InstanceId $usbNode -KeyName 'DEVPKEY_Device_BusReportedDeviceDesc').Data
  if (-not $desc) { $desc = (Get-PnpDevice -InstanceId $usbNode).FriendlyName }
  [pscustomobject]@{ kind=[string]$w.Class; name=[string]$desc; usbId=$usbNode; controller=$ctrl }
})
[pscustomobject]@{ controllers=$outCtrls; devices=$devs } | ConvertTo-Json -Compress -Depth 5`;

function classify(c) {
  const vid = (c.id.match(/VEN_([0-9A-Fa-f]{4})/) || [])[1]?.toLowerCase() || '';
  const did = (c.id.match(/DEV_([0-9A-Fa-f]{4})/) || [])[1]?.toLowerCase() || '';
  const out = { ...c, vid, did, chip: 1, type: 'CHIPSET', model: c.name, platform: `VID:${vid} DID:${did}`, usb: 'USB 3.x' };
  const apply = (e, chip, type, platform) => Object.assign(out, { chip, type, model: e.Name, platform: platform ?? e.Platform ?? out.platform, usb: e.USB || out.usb });
  if (vid === '8086') {
    if (db.IntelCpuIntegrated[did]) apply(db.IntelCpuIntegrated[did], 0, 'CPU');
    else if (db.IntelThunderbolt[did]) apply(db.IntelThunderbolt[did], 0, 'TB');
    else if (db.IntelPch[did]) apply(db.IntelPch[did], 1, 'CHIPSET');
    else Object.assign(out, { model: 'Intel USB Controller', platform: `PCH desconhecido (DID:${did})` });
  } else if (vid === '1022') {
    if (db.AmdCpuIntegrated[did]) apply(db.AmdCpuIntegrated[did], 0, 'CPU');
    else if (db.AmdChipset[did]) apply(db.AmdChipset[did], 1, 'CHIPSET');
    else Object.assign(out, { model: 'AMD USB Controller', platform: `Chipset desconhecido (DID:${did})` });
  } else if (db.ThirdParty[`${vid}:${did}`]) {
    const e = db.ThirdParty[`${vid}:${did}`]; apply(e, 1, 'ADDON', `PCIe Add-in Card (${e.Vendor})`);
  } else if (VENDORS[vid]) Object.assign(out, { type: 'ADDON', model: `${VENDORS[vid]} USB Controller`, platform: `PCIe Add-in Card (${VENDORS[vid]})` });
  out.msiLabel = out.msi === 1 ? 'MSI ativado' : out.msi === 0 ? 'Line-Based' : 'Desconhecido';
  out.priorityLabel = { 3: 'Alta', 2: 'Normal', 1: 'Baixa' }[out.priority] || 'Indefinida';
  return out;
}

let lastIds = new Set();

function scan() {
  return new Promise(resolve => {
    const ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', scanScript], { windowsHide: true });
    let out = ''; ps.stdout.on('data', d => (out += d));
    ps.on('close', () => {
      try {
        const j = JSON.parse(out);
        const controllers = [].concat(j.controllers || []).map(classify).sort((a, b) => a.chip - b.chip || a.model.localeCompare(b.model));
        lastIds = new Set(controllers.map(c => c.id));
        const byId = Object.fromEntries(controllers.map(c => [c.id.toLowerCase(), c]));
        // um aparelho fisico expoe varias interfaces (MI_00, MI_01...): agrupa por VID/PID + instancia
        const groups = new Map();
        for (const d of [].concat(j.devices || [])) {
          const m = d.usbId.toLowerCase().match(/^usb\\(vid_\w+&pid_\w+)(?:&mi_\d+)?\\(\d+&[0-9a-f]+)/);
          const key = m ? m[1] + m[2] : d.usbId.toLowerCase();
          const g = groups.get(key) || { name: d.name, kinds: new Set(), controller: d.controller };
          g.kinds.add(d.kind); groups.set(key, g);
        }
        const label = k => k.has('Mouse') ? 'Mouse' : k.has('Keyboard') ? 'Teclado' : k.has('MEDIA') ? 'Áudio' : 'Controle';
        const devices = [...groups.values()].map(g => {
          const c = byId[(g.controller || '').toLowerCase()];
          return { name: g.name, kind: label(g.kinds), chip: c?.chip ?? null, controllerModel: c?.model || null, controllerId: c?.id || null };
        }).sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name));
        const hasCpu = controllers.some(c => c.chip === 0);
        const advice = devices.filter(d => d.chip === 1 && /Mouse|Teclado/.test(d.kind)).length && hasCpu
          ? 'Seu mouse/teclado está em um controlador do chipset. Ligar em uma porta do controlador direto na CPU (CHIP 0) costuma reduzir a latência de entrada — consulte o manual da placa-mãe para saber quais portas são essas.' : '';
        resolve({ controllers, devices, advice });
      } catch (e) { resolve({ controllers: [], devices: [], error: 'Falha ao ler os controladores USB.' }); }
    });
  });
}

// Blocos de escrita MSI (aplicar/reverter) para uma instancia previamente escaneada.
function msiBlocks(instanceId, enable) {
  if (!ID_RE.test(instanceId) || !lastIds.has(instanceId)) throw new Error('Controlador desconhecido — faça um novo scan.');
  const q = s => `'${s.replace(/'/g, "''")}'`;
  const key = `msi:${instanceId}`;
  const base = `HKLM:\\SYSTEM\\CurrentControlSet\\Enum\\${instanceId}\\Device Parameters\\Interrupt Management`;
  const msiPath = `${base}\\MessageSignaledInterruptProperties`, affPath = `${base}\\Affinity Policy`;
  const apply = `
$msiPath = ${q(msiPath)}; $affPath = ${q(affPath)}
Set-TweakRollbackSnapshot ${q(key)} @{
  MSISupported   = Get-RegistryValueSnapshot -Path $msiPath -Name 'MSISupported'
  DevicePriority = Get-RegistryValueSnapshot -Path $affPath -Name 'DevicePriority'
}
if (-not (Test-Path -LiteralPath $msiPath)) { New-Item -Path $msiPath -Force -ErrorAction Stop | Out-Null }
if (-not (Test-Path -LiteralPath $affPath)) { New-Item -Path $affPath -Force -ErrorAction Stop | Out-Null }
New-ItemProperty -LiteralPath $msiPath -Name 'MSISupported' -Value 1 -PropertyType DWord -Force -ErrorAction Stop | Out-Null
New-ItemProperty -LiteralPath $affPath -Name 'DevicePriority' -Value 3 -PropertyType DWord -Force -ErrorAction Stop | Out-Null
if ((Get-ItemProperty -LiteralPath $msiPath).MSISupported -ne 1) { throw 'MSISupported nao foi gravado.' }`;
  const revert = `
$snap = Get-TweakRollbackSnapshot ${q(key)}
if (-not $snap) { throw 'Sem snapshot salvo para este controlador: nada a reverter.' }
Restore-RegistryValueSnapshot -Path ${q(msiPath)} -Name 'MSISupported' -Snapshot $snap.MSISupported
Restore-RegistryValueSnapshot -Path ${q(affPath)} -Name 'DevicePriority' -Snapshot $snap.DevicePriority
Remove-TweakRollbackSnapshot ${q(key)}`;
  return [{ id: key, action: enable ? 'apply' : 'remove', script: enable ? apply : revert }];
}

module.exports = { scan, msiBlocks, classify };
