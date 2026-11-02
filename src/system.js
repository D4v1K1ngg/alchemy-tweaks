// Informacoes de hardware (uma consulta CIM) e metricas ao vivo (CPU/RAM via os).
const os = require('os');
const { spawn } = require('child_process');

const script = `
$ErrorActionPreference='SilentlyContinue'; [Console]::OutputEncoding=[Text.Encoding]::UTF8
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$gpu = Get-CimInstance Win32_VideoController | Where-Object { $_.Name -notmatch 'Basic|Remote|Virtual' } | Select-Object -First 1
$o = Get-CimInstance Win32_OperatingSystem; $cs = Get-CimInstance Win32_ComputerSystem
$d = Get-CimInstance Win32_LogicalDisk -Filter "DeviceID='$($env:SystemDrive)'"
$mem = Get-CimInstance Win32_PhysicalMemory | Select-Object -First 1
$pn = (Get-Partition -DriveLetter ($env:SystemDrive.Substring(0,1))).DiskNumber
$pd = Get-PhysicalDisk | Where-Object { $_.DeviceId -eq [string]$pn } | Select-Object -First 1
[pscustomobject]@{
  cpu = ($cpu.Name -replace '\\s+',' ').Trim(); cores = $cpu.NumberOfCores; threads = $cpu.NumberOfLogicalProcessors
  gpu = $gpu.Name; gpuDriver = $gpu.DriverVersion
  os = $o.Caption; build = $o.BuildNumber; model = ($cs.Manufacturer + ' ' + $cs.Model).Trim()
  uptime = ((Get-Date) - $o.LastBootUpTime).ToString('d\\d\\ h\\h\\ m\\m')
  diskLetter = $d.DeviceID; diskFree = [double]$d.FreeSpace; diskTotal = [double]$d.Size; diskType = [string]$pd.MediaType
  ramSpeed = $mem.ConfiguredClockSpeed
} | ConvertTo-Json -Compress`;

const sysinfo = () => new Promise(resolve => {
  const ps = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script], { windowsHide: true });
  let out = '';
  ps.stdout.on('data', d => (out += d));
  ps.on('close', () => { try { resolve(JSON.parse(out)); } catch { resolve(null); } });
});

let prev = os.cpus();
function sample() {
  const cur = os.cpus(); let idle = 0, total = 0;
  cur.forEach((c, i) => {
    const p = prev[i].times, t = c.times;
    idle += t.idle - p.idle;
    total += (t.user - p.user) + (t.nice - p.nice) + (t.sys - p.sys) + (t.idle - p.idle) + (t.irq - p.irq);
  });
  prev = cur;
  return { cpu: total ? Math.round((1 - idle / total) * 100) : 0, ramUsed: os.totalmem() - os.freemem(), ramTotal: os.totalmem() };
}

module.exports = { sysinfo, sample };
