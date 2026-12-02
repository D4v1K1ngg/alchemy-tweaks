// Ficha do PC para a IA: o que o diagnóstico não mostra (placa-mãe, BIOS, driver de vídeo, telas, memória, Windows e
// falhas recentes com os códigos). Somente leitura, tudo local; sem números de série, nomes de usuário, IP ou MAC.
const { spawn } = require('child_process');

const SCRIPT = `
$ErrorActionPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8
$bb = Get-CimInstance Win32_BaseBoard; $bios = Get-CimInstance Win32_BIOS; $os = Get-CimInstance Win32_OperatingSystem
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$gpus = @(Get-CimInstance Win32_VideoController | Where-Object { $_.Name -notmatch 'Basic|Remote|Virtual|Parsec|Meta' } | ForEach-Object {
  @{ name = $_.Name; driver = $_.DriverVersion; date = $(if ($_.DriverDate) { $_.DriverDate.ToString('yyyy-MM-dd') }); w = $_.CurrentHorizontalResolution; h = $_.CurrentVerticalResolution; hz = $_.CurrentRefreshRate } })
$mem = @(Get-CimInstance Win32_PhysicalMemory | ForEach-Object { @{ gb = [math]::Round($_.Capacity / 1GB); speed = $_.ConfiguredClockSpeed; maker = $_.Manufacturer; part = ([string]$_.PartNumber).Trim(); slot = $_.DeviceLocator } })
$since = (Get-Date).AddDays(-30)
$ev = @(Get-WinEvent -FilterHashtable @{ LogName='System'; StartTime=$since; Id=41,1001,4101,18,19,47,7,51,153 } -MaxEvents 200 | Where-Object {
  ($_.Id -eq 41 -and $_.ProviderName -eq 'Microsoft-Windows-Kernel-Power') -or ($_.Id -eq 1001 -and $_.ProviderName -like '*SystemErrorReporting*') -or ($_.Id -eq 4101 -and $_.ProviderName -eq 'Display') -or ($_.ProviderName -eq 'Microsoft-Windows-WHEA-Logger') -or ($_.Id -in 7,51,153 -and $_.ProviderName -in 'disk','storahci','stornvme') } | Select-Object -First 12 | ForEach-Object {
  $code = $null
  if ($_.Id -eq 41) { $code = [int]$_.Properties[0].Value }
  elseif ($_.Id -eq 1001) { $code = ([regex]::Match([string]$_.Properties[0].Value, '0x[0-9a-fA-F]+')).Value }
  @{ id = $_.Id; source = $_.ProviderName; at = $_.TimeCreated.ToString('yyyy-MM-dd HH:mm'); code = "$code" } })
[pscustomobject]@{
  board = ("$($bb.Manufacturer) $($bb.Product)").Trim(); bios = $bios.SMBIOSBIOSVersion; biosDate = $(if ($bios.ReleaseDate) { $bios.ReleaseDate.ToString('yyyy-MM-dd') })
  os = $os.Caption; build = $os.BuildNumber; installed = $(if ($os.InstallDate) { $os.InstallDate.ToString('yyyy-MM-dd') })
  uptimeH = [math]::Round(((Get-Date) - $os.LastBootUpTime).TotalHours)
  cpu = ($cpu.Name -replace '\\s+', ' ').Trim(); cores = $cpu.NumberOfCores; threads = $cpu.NumberOfLogicalProcessors; socket = $cpu.SocketDesignation
  gpus = $gpus; memory = $mem; events = $ev
} | ConvertTo-Json -Compress -Depth 4`;

const list = v => (v == null ? [] : [].concat(v));
// versão do driver da NVIDIA como o fabricante escreve (32.0.15.6094 -> 560.94)
const nvidia = v => { const d = String(v || '').replace(/\./g, ''); return d.length >= 5 ? `${Number(d.slice(-5, -2))}.${d.slice(-2)}` : v; };
function event(e) {
  const code = e.code && e.code !== '0' ? e.code : '';
  if (e.id === 41) return `${e.at}: reinício sem desligar direito (Kernel-Power 41, ${code ? `BugcheckCode ${code}, ou seja 0x${Number(code).toString(16).toUpperCase()}` : 'BugcheckCode 0: sem tela azul registrada'})`;
  if (e.id === 1001) return `${e.at}: tela azul${code ? `, código ${code}` : ''}`;
  if (e.id === 4101) return `${e.at}: driver de vídeo parou e foi recuperado (4101)`;
  if (/WHEA/.test(e.source)) return `${e.at}: erro de hardware WHEA (evento ${e.id})`;
  return `${e.at}: aviso de disco (${e.source}, evento ${e.id})`;
}

// texto curto que vai para a IA; função pura
function text(d) {
  if (!d) return '';
  const gpus = list(d.gpus).map(g => `${g.name}, driver ${/nvidia|geforce/i.test(g.name) ? nvidia(g.driver) : g.driver}${g.date ? ` de ${g.date}` : ''}${g.w ? `, tela em ${g.w}x${g.h} a ${g.hz} Hz` : ''}`);
  const mem = list(d.memory), ev = list(d.events);
  return [
    `Placa-mãe ${d.board || 'não informada'}; BIOS ${d.bios || '?'}${d.biosDate ? ` de ${d.biosDate}` : ''}.`,
    `${d.os} (build ${d.build})${d.installed ? `, instalado em ${d.installed}` : ''}; ligado há ${d.uptimeH} h.`,
    `Processador ${d.cpu}, ${d.cores} núcleos e ${d.threads} threads${d.socket ? `, soquete ${d.socket}` : ''}.`,
    `Vídeo: ${gpus.join(' | ') || 'não informado'}.`,
    mem.length ? `Memória: ${mem.map(m => `${m.gb} GB a ${m.speed} MHz ${m.maker || ''} ${m.part || ''} (${m.slot})`.replace(/\s+/g, ' ')).join(' | ')}.` : '',
    ev.length ? `Falhas registradas pelo Windows nos últimos 30 dias: ${ev.map(event).join('; ')}.` : 'O Windows não registrou telas azuis, reinícios inesperados, erros WHEA, de vídeo ou de disco nos últimos 30 dias.',
  ].filter(Boolean).join(' ');
}

let cache = null, at = 0;
function read(timeout = 25000) {
  if (cache && Date.now() - at < 10 * 60e3) return Promise.resolve(cache);
  return new Promise(resolve => {
    const ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT], { windowsHide: true });
    let out = ''; const t = setTimeout(() => ps.kill(), timeout);
    ps.stdout.on('data', d => (out += d));
    ps.on('close', () => { clearTimeout(t); try { cache = JSON.parse(out); at = Date.now(); } catch { cache = null; } resolve(cache); });
  });
}

module.exports = { read, text, nvidia, SCRIPT };
