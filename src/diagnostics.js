// Diagnostico geral do PC (SOMENTE LEITURA): cada verificacao coleta dados reais e devolve "achados"
//   { id, area, sev: ok|info|warn|critical, title, evidence, impact?, fix? }
// fix: { type:'tweak', id } | { type:'nav', page } | { type:'open', uri } | { type:'manual', text }
const { spawn } = require('child_process');
const dns = require('dns');
const housekeeping = require('./housekeeping');
const netdiag = require('./net');
const sensors = require('./sensors');
const lhm = require('./lhm');
const audit = require('./audit');
const winhealth = require('./winhealth');

const AREAS = { perf: 'Desempenho', disk: 'Armazenamento', stab: 'Estabilidade', drv: 'Drivers e vídeo', win: 'Windows', proc: 'Processos', sec: 'Segurança', net: 'Rede', hw: 'Hardware', mem: 'Memória' };
const WEIGHT = { critical: 40, warn: 15, info: 0, ok: 0 };

function ps(script, timeout = 90000) {
  return new Promise(resolve => {
    const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ErrorActionPreference='SilentlyContinue'; ${script}`], { windowsHide: true });
    let out = ''; const t = setTimeout(() => p.kill(), timeout);
    p.stdout.on('data', d => (out += d)); p.on('close', () => { clearTimeout(t); try { resolve(JSON.parse(out)); } catch { resolve(null); } });
  });
}
const arr = x => (x == null ? [] : [].concat(x));
const gb = b => (b / 2 ** 30).toFixed(1);
const F = (id, area, sev, title, evidence, extra = {}) => ({ id, area, sev, title, evidence, ...extra });

// ---------------- scripts ----------------
const S_MACHINE = `
$cs = Get-CimInstance Win32_ComputerSystem; $enc = (Get-CimInstance Win32_SystemEnclosure).ChassisTypes
$gpu = (Get-CimInstance Win32_VideoController | Where-Object { $_.Name -notmatch 'Basic|Remote|Virtual' } | Select-Object -First 1).Name
$cpu = (Get-CimInstance Win32_Processor | Select-Object -First 1).Name
$pn = (Get-Partition -DriveLetter ($env:SystemDrive.Substring(0,1))).DiskNumber
$pd = Get-PhysicalDisk | Where-Object { $_.DeviceId -eq [string]$pn } | Select-Object -First 1
[pscustomobject]@{ chassis = @($enc); battery = [bool](Get-CimInstance Win32_Battery); gpu = $gpu; cpu = $cpu; model = ($cs.Manufacturer + ' ' + $cs.Model).Trim(); ramGB = [math]::Round($cs.TotalPhysicalMemory / 1GB); build = [int](Get-CimInstance Win32_OperatingSystem).BuildNumber; sysMedia = [string]$pd.MediaType } | ConvertTo-Json -Compress`;

const S_DISK = `
$sysDisk = (Get-Partition -DriveLetter ($env:SystemDrive.Substring(0,1))).DiskNumber
$disks = @(Get-PhysicalDisk | ForEach-Object { $r = $_ | Get-StorageReliabilityCounter; [pscustomobject]@{ id=[string]$_.DeviceId; name=$_.FriendlyName; media=[string]$_.MediaType; bus=[string]$_.BusType; size=[double]$_.Size; health=[string]$_.HealthStatus; op=[string](@($_.OperationalStatus) -join ','); temp=$r.Temperature; wear=$r.Wear; readErr=$r.ReadErrorsUncorrected; writeErr=$r.WriteErrorsUncorrected; hours=$r.PowerOnHours; isSystem=([string]$_.DeviceId -eq [string]$sysDisk) } })
$vols = @(Get-Volume | Where-Object { $_.DriveLetter -and $_.DriveType -eq 'Fixed' } | ForEach-Object { [pscustomobject]@{ letter=[string]$_.DriveLetter; size=[double]$_.Size; free=[double]$_.SizeRemaining } })
$trim = (fsutil behavior query DisableDeleteNotify) -join ' '
[pscustomobject]@{ disks=$disks; vols=$vols; trim=$trim; autoPage=[bool](Get-CimInstance Win32_ComputerSystem).AutomaticManagedPagefile } | ConvertTo-Json -Compress -Depth 4`;

const S_EVENTS = `
$since = (Get-Date).AddDays(-30)
$ids = @(Get-WinEvent -FilterHashtable @{ LogName='System'; StartTime=$since; Id=41,1001,4101,7,11,51,153,6008 } -MaxEvents 600 | ForEach-Object { [pscustomobject]@{ id=[int]$_.Id; p=[string]$_.ProviderName; t=$_.TimeCreated.ToString('s') } })
$whea = @(Get-WinEvent -FilterHashtable @{ LogName='System'; ProviderName='Microsoft-Windows-WHEA-Logger'; StartTime=$since } -MaxEvents 200 | ForEach-Object { [pscustomobject]@{ id=[int]$_.Id; t=$_.TimeCreated.ToString('s') } })
$app = @(Get-WinEvent -FilterHashtable @{ LogName='Application'; Id=1000; StartTime=$since } -MaxEvents 300 | ForEach-Object { [string]$_.Properties[0].Value })
[pscustomobject]@{ sys=$ids; whea=$whea; app=$app } | ConvertTo-Json -Compress -Depth 4`;

const S_DRIVERS = `
$bad = @(Get-CimInstance Win32_PnPEntity | Where-Object { $_.ConfigManagerErrorCode -ne 0 } | ForEach-Object { [pscustomobject]@{ name=[string]$_.Name; code=[int]$_.ConfigManagerErrorCode } })
$cls = 'DISPLAY','NET','MEDIA','SYSTEM','HDC','USB'
$drv = @(Get-CimInstance Win32_PnPSignedDriver | Where-Object { $cls -contains $_.DeviceClass -and $_.DriverDate } | ForEach-Object { [pscustomobject]@{ cls=[string]$_.DeviceClass; name=[string]$_.DeviceName; ver=[string]$_.DriverVersion; date=$_.DriverDate.ToString('yyyy-MM-dd'); signed=[bool]$_.IsSigned; mfr=[string]$_.Manufacturer } })
[pscustomobject]@{ bad=$bad; drv=$drv } | ConvertTo-Json -Compress -Depth 4`;

const S_VIDEO = `
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public class AlchDisp {
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Ansi)]
  public struct DEVMODE { [MarshalAs(UnmanagedType.ByValTStr, SizeConst=32)] public string dmDeviceName; public short dmSpecVersion; public short dmDriverVersion; public short dmSize; public short dmDriverExtra; public int dmFields; public int dmPositionX; public int dmPositionY; public int dmDisplayOrientation; public int dmDisplayFixedOutput; public short dmColor; public short dmDuplex; public short dmYResolution; public short dmTTOption; public short dmCollate; [MarshalAs(UnmanagedType.ByValTStr, SizeConst=32)] public string dmFormName; public short dmLogPixels; public int dmBitsPerPel; public int dmPelsWidth; public int dmPelsHeight; public int dmDisplayFlags; public int dmDisplayFrequency; public int dmICMMethod; public int dmICMIntent; public int dmMediaType; public int dmDitherType; public int dmReserved1; public int dmReserved2; public int dmPanningWidth; public int dmPanningHeight; }
  [DllImport("user32.dll")] public static extern bool EnumDisplaySettings(string dev, int mode, ref DEVMODE dm);
  public static string Info() {
    DEVMODE d = new DEVMODE(); d.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE));
    if (!EnumDisplaySettings(null, -1, ref d)) return "";
    int w = d.dmPelsWidth, h = d.dmPelsHeight, cur = d.dmDisplayFrequency, max = cur;
    DEVMODE m = new DEVMODE(); m.dmSize = d.dmSize;
    for (int i = 0; EnumDisplaySettings(null, i, ref m); i++) if (m.dmPelsWidth == w && m.dmPelsHeight == h && m.dmBitsPerPel >= 24 && m.dmDisplayFrequency > max) max = m.dmDisplayFrequency;
    return w + "x" + h + "|" + cur + "|" + max;
  }
}
"@
$i = [AlchDisp]::Info()
$mon = @(Get-CimInstance -Namespace root\\wmi -ClassName WmiMonitorID | ForEach-Object { ($_.UserFriendlyName | Where-Object { $_ -ne 0 } | ForEach-Object { [char]$_ }) -join '' })
[pscustomobject]@{ info=$i; monitors=$mon; hags=(Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers').HwSchMode } | ConvertTo-Json -Compress`;

const S_WINDOWS = `
$pending = @()
if (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Component Based Servicing\\RebootPending') { $pending += 'Component Based Servicing' }
if (Test-Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\WindowsUpdate\\Auto Update\\RebootRequired') { $pending += 'Windows Update' }
if ((Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager').PendingFileRenameOperations) { $pending += 'Renomeações de arquivo pendentes' }
$os = Get-CimInstance Win32_OperatingSystem
$tmp = (Get-ChildItem $env:TEMP -Recurse -File -Force | Measure-Object Length -Sum).Sum
$hf = Get-HotFix | Where-Object InstalledOn | Sort-Object InstalledOn -Descending | Select-Object -First 1
[pscustomobject]@{ pending=$pending; uptimeDays=[math]::Round(((Get-Date) - $os.LastBootUpTime).TotalDays, 1); tempBytes=[double]$tmp; winold=(Test-Path 'C:\\Windows.old'); lastHotfixDays=$(if ($hf) { [int]((Get-Date) - $hf.InstalledOn).TotalDays } else { $null }); wu=[string](Get-Service wuauserv).Status; build=[string]$os.BuildNumber; startup=@(Get-CimInstance Win32_StartupCommand).Count } | ConvertTo-Json -Compress`;

const S_PROC = `
$cores = [Environment]::ProcessorCount
$a = @{}; Get-Process | ForEach-Object { if ($_.CPU -ne $null) { $a[$_.Id] = $_.CPU } }
Start-Sleep -Milliseconds 1500
$b = Get-Process
$cpu = @($b | Where-Object { $a.ContainsKey($_.Id) -and $_.CPU -ne $null } | ForEach-Object { [pscustomobject]@{ name=$_.ProcessName; pct=[math]::Round((($_.CPU - $a[$_.Id]) / 1.5) / $cores * 100, 1) } } | Group-Object name | ForEach-Object { [pscustomobject]@{ name=$_.Name; pct=[math]::Round(($_.Group | Measure-Object pct -Sum).Sum, 1) } } | Sort-Object pct -Descending | Select-Object -First 6)
$ram = @($b | Group-Object ProcessName | ForEach-Object { [pscustomobject]@{ name=$_.Name; mb=[math]::Round(($_.Group | Measure-Object WorkingSet64 -Sum).Sum / 1MB) ; n=$_.Count } } | Sort-Object mb -Descending | Select-Object -First 6)
[pscustomobject]@{ cpu=$cpu; ram=$ram; count=@($b).Count } | ConvertTo-Json -Compress -Depth 4`;

const S_SECURITY = `
$mp = Get-MpComputerStatus; $fw = @(Get-NetFirewallProfile | ForEach-Object { [pscustomobject]@{ n=[string]$_.Name; on=[bool]$_.Enabled } })
$sys = Get-ItemProperty 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System'
$sb = try { [bool](Confirm-SecureBootUEFI) } catch { $null }
$tpm = Get-Tpm
[pscustomobject]@{ av=[bool]$mp.AntivirusEnabled; rt=[bool]$mp.RealTimeProtectionEnabled; sigAge=$mp.AntivirusSignatureAge; fw=$fw; lua=$sys.EnableLUA; consent=$sys.ConsentPromptBehaviorAdmin; secureBoot=$sb; tpm=[bool]$tpm.TpmPresent } | ConvertTo-Json -Compress -Depth 3`;

const S_WIFI = `
$route = Get-NetRoute -DestinationPrefix '0.0.0.0/0' | Sort-Object RouteMetric | Select-Object -First 1
$a = Get-NetAdapter -InterfaceIndex $route.InterfaceIndex
$wlan = if ($a.PhysicalMediaType -match '802\\.11') { (netsh wlan show interfaces) -join [Environment]::NewLine } else { '' }
[pscustomobject]@{ name=[string]$a.Name; media=[string]$a.PhysicalMediaType; speed=[string]$a.LinkSpeed; wlan=$wlan } | ConvertTo-Json -Compress`;

// ---------------- verificacoes ----------------
async function machine() {
  const m = (await ps(S_MACHINE)) || {};
  const ch = arr(m.chassis).map(Number);
  const laptop = ch.some(c => [8, 9, 10, 11, 14, 30, 31, 32].includes(c)) || m.battery;
  return { type: laptop ? 'Notebook' : 'Desktop', cpuVendor: /amd|ryzen/i.test(m.cpu) ? 'AMD' : /intel/i.test(m.cpu) ? 'Intel' : '?', gpuVendor: /nvidia|geforce|rtx|gtx/i.test(m.gpu) ? 'NVIDIA' : /amd|radeon/i.test(m.gpu) ? 'AMD' : /intel/i.test(m.gpu) ? 'Intel' : '?', gpu: m.gpu, cpu: m.cpu, model: m.model, laptop, ramGB: m.ramGB, build: m.build, sysMedia: m.sysMedia };
}

async function perf(mach) {
  const checks = (await housekeeping.health().catch(() => [])) || [];
  const map = { ok: 'ok', warn: 'warn', info: 'info' };
  return checks.map(c => {
    let fix = c.tweak ? { type: 'tweak', id: c.tweak } : undefined;
    if (c.id === 'plan' && mach.laptop) fix = undefined;                 // plano de alto desempenho nao se aplica a notebook na bateria
    if (c.id === 'ram' && c.status === 'warn') fix = { type: 'manual', text: 'Entre na BIOS/UEFI, procure “EXPO” (AMD) ou “XMP” (Intel) e ative o perfil da memória.' };
    return F('perf.' + c.id, 'perf', map[c.status] || 'info', c.title, c.text, { fix });
  });
}

async function disk() {
  const d = await ps(S_DISK); const f = [];
  if (!d) return [F('disk.read', 'disk', 'info', 'Não foi possível ler o armazenamento', 'A consulta ao Windows falhou (execute como administrador).')];
  for (const k of arr(d.disks)) {
    const label = `${k.name} (${k.media || k.bus}, ${gb(k.size)} GB)`;
    if (k.health && k.health !== 'Healthy') f.push(F('disk.health.' + k.id, 'disk', 'critical', `Disco com problema: ${k.name}`, `Estado de saúde: ${k.health} (${k.op}). Faça backup agora.`, { impact: 'Risco real de perda de dados.', fix: { type: 'manual', text: 'Copie seus dados importantes imediatamente e considere trocar o disco.' } }));
    else f.push(F('disk.health.' + k.id, 'disk', 'ok', `Saúde do disco: ${k.name}`, `${label} — saudável${k.hours != null ? `, ${k.hours} h ligado` : ''}${k.temp ? `, ${k.temp} °C` : ''}.`));
    if (k.wear != null && k.wear >= 80) f.push(F('disk.wear.' + k.id, 'disk', k.wear >= 95 ? 'critical' : 'warn', `Desgaste alto do SSD: ${k.name}`, `${k.wear}% da vida útil consumida.`, { fix: { type: 'manual', text: 'Planeje a troca do SSD e mantenha backup atualizado.' } }));
    if (k.temp != null && k.temp >= 70) f.push(F('disk.temp.' + k.id, 'disk', 'warn', `Disco quente: ${k.name}`, `${k.temp} °C. SSDs NVMe reduzem a velocidade acima de ~70 °C.`, { fix: { type: 'manual', text: 'Melhore a ventilação ou use dissipador no NVMe.' } }));
    if ((k.readErr || 0) + (k.writeErr || 0) > 0) f.push(F('disk.err.' + k.id, 'disk', 'warn', `Erros de leitura/gravação: ${k.name}`, `${k.readErr || 0} de leitura e ${k.writeErr || 0} de gravação não corrigidos.`));
  }
  for (const v of arr(d.vols)) {
    const pct = v.size ? v.free / v.size * 100 : 100, e = `${v.letter}: ${gb(v.free)} GB livres de ${gb(v.size)} GB (${pct.toFixed(0)}%).`;
    if (pct < 5 && v.free < 10 * 2 ** 30) f.push(F('disk.free.' + v.letter, 'disk', 'critical', `Pouco espaço em ${v.letter}:`, e, { impact: 'Windows e jogos ficam lentos e podem falhar ao atualizar.', fix: { type: 'open', uri: 'ms-settings:storagesense' } }));
    else if (pct < 12) f.push(F('disk.free.' + v.letter, 'disk', 'warn', `Espaço baixo em ${v.letter}:`, e, { fix: { type: 'open', uri: 'ms-settings:storagesense' } }));
    else f.push(F('disk.free.' + v.letter, 'disk', 'ok', `Espaço em ${v.letter}:`, e));
  }
  const trim = (String(d.trim).match(/=\s*(\d)/) || [])[1];
  if (trim === '1') f.push(F('disk.trim', 'disk', 'warn', 'TRIM desativado', 'O Windows não avisa o SSD sobre blocos livres; o desempenho de escrita cai com o tempo.', { fix: { type: 'tweak', id: '18' } }));
  else if (trim === '0') f.push(F('disk.trim', 'disk', 'ok', 'TRIM ativo', 'O SSD é informado sobre blocos livres.'));
  if (d.autoPage === false) f.push(F('disk.pagefile', 'disk', 'info', 'Arquivo de paginação manual', 'O tamanho do arquivo de paginação foi definido à mão (o diagnóstico não avaliou se é pequeno). Se for pequeno, jogos pesados podem travar.', { fix: { type: 'tweak', id: '114' } }));
  return f;
}

async function stability() {
  const e = await ps(S_EVENTS); if (!e) return [F('stab.read', 'stab', 'info', 'Eventos do Windows indisponíveis', 'Não foi possível ler o Visualizador de Eventos.')];
  const sys = arr(e.sys), f = [];
  const count = (id, prov) => sys.filter(x => x.id === id && (!prov || prov.test(x.p))).length;
  const kp = count(41, /Kernel-Power/), bug = count(1001, /SystemErrorReporting/), tdr = count(4101, /Display/), unexp = count(6008), diskErr = sys.filter(x => [7, 11, 51, 153].includes(x.id) && /^disk$/i.test(x.p)).length, whea = arr(e.whea).length;
  const row = (id, n, title, ok, bad, sev, fix) => f.push(n === 0 ? F(id, 'stab', 'ok', title, ok) : F(id, 'stab', sev(n), title, bad(n), { fix }));
  row('stab.crash', kp + bug, 'Travamentos e reinícios inesperados', 'Nenhum nos últimos 30 dias.', n => `${kp} desligamento(s) inesperado(s) (Kernel-Power 41) e ${bug} tela(s) azul(is) em 30 dias.`, n => (n >= 5 ? 'critical' : 'warn'),
    { type: 'manual', text: 'Teste a memória (EXPO/XMP instável é causa comum), atualize driver de vídeo/chipset e verifique temperatura e fonte.' });
  row('stab.whea', whea, 'Erros de hardware (WHEA)', 'Nenhum erro de hardware registrado.', n => `${n} erro(s) corrigido(s)/fatais de hardware em 30 dias. Em CPU/RAM com overclock ou EXPO, costuma indicar instabilidade.`, n => (n >= 10 ? 'critical' : 'warn'),
    { type: 'manual', text: 'Reduza o overclock/curva (PBO, EXPO) ou aumente a tensão; confira temperatura e fonte.' });
  row('stab.gpu', tdr, 'Resets do driver de vídeo (TDR)', 'Nenhum reset de driver de vídeo.', n => `O driver de vídeo foi reiniciado ${n} vez(es) em 30 dias (tela preta/travada).`, n => (n >= 5 ? 'critical' : 'warn'),
    { type: 'manual', text: 'Reinstale o driver de vídeo (limpo, com DDU), reduza overclock da GPU e verifique temperatura.' });
  row('stab.disk', diskErr, 'Erros de disco no Windows', 'Nenhum erro de disco registrado.', n => `${n} evento(s) de erro/timeout de disco (IDs 7, 11, 51, 153).`, n => (n >= 3 ? 'critical' : 'warn'),
    { type: 'manual', text: 'Verifique cabos/conexão, saúde SMART do disco e faça backup.' });
  if (unexp && !kp) f.push(F('stab.unexpected', 'stab', 'info', 'Desligamento sem encerrar o Windows', `${unexp} evento(s) 6008 em 30 dias.`));
  const crashes = {}; arr(e.app).forEach(a => (crashes[a] = (crashes[a] || 0) + 1));
  const top = Object.entries(crashes).sort((a, b) => b[1] - a[1])[0];
  if (top && top[1] >= 5) f.push(F('stab.app', 'stab', 'info', `App que trava com frequência: ${top[0]}`, `${top[1]} falhas em 30 dias.`, { fix: { type: 'manual', text: 'Atualize ou reinstale esse programa.' } }));
  return f;
}

async function drivers() {
  const v = await ps(S_DRIVERS); if (!v) return [F('drv.read', 'drv', 'info', 'Drivers indisponíveis', 'Não foi possível consultar os drivers.')];
  const f = [], bad = arr(v.bad);
  const real = bad.filter(b => b.code !== 22), disabled = bad.filter(b => b.code === 22);   // 22 = desativado de proposito (ex.: HPET off), nao e erro
  f.push(real.length ? F('drv.errors', 'drv', 'warn', `${real.length} dispositivo(s) com erro`, real.slice(0, 5).map(b => `${b.name} (código ${b.code})`).join('; '), { fix: { type: 'manual', text: 'Abra o Gerenciador de Dispositivos e atualize/reinstale os itens com ícone de alerta.' } }) : F('drv.errors', 'drv', 'ok', 'Dispositivos sem erro', 'Nenhum dispositivo com erro no Gerenciador de Dispositivos.'));
  if (disabled.length) f.push(F('drv.disabled', 'drv', 'info', `${disabled.length} dispositivo(s) desativado(s)`, `${disabled.slice(0, 4).map(b => b.name).join('; ')}. Normal se foi intencional (ex.: tweak de HPET).`));
  const ageM = d => Math.round((Date.now() - new Date(d)) / (30.44 * 864e5));
  const third = arr(v.drv).filter(x => !/microsoft/i.test(x.mfr));
  const gpu = third.filter(x => x.cls === 'DISPLAY').sort((a, b) => b.date.localeCompare(a.date))[0];
  if (gpu) { const m = ageM(gpu.date); f.push(F('drv.gpu', 'drv', m > 6 ? 'info' : 'ok', 'Driver de vídeo', `${gpu.name} — versão ${gpu.ver}, de ${gpu.date} (${m} meses).${m > 6 ? ' Idade não é defeito: um driver antigo pode ser o mais estável. Só atualize se um jogo novo pedir ou se houver problema.' : ''}`, m > 6 ? { fix: { type: 'manual', text: 'Se for atualizar, leia as notas da versão e prefira o driver estável mais recente do site do fabricante (instalação limpa).' } } : undefined)); }
  const net = third.filter(x => x.cls === 'NET' && !/virtual|vpn|tap|wan|miniport|bluetooth/i.test(x.name)).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (net) { const m = ageM(net.date); if (m > 36) f.push(F('drv.net', 'drv', 'info', 'Driver de rede antigo', `${net.name} — de ${net.date} (${m} meses).`)); }
  const chip = third.filter(x => x.cls === 'SYSTEM' && /chipset|amd|intel/i.test(x.name + x.mfr)).sort((a, b) => b.date.localeCompare(a.date))[0];
  if (chip) { const m = ageM(chip.date); if (m > 18) f.push(F('drv.chipset', 'drv', 'info', 'Driver de chipset antigo', `${chip.name} — de ${chip.date} (${m} meses). O driver de chipset afeta energia, USB e agendamento de CPU.`, { fix: { type: 'manual', text: 'Baixe o driver de chipset no site do fabricante da placa-mãe ou da AMD/Intel.' } })); }
  const unsigned = third.filter(x => x.signed === false);
  if (unsigned.length) f.push(F('drv.unsigned', 'drv', 'info', `${unsigned.length} driver(s) sem assinatura`, unsigned.slice(0, 4).map(u => u.name).join('; ')));
  return f;
}

async function video() {
  const v = await ps(S_VIDEO); const f = [];
  if (!v) return [];
  const [res, cur, max] = String(v.info || '').split('|'); const c = Number(cur), m = Number(max);
  const mons = arr(v.monitors).filter(Boolean);
  if (c && m) f.push(c < m - 1
    ? F('drv.refresh', 'drv', 'warn', 'Monitor abaixo da taxa de atualização máxima', `${mons[0] || 'Monitor principal'} está a ${c} Hz em ${res}, mas aceita ${m} Hz. É comum o Windows deixar em 60 Hz após trocar de driver ou cabo.`, { impact: 'Imagem menos fluida e mais latência: o ajuste mais barato para jogos.', fix: { type: 'open', uri: 'ms-settings:display-advanced' } })
    : F('drv.refresh', 'drv', 'ok', 'Taxa de atualização do monitor', `${mons[0] || 'Monitor principal'} a ${c} Hz em ${res} (máximo ${m} Hz).`));
  return f;
}

async function windows(mach = {}) {
  const w = await ps(S_WINDOWS, 120000); if (!w) return [F('win.read', 'win', 'info', 'Windows indisponível', 'Não foi possível consultar o estado do Windows.')];
  const f = [], pend = arr(w.pending);
  const build = mach.build || Number(w.build);
  const img = await winhealth.quickImage().catch(() => null);
  if (img && img.status !== 'unknown') f.push(img.status === 'ok' ? F('win.image', 'win', 'ok', 'Imagem do Windows (DISM)', img.text)
    : F('win.image', 'win', img.status === 'critical' ? 'critical' : 'warn', 'Imagem do Windows com corrupção', img.text, { impact: 'Atualizações e recursos do Windows podem falhar; a corrupção pode causar travamentos.', fix: { type: 'nav', page: 'winhealth' } }));
  if (build && build < 22000) f.push(F('win.eol', 'win', 'warn', 'Windows 10 sem suporte', `A build ${build} é do Windows 10, que parou de receber atualizações de segurança gratuitas em outubro de 2025.`, { impact: 'Falhas novas não são corrigidas e jogos/drivers recentes passam a exigir o Windows 11.', fix: { type: 'open', uri: 'ms-settings:windowsupdate' } }));
  if (mach.ramGB && mach.ramGB < 16) f.push(F('win.ram', 'win', mach.ramGB <= 8 ? 'warn' : 'info', 'Pouca memória RAM para jogos atuais', `${mach.ramGB} GB instalados. Jogos modernos recomendam 16 GB ou mais; com pouco, o Windows usa o disco como memória e trava.`, { fix: { type: 'manual', text: 'Instale mais memória (pente do mesmo tipo e velocidade). Nenhum tweak substitui isso.' } }));
  f.push(pend.length ? F('win.reboot', 'win', pend.every(x => /Renomea/.test(x)) ? 'info' : 'warn', 'Reinício pendente', `O Windows aguarda reiniciar (${pend.join(', ')}). Atualizações e alguns tweaks só valem após reiniciar.`, { fix: { type: 'manual', text: 'Salve seu trabalho e reinicie o PC.' } }) : F('win.reboot', 'win', 'ok', 'Sem reinício pendente', 'Nenhuma operação aguardando reinício.'));
  f.push(w.uptimeDays > 14 ? F('win.uptime', 'win', 'warn', 'PC ligado há muito tempo', `${w.uptimeDays} dias sem reiniciar: vazamentos de memória e drivers acumulam instabilidade.`, { fix: { type: 'manual', text: 'Reinicie o PC (não use apenas “desligar” com Fast Startup).' } }) : F('win.uptime', 'win', 'ok', 'Tempo ligado', `${w.uptimeDays} dias desde o último boot.`));
  const tmp = w.tempBytes / 2 ** 30;
  if (tmp >= 2) f.push(F('win.temp', 'win', tmp >= 10 ? 'warn' : 'info', 'Pasta TEMP grande', `${tmp.toFixed(1)} GB de arquivos temporários do usuário.`, { fix: { type: 'tweak', id: '89' } }));
  if (w.winold) f.push(F('win.winold', 'win', 'info', 'Windows.old presente', 'Sobra de uma atualização anterior; ocupa vários GB e pode ser removida pela Limpeza de Disco.', { fix: { type: 'open', uri: 'ms-settings:storagesense' } }));
  if (w.lastHotfixDays != null) f.push(w.lastHotfixDays > 90 ? F('win.updates', 'win', 'warn', 'Windows sem atualizações recentes', `A última atualização instalada foi há ${w.lastHotfixDays} dias.`, { fix: { type: 'open', uri: 'ms-settings:windowsupdate' } }) : F('win.updates', 'win', 'ok', 'Atualizações do Windows', `Última atualização há ${w.lastHotfixDays} dias.`));
  if (w.startup >= 12) f.push(F('win.startup', 'win', 'info', 'Muitos programas na inicialização', `${w.startup} itens iniciam com o Windows (considerando todos os registros e pastas).`, { fix: { type: 'nav', page: 'cleanup' } }));
  return f;
}


async function hardware(mach) {
  const f = [];
  const adv = lhm.installed() ? await lhm.readOnce() : null;                // so le se o componente opcional estiver instalado
  if (adv?.available) lhm.setSnapshot?.(adv);
  const [g, tm] = await Promise.all([sensors.gpu(), sensors.timer()]);
  if (adv?.available && adv.cpu?.temp != null) {
    const t = adv.cpu.temp;
    f.push(F('hw.cpu.temp', 'hw', t >= 95 ? 'critical' : t >= 85 ? 'warn' : t >= 75 ? 'info' : 'ok', 'Temperatura da CPU', `${adv.cpu.name}: ${t} °C${adv.cpu.load != null ? ` com ${Math.round(adv.cpu.load)}% de uso` : ''}${adv.cpu.hottestCore != null ? ` (núcleo mais quente ${adv.cpu.hottestCore} °C)` : ''}.`,
      t >= 75 ? { fix: { type: 'manual', text: 'Limpe o cooler, confira a pasta térmica e o fluxo de ar; rode o teste térmico na aba Hardware para ver se o clock cai.' } } : undefined));
    const stopped = (adv.fans || []).filter(x => x.rpm === 0 && t >= 70);
    // saida sem ventoinha ligada tambem le 0 RPM: so e alerta quando nenhuma esta girando
    const spinning = (adv.fans || []).some(x => x.rpm > 0);
    if (stopped.length) f.push(F('hw.fans', 'hw', spinning ? 'info' : 'warn', spinning ? 'Saídas de ventoinha sem rotação' : 'Ventoinha parada com a CPU quente',
      `${stopped.map(x => x.name).join(', ')} em 0 RPM com a CPU a ${t} °C.${spinning ? ' Outras ventoinhas estão girando: podem ser conectores sem nada ligado.' : ''}`, { fix: { type: 'manual', text: 'Se há ventoinha ligada nesses conectores, verifique o cabo e a curva de ventoinha na BIOS.' } }));
  }
  if (g.available) {
    const hot = g.temp != null && g.temp >= 85, idleHot = g.temp != null && g.util < 20 && g.temp >= 60;
    f.push(g.temp == null ? F('hw.gpu.temp', 'hw', 'info', 'Temperatura da GPU indisponível', g.name)
      : F('hw.gpu.temp', 'hw', g.temp >= 90 ? 'critical' : hot || idleHot ? 'warn' : g.temp >= 75 ? 'info' : 'ok', 'Temperatura da GPU', `${g.name}: ${g.temp} °C com ${g.util}% de uso${idleHot ? ' — quente para uma GPU em repouso' : ''}.`,
        g.temp >= 75 || idleHot ? { fix: { type: 'manual', text: 'Limpe a poeira, confira se as ventoinhas giram e melhore o fluxo de ar do gabinete; ajuste a curva de ventoinha se necessário.' } } : undefined));
    const bad = g.reasons.filter(r => /thermal|hw|brake/.test(r.id));
    f.push(bad.length ? F('hw.gpu.throttle', 'hw', 'warn', 'GPU reduzindo o clock', `Motivo ativo: ${bad.map(r => r.label).join(', ')}.`, { impact: 'A placa está abaixo do desempenho que deveria entregar.', fix: { type: 'manual', text: 'Verifique temperatura, fonte de alimentação e cabos de energia da placa.' } })
      : F('hw.gpu.throttle', 'hw', 'ok', 'Clock da GPU', `Sem limitação térmica ou de hardware ativa${g.clock && g.clockMax ? ` (${g.clock}/${g.clockMax} MHz)` : ''}.`));
  } else if (mach.gpuVendor === 'NVIDIA') f.push(F('hw.gpu.na', 'hw', 'info', 'Sensores da GPU indisponíveis', g.reason));
  if (tm) f.push(F('hw.timer', 'hw', 'ok', 'Resolução do timer', `${tm.current} ms agora (mais fina possível: ${tm.finest} ms; padrão: ${tm.coarse} ms).`));
  if (mach.laptop) {
    const b = await sensors.battery();
    if (b.present && b.wearPct != null) f.push(F('hw.battery', 'hw', b.wearPct >= 40 ? 'warn' : b.wearPct >= 25 ? 'info' : 'ok', 'Saúde da bateria', `${b.wearPct}% de desgaste (${b.full}/${b.design} mWh${b.cycles != null ? `, ${b.cycles} ciclos` : ''}).`, b.wearPct >= 40 ? { fix: { type: 'manual', text: 'A autonomia já caiu bastante; considere trocar a bateria.' } } : undefined));
  }
  return f;
}

let lastProc = null;
async function processes() {
  const p = await ps(S_PROC, 60000); if (!p) return [];
  const self = /^(powershell|pwsh|electron|node|conhost|WmiPrvSE|alchemy.*)$/i;   // ferramentas desta propria analise nao entram nas listas
  lastProc = { cpu: arr(p.cpu).filter(x => !self.test(x.name)), ram: arr(p.ram).filter(x => !/^(powershell|pwsh|electron|node|alchemy.*)$/i.test(x.name)), count: p.count };
  const f = [], hot = lastProc.cpu.filter(x => x.pct >= 15 && !/^(idle|system|powershell|pwsh|electron|node|conhost|alchemy.*)$/i.test(x.name))   // ignora o proprio diagnostico;
  f.push(hot.length ? F('proc.cpu', 'proc', 'info', 'Processos usando CPU agora', hot.map(h => `${h.name} ${h.pct}%`).join('; ') + '. Com o PC parado, isso rouba desempenho dos jogos.', { fix: { type: 'nav', page: 'cleanup' } }) : F('proc.cpu', 'proc', 'ok', 'Uso de CPU em repouso', 'Nenhum processo consumindo CPU de forma relevante.'));
  const heavy = lastProc.ram.filter(x => x.mb >= 3000);
  if (heavy.length) f.push(F('proc.ram', 'proc', 'info', 'Processos que usam muita memória', heavy.map(h => `${h.name} ${(h.mb / 1024).toFixed(1)} GB`).join('; ')));
  return f;
}

async function security() {
  const s = await ps(S_SECURITY); if (!s) return [];
  const f = [];
  f.push(s.av && s.rt ? F('sec.av', 'sec', 'ok', 'Antivírus', `Defender ativo com proteção em tempo real${s.sigAge != null ? ` (assinaturas de ${s.sigAge} dia(s))` : ''}.`) : F('sec.av', 'sec', 'warn', 'Proteção em tempo real desligada', 'O Microsoft Defender não está protegendo em tempo real (pode haver outro antivírus ativo).', { fix: { type: 'open', uri: 'windowsdefender:' } }));
  const off = arr(s.fw).filter(x => !x.on);
  f.push(off.length ? F('sec.fw', 'sec', 'warn', 'Firewall desligado', `Perfil(is) sem firewall: ${off.map(x => x.n).join(', ')}.`) : F('sec.fw', 'sec', 'ok', 'Firewall', 'Ativo em todos os perfis.'));
  if (s.lua === 0) f.push(F('sec.uac', 'sec', 'warn', 'UAC desativado', 'O Controle de Conta de Usuário está desligado (EnableLUA=0): todo programa que você abre roda com poder de administrador, sem pedir confirmação.', { impact: 'Qualquer malware executado teria controle total do PC; também desativa a proteção de arquivos do Windows Store.', fix: { type: 'manual', text: 'Abra “Alterar configurações de Controle de Conta de Usuário” no menu Iniciar, escolha o nível padrão e reinicie o PC.' } }));
  else if (s.consent === 0) f.push(F('sec.uac', 'sec', 'warn', 'UAC sem confirmação para administradores', 'O nível de UAC está reduzido (tweak #110 aplicado?).', { fix: { type: 'manual', text: 'Reverta o tweak #110 na aba Tweaks.' } }));
  if (s.secureBoot === false) f.push(F('sec.sb', 'sec', 'info', 'Secure Boot desligado', 'Alguns jogos com anti-cheat (Valorant/Vanguard, BF6) exigem Secure Boot ligado.'));
  else if (s.secureBoot === true) f.push(F('sec.sb', 'sec', 'ok', 'Secure Boot', 'Ligado (requisito de anti-cheats modernos).'));
  if (s.tpm === false) f.push(F('sec.tpm', 'sec', 'info', 'TPM não detectado', 'Alguns jogos e o Windows 11 exigem TPM 2.0 (ative fTPM/PTT na BIOS).'));
  return f;
}

async function network() {
  const f = [];
  const [adp, w] = await Promise.all([netdiag.adapters(), ps(S_WIFI)]);
  if (w && /802\.11/.test(w.media)) {
    const sig = (String(w.wlan).match(/(?:Sinal|Signal)\s*:\s*(\d+)%/i) || [])[1];
    f.push(F('net.wifi', 'net', Number(sig) < 60 && sig ? 'warn' : 'info', 'Conectado por Wi‑Fi', `${w.name} (${w.speed})${sig ? `, sinal ${sig}%` : ''}. Para jogos competitivos, cabo Ethernet dá latência mais estável.`, { fix: { type: 'manual', text: 'Se possível, use cabo; senão, aproxime-se do roteador e prefira 5 GHz/6 GHz.' } }));
  } else if (w) f.push(F('net.wifi', 'net', 'ok', 'Conexão por cabo', `${w.name} (${w.speed}).`));
  // DNS: tempo de resposta do DNS atual contra resolvedores publicos
  const current = arr(arr(adp.adapters)[0]?.dns)[0];
  const servers = [...new Set([current, '1.1.1.1', '8.8.8.8', '9.9.9.9'].filter(Boolean))];
  const domains = ['google.com', 'youtube.com', 'cloudflare.com', 'microsoft.com', 'steampowered.com', 'amazon.com'];
  const timeOne = async s => {
    const r = new dns.promises.Resolver({ timeout: 1500, tries: 1 }); r.setServers([s]); const t = [];
    for (let round = 0; round < 2; round++) for (const d of domains) { const t0 = process.hrtime.bigint(); try { await r.resolve4(d); t.push(Number(process.hrtime.bigint() - t0) / 1e6); } catch { /* falha ignorada */ } }
    return t.length >= 6 ? { server: s, avg: Math.round(t.reduce((a, b) => a + b, 0) / t.length * 10) / 10 } : null;
  };
  const res = (await Promise.all(servers.map(timeOne))).filter(Boolean).sort((a, b) => a.avg - b.avg);
  const cur = res.find(r => r.server === current);
  if (res.length) {
    const best = res[0], table = res.map(r => `${r.server}${r.server === current ? ' (atual)' : ''}: ${r.avg} ms`).join(' · ');
    f.push(cur && best.server !== current && best.avg < cur.avg * 0.7 && cur.avg - best.avg >= 5
      ? F('net.dns', 'net', 'info', 'DNS mais rápido disponível', `${table}. O ${best.server} responde ${Math.round((1 - best.avg / cur.avg) * 100)}% mais rápido que o seu.`, { fix: best.server === '1.1.1.1' ? { type: 'tweak', id: '147' } : best.server === '8.8.8.8' ? { type: 'tweak', id: '148' } : { type: 'open', uri: 'ms-settings:network' } })
      : F('net.dns', 'net', 'ok', 'Tempo de resposta do DNS', table));
  }
  return f;
}

// ---------------- orquestracao ----------------
function score(findings) {
  const by = {};
  for (const k of Object.keys(AREAS)) by[k] = { id: k, name: AREAS[k], score: 100, counts: { ok: 0, info: 0, warn: 0, critical: 0 } };
  for (const x of findings) { const a = by[x.area]; if (!a) continue; a.counts[x.sev]++; a.score = Math.max(0, a.score - WEIGHT[x.sev]); }
  const areas = Object.values(by).filter(a => Object.values(a.counts).some(Boolean));
  const overall = areas.length ? Math.round(areas.reduce((s, a) => s + a.score, 0) / areas.length - 5 * areas.reduce((s, a) => s + a.counts.critical, 0)) : 100;
  return { areas, overall: Math.max(0, Math.min(100, overall)) };
}

let running = false;
async function run(emit) {
  if (running) throw new Error('Já existe uma análise em andamento.');
  running = true;
  try {
    const mach = await machine(); emit({ type: 'machine', machine: mach });
    const both = async (...fns) => (await Promise.all(fns.map(fn => fn()))).flat();
    const steps = [['perf', () => both(() => perf(mach), () => audit.powerAudit(mach))], ['mem', () => audit.memoryAudit(mach)], ['disk', disk], ['stab', stability], ['drv', async () => [...(await drivers()), ...(await video())]],
      ['win', () => both(() => windows(mach), () => audit.servicesAudit())], ['proc', processes], ['sec', security], ['net', network], ['hw', () => both(() => hardware(mach), () => audit.gpuLinkAudit())]];
    const all = [];
    await Promise.all(steps.map(async ([area, fn]) => {
      let r = []; try { r = await fn(); } catch (e) { r = [F(area + '.error', area, 'info', `Verificação de ${AREAS[area]} falhou`, e.message)]; }
      all.push(...r); emit({ type: 'area', area, findings: r });
    }));
    const order = { critical: 0, warn: 1, info: 2, ok: 3 };
    all.sort((a, b) => order[a.sev] - order[b.sev]);
    return { at: new Date().toISOString(), machine: mach, findings: all, ...score(all), processes: lastProc, recommendation: require('./recommend').recommend(mach, all) };
  } finally { running = false; }
}

// relatorio em Markdown
function markdown(r) {
  const icon = { critical: '🔴', warn: '🟠', info: '🔵', ok: '🟢' };
  const lines = [`# Diagnóstico do PC — Alchemy Tweaks`, '', `Data: ${new Date(r.at).toLocaleString('pt-BR')}  `, `PC: ${r.machine.model || ''} · ${r.machine.type} · ${r.machine.cpu} · ${r.machine.gpu}`, '', `## Nota geral: ${r.overall}/100`, '', ...r.areas.map(a => `- **${a.name}**: ${a.score}/100 (${a.counts.critical} crítico, ${a.counts.warn} alerta, ${a.counts.info} info)`), ''];
  for (const sev of ['critical', 'warn', 'info', 'ok']) {
    const list = r.findings.filter(x => x.sev === sev); if (!list.length) continue;
    lines.push(`## ${{ critical: 'Crítico', warn: 'Alertas', info: 'Informações', ok: 'Tudo certo' }[sev]}`, '');
    for (const x of list) lines.push(`- ${icon[sev]} **${x.title}** _(${AREAS[x.area]})_ — ${x.evidence}${x.impact ? ` ${x.impact}` : ''}${x.fix?.text ? ` **O que fazer:** ${x.fix.text}` : x.fix?.type === 'tweak' ? ` **Correção:** tweak #${x.fix.id}.` : ''}`);
    lines.push('');
  }
  return lines.join('\n');
}

// comparacao com a analise anterior: o que foi resolvido e o que apareceu de novo
function diff(prevF, findings) {
  if (!Array.isArray(prevF)) return null;
  const bad = s => s === 'warn' || s === 'critical';
  const prev = new Map(prevF.map(([id, sev, title]) => [id, { sev, title }])), cur = new Map(findings.map(f => [f.id, f]));
  const resolved = [...prev].filter(([id, p]) => bad(p.sev) && !(cur.has(id) && bad(cur.get(id).sev))).map(([id, p]) => ({ id, title: p.title }));
  const added = findings.filter(f => bad(f.sev) && !(prev.has(f.id) && bad(prev.get(f.id).sev))).map(f => ({ id: f.id, title: f.title }));
  return { resolved, added };
}

// relatorio HTML autocontido (claro/escuro automatico), pronto para guardar ou enviar
function html(r) {
  const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const col = { critical: '#ef4444', warn: '#f97316', info: '#38bdf8', ok: '#22c55e' }, lbl = { critical: 'Crítico', warn: 'Alerta', info: 'Info', ok: 'OK' };
  const sc = s => (s >= 85 ? '#22c55e' : s >= 65 ? '#eab308' : s >= 40 ? '#f97316' : '#ef4444');
  const rec = r.recommendation;
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Diagnóstico do PC — Alchemy Tweaks</title><style>
:root{--bg:#0b0d12;--c:#141824;--t:#e8ecf4;--m:#8b95ab;--l:#232a3b}@media(prefers-color-scheme:light){:root{--bg:#f3f5f9;--c:#fff;--t:#1b2130;--m:#5d687f;--l:#dde2ec}}
body{font:14px/1.5 "Segoe UI",system-ui,sans-serif;background:var(--bg);color:var(--t);margin:0;padding:32px}main{max-width:900px;margin:auto}h1{margin:0 0 4px}h2{margin:28px 0 10px;font-size:16px}
.m{color:var(--m)}.card{background:var(--c);border:1px solid var(--l);border-radius:12px;padding:12px 14px;margin:8px 0}.score{font-size:56px;font-weight:700}
.areas{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}.area{background:var(--c);border:1px solid var(--l);border-radius:10px;padding:10px;text-align:center}.area b{font-size:22px;display:block}
.tag{display:inline-block;font-size:11px;font-weight:700;padding:1px 8px;border-radius:99px;color:#fff;margin-right:8px}</style></head><body><main>
<h1>Diagnóstico do PC</h1><div class="m">${e(new Date(r.at).toLocaleString('pt-BR'))} · ${e(r.machine.model || '')} · ${e(r.machine.type)} · ${e(r.machine.cpu)} · ${e(r.machine.gpu)}${r.machine.ramGB ? ` · ${r.machine.ramGB} GB RAM` : ''}</div>
<div class="score" style="color:${sc(r.overall)}">${r.overall}<span class="m" style="font-size:18px">/100</span></div>
<div class="areas">${r.areas.map(a => `<div class="area"><b style="color:${sc(a.score)}">${a.score}</b>${e(a.name)}</div>`).join('')}</div>
${['critical', 'warn', 'info', 'ok'].map(sv => { const l = r.findings.filter(x => x.sev === sv); return l.length ? `<h2>${lbl[sv]} (${l.length})</h2>${l.map(x => `<div class="card"><span class="tag" style="background:${col[sv]}">${lbl[sv]}</span><b>${e(x.title)}</b> <span class="m">· ${e(AREAS[x.area])}</span><div class="m">${e(x.evidence)}</div>${x.impact ? `<div><b>Impacto:</b> ${e(x.impact)}</div>` : ''}${x.fix?.text ? `<div><b>O que fazer:</b> ${e(x.fix.text)}</div>` : x.fix?.type === 'tweak' ? `<div><b>Correção:</b> tweak #${e(x.fix.id)} do Alchemy Tweaks.</div>` : ''}</div>`).join('')}` : ''; }).join('')}
${rec ? `<h2>Tweaks recomendados para este PC (${rec.ids.length})</h2><div class="card m">${rec.notes.map(e).join('<br>')}</div><div class="card">${rec.include.map(i => `#${e(i.id)} ${e(i.nome)}`).join(' · ')}</div>` : ''}
<p class="m">Gerado pelo Alchemy Tweaks — análise somente leitura.</p></main></body></html>`;
}

// taxa de atualizacao atual/maxima do monitor principal (usado pelo Analisador de jogo para reconhecer FPS colado no teto)
async function displayInfo() {
  const v = await ps(S_VIDEO); const [res, cur, max] = String(v?.info || '').split('|');
  return v ? { res, cur: Number(cur) || null, max: Number(max) || null } : null;
}

module.exports = { displayInfo, run, score, markdown, html, diff, AREAS, machine, disk, stability, drivers, video, windows, processes, security, network, perf };
