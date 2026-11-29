// Manutencao: memoria em standby, itens de inicializacao, apps pre-instalados e verificacoes de saude do PC.
// Leituras sao livres. Escritas (purge, toggle de inicializacao, remover app) geram blocos validados contra o ultimo scan.
const { spawn } = require('child_process');

const q = s => `'${String(s).replace(/'/g, "''")}'`;
function ps(command) {
  return new Promise(resolve => {
    const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ErrorActionPreference='SilentlyContinue'; ${command}`], { windowsHide: true });
    let out = ''; p.stdout.on('data', d => (out += d)); p.on('close', () => resolve(out.trim()));
  });
}
const json = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

// ---------- memoria standby ----------
async function memStatus() {
  const o = json(await ps(`$m = Get-CimInstance Win32_PerfFormattedData_PerfOS_Memory
$os = Get-CimInstance Win32_OperatingSystem
[pscustomobject]@{ standby = [double]($m.StandbyCacheNormalPriorityBytes + $m.StandbyCacheReserveBytes + $m.StandbyCacheCoreBytes); free = [double]$m.FreeAndZeroPageListBytes; modified = [double]$m.ModifiedPageListBytes; total = [double]$os.TotalVisibleMemorySize * 1024 } | ConvertTo-Json -Compress`), null);
  return o || { error: 'Não foi possível ler os contadores de memória.' };
}

const memPurgeBlocks = () => [{ id: 'mem:purge', action: 'apply', script: `
Add-Type -TypeDefinition @"
using System; using System.Runtime.InteropServices;
public static class AlchemyMem {
  [DllImport("ntdll.dll")] static extern int NtSetSystemInformation(int cls, IntPtr info, int len);
  [DllImport("ntdll.dll")] static extern int RtlAdjustPrivilege(int priv, bool enable, bool thread, out bool old);
  public static int Purge() { bool o; RtlAdjustPrivilege(13, true, false, out o); IntPtr p = Marshal.AllocHGlobal(4); Marshal.WriteInt32(p, 4); int r = NtSetSystemInformation(80, p, 4); Marshal.FreeHGlobal(p); return r; }
}
"@
$r = [AlchemyMem]::Purge()
if ($r -ne 0) { throw ('NtSetSystemInformation retornou 0x{0:X}' -f $r) }` }];

// ---------- inicializacao ----------
const RUN = [
  { scope: 'Usuário', kind: 'Run', path: 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', appr: 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run' },
  { scope: 'Sistema', kind: 'Run', path: 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run', appr: 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run' },
  { scope: 'Sistema (32 bits)', kind: 'Run32', path: 'HKLM:\\Software\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Run', appr: 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\Run32' },
];
const FOLDERS = [
  { scope: 'Usuário', kind: 'Folder', dir: '$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\\Startup', appr: 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\StartupFolder' },
  { scope: 'Sistema', kind: 'Folder', dir: '$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\\Startup', appr: 'HKLM:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved\\StartupFolder' },
];
let startupKnown = new Map();

async function startupList() {
  const script = `
function Test-Disabled($appr, $name) { $v = (Get-ItemProperty -LiteralPath $appr -ErrorAction SilentlyContinue).$name; if ($v -is [byte[]] -and $v.Length -gt 0) { return (($v[0] -band 1) -eq 1) } return $false }
$out = @()
${RUN.map(r => `foreach ($p in @((Get-Item -LiteralPath ${q(r.path)} -ErrorAction SilentlyContinue).Property)) { $out += [pscustomobject]@{ scope=${q(r.scope)}; kind=${q(r.kind)}; name=$p; cmd=[string](Get-ItemProperty -LiteralPath ${q(r.path)}).$p; disabled=(Test-Disabled ${q(r.appr)} $p) } }`).join('\n')}
${FOLDERS.map(f => `foreach ($f in @(Get-ChildItem -LiteralPath ("${f.dir}") -File -ErrorAction SilentlyContinue | Where-Object Name -ne 'desktop.ini')) { $out += [pscustomobject]@{ scope=${q(f.scope)}; kind=${q(f.kind)}; name=$f.Name; cmd=$f.FullName; disabled=(Test-Disabled ${q(f.appr)} $f.Name) } }`).join('\n')}
@($out) | ConvertTo-Json -Compress -Depth 3`;
  const list = [].concat(json(await ps(script), []) || []).map(i => ({ ...i, id: `${i.kind}|${i.scope}|${i.name}` }));
  startupKnown = new Map(list.map(i => [i.id, i]));
  return list;
}

function startupBlocks(id, enable) {
  const it = startupKnown.get(id);
  if (!it) throw new Error('Item desconhecido — atualize a lista.');
  const def = it.kind === 'Folder' ? FOLDERS.find(f => f.scope === it.scope) : RUN.find(r => r.kind === it.kind && r.scope === it.scope);
  // formato nativo do Gerenciador de Tarefas: 02.. = habilitado; 03 + FILETIME = desabilitado
  const script = `
$k = ${q(def.appr)}
if (-not (Test-Path -LiteralPath $k)) { New-Item -Path $k -Force -ErrorAction Stop | Out-Null }
${enable ? '[byte[]]$b = [byte[]]::new(12); $b[0] = 2' : '[byte[]]$b = [byte[]](3,0,0,0) + [BitConverter]::GetBytes([DateTime]::UtcNow.ToFileTimeUtc())'}
New-ItemProperty -LiteralPath $k -Name ${q(it.name)} -Value $b -PropertyType Binary -Force -ErrorAction Stop | Out-Null`;
  return [{ id: `startup:${id}`, action: enable ? 'remove' : 'apply', script }];
}

// ---------- apps pre-instalados ----------
const BLOAT = ['Microsoft.BingNews', 'Microsoft.BingWeather', 'Microsoft.BingSearch', 'Clipchamp.Clipchamp', 'Microsoft.GetHelp', 'Microsoft.Getstarted', 'Microsoft.MicrosoftSolitaireCollection',
  'Microsoft.MicrosoftOfficeHub', 'Microsoft.People', 'Microsoft.PowerAutomateDesktop', 'Microsoft.Todos', 'Microsoft.WindowsFeedbackHub', 'Microsoft.WindowsMaps', 'Microsoft.YourPhone',
  'Microsoft.MixedReality.Portal', 'Microsoft.3DBuilder', 'Microsoft.Microsoft3DViewer', 'Microsoft.SkypeApp', 'MicrosoftTeams', 'MSTeams', 'Microsoft.Copilot', 'Microsoft.549981C3F5F10',
  'SpotifyAB.SpotifyMusic', 'Disney.37853FC22B2CE', 'Facebook.Facebook', 'Facebook.InstagramBeta', 'BytedancePte.Ltd.TikTok', '4DF9E0F8.Netflix', 'Amazon.com.Amazon', 'AmazonVideo.PrimeVideo', 'LinkedInforWindows'];
let appxKnown = new Map();

async function bloatList() {
  const pattern = BLOAT.map(n => n.replace(/\./g, '\\.')).join('|');
  const list = [].concat(json(await ps(`@(Get-AppxPackage | Where-Object { $_.NonRemovable -eq $false -and $_.IsFramework -eq $false -and $_.Name -match '^(${pattern})' } | ForEach-Object { [pscustomobject]@{ name=$_.Name; full=$_.PackageFullName; publisher=$_.PublisherId; version=[string]$_.Version } }) | ConvertTo-Json -Compress`), []) || []);
  appxKnown = new Map(list.map(a => [a.full, a]));
  return list;
}

function bloatBlocks(fullNames) {
  const sel = fullNames.map(f => appxKnown.get(f)).filter(Boolean);
  if (!sel.length) throw new Error('Nenhum app válido selecionado — atualize a lista.');
  return sel.map(a => ({ id: `appx:${a.name}`, action: 'apply', script: `Remove-AppxPackage -Package ${q(a.full)} -ErrorAction Stop` }));
}

// ---------- verificacoes de saude (somente leitura) ----------
async function health() {
  const raw = json(await ps(`
$mem = @(Get-CimInstance Win32_PhysicalMemory)
$cpu = (Get-CimInstance Win32_Processor | Select-Object -First 1).Name
$gm = (Get-ItemProperty 'HKCU:\\Software\\Microsoft\\GameBar').AutoGameModeEnabled
$plan = [string](powercfg /getactivescheme)
$hags = (Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\GraphicsDrivers').HwSchMode
$dg = Get-CimInstance -ClassName Win32_DeviceGuard -Namespace root\\Microsoft\\Windows\\DeviceGuard
$vc = [bool](Get-Service amd3dvcacheSvc)
[pscustomobject]@{ ramConf = ($mem | ForEach-Object { [int]$_.ConfiguredClockSpeed } | Measure-Object -Minimum).Minimum; ramRated = ($mem | ForEach-Object { [int]$_.Speed } | Measure-Object -Minimum).Minimum; ramType = [int]($mem | Select-Object -First 1).SMBIOSMemoryType
  cpu = $cpu; gameMode = $gm; plan = $plan; hags = $hags; vbs = [int]$dg.VirtualizationBasedSecurityStatus; vcache = $vc } | ConvertTo-Json -Compress`), null);
  if (!raw) return [];
  const checks = [];
  if (raw.ramConf && raw.ramRated) {
    const low = raw.ramConf < raw.ramRated * 0.95;
    checks.push({ id: 'ram', status: low ? 'warn' : 'ok', title: 'Velocidade da memória (EXPO/XMP)',
      text: low ? `A RAM roda a ${raw.ramConf} MHz, mas o módulo é de ${raw.ramRated} MHz. Ative o perfil EXPO/XMP na BIOS: é o ajuste de maior impacto em AMD.` : Number(raw.ramConf) > Number(raw.ramRated) ? `A RAM roda a ${raw.ramConf} MHz, acima dos ${raw.ramRated} MHz padrão que o módulo informa: o perfil EXPO/XMP está ativo.` : `A RAM roda a ${raw.ramConf} MHz, a velocidade que o módulo informa.` });
  }
  const gmOn = raw.gameMode == null || Number(raw.gameMode) === 1;
  checks.push({ id: 'gamemode', status: gmOn ? 'ok' : 'warn', title: 'Modo de Jogo do Windows', text: gmOn ? 'Ligado.' : 'Desligado: aplique o tweak “Ativar Modo de Jogo”.', tweak: gmOn ? null : '140' });
  const planName = (raw.plan.match(/\(([^)]+)\)\s*$/) || [])[1] || raw.plan;
  const eco = /econom|saver/i.test(planName), high = /alto|high|ultimate|m[aá]ximo|desempenho/i.test(planName);
  // Equilibrado costuma bastar em CPU moderna (ex.: Ryzen X3D); so a economia de energia e um problema real em desktop
  checks.push({ id: 'plan', status: eco ? 'warn' : 'ok', title: 'Plano de energia', text: eco ? `${planName}: limita o clock da CPU. Troque para Equilibrado ou Alto desempenho (tweak #42).` : `${planName}.${high ? '' : ' Equilibrado costuma bastar em processadores modernos; só troque se medir ganho.'}`, tweak: eco ? '42' : null });
  checks.push({ id: 'hags', status: 'info', title: 'Agendamento de GPU acelerado por hardware (HAGS)', text: raw.hags == null ? 'Padrão do driver.' : Number(raw.hags) === 2 ? 'Ligado. Se notar travadas, teste desligado.' : 'Desligado. Teste ligado: costuma ajudar com Frame Generation.' });
  checks.push({ id: 'vbs', status: raw.vbs === 2 ? 'info' : 'ok', title: 'Virtualização de segurança (VBS)', text: raw.vbs === 2 ? 'Ativa: protege o kernel e pode custar desempenho em alguns jogos (varia por PC e jogo; meça antes de decidir). Desligar é decisão de segurança (tweak #142).' : 'Desativada ou indisponível.' });
  if (/(7900X3D|7950X3D|9900X3D|9950X3D)/i.test(raw.cpu)) checks.push({ id: 'vcache', status: raw.vcache ? 'ok' : 'warn', title: 'Driver AMD 3D V-Cache', text: raw.vcache ? 'Instalado.' : 'Seu processador tem dois CCDs e precisa do driver AMD 3D V-Cache (vem no driver de chipset) para o Windows mandar os jogos ao CCD certo.' });
  return checks;
}

module.exports = { memStatus, memPurgeBlocks, startupList, startupBlocks, bloatList, bloatBlocks, health, BLOAT };
