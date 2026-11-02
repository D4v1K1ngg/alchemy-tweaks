// Firewall (regras de porta por jogo) e QoS DSCP 46 por executavel (Policy-based QoS, formato gpedit).
// Tudo que o Alchemy cria tem marca propria (prefixo Alchemy_FW_ / valor AlchemyManaged=1), entao a remocao so toca no que e nosso.
const path = require('path');
const { spawn } = require('child_process');

const GAMES = {
  PUBG: { exe: 'TslGame.exe', tcp: '80,443,27015-27030', udp: '81,443,7000-8999' },
  Fortnite: { exe: 'FortniteClient-Win64-Shipping.exe', tcp: '443,3478-3479,5222', udp: '443,3478-3479' },
  Valorant: { exe: 'VALORANT-Win64-Shipping.exe', tcp: '2099,5222-5223', udp: '5000-5500,8190-8200' },
  CS2: { exe: 'cs2.exe', tcp: '27015-27030', udp: '27015-27031' },
  Warzone: { exe: 'cod.exe', tcp: '3074,27014-27050', udp: '3074,3478,4379-4380,27000-27031' },
  BF6: { exe: 'bf2042.exe', tcp: '80,443,5222,14000-14016', udp: '3659,14000-14016' },
};
const q = s => `'${String(s).replace(/'/g, "''")}'`;
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _\-]{0,39}$/;
const EXE_RE = /^[A-Za-z0-9 _.()+\-]{1,120}\.exe$/i;

function ps(command) {
  return new Promise(resolve => {
    const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; $ErrorActionPreference='SilentlyContinue'; ${command}`], { windowsHide: true });
    let out = ''; p.stdout.on('data', d => (out += d)); p.on('close', () => resolve(out.trim()));
  });
}

// "443, 27015-27030" -> ['443','27015-27030'] com validacao (1..65535, inicio <= fim)
function ports(text, label) {
  const items = String(text || '').split(',').map(s => s.trim()).filter(Boolean);
  for (const it of items) {
    const m = it.match(/^(\d{1,5})(?:-(\d{1,5}))?$/);
    const a = m && +m[1], b = m && (m[2] ? +m[2] : +m[1]);
    if (!m || a < 1 || b > 65535 || a > b) throw new Error(`${label} inválidas: '${it}'. Use portas (443) ou intervalos (27015-27030) entre 1 e 65535, separados por vírgula.`);
  }
  return items;
}

async function status() {
  const out = await ps(`
$fw = @(Get-NetFirewallRule -DisplayName 'Alchemy_FW_*' | ForEach-Object { [pscustomobject]@{ name=$_.DisplayName; dir=[string]$_.Direction; enabled=[string]$_.Enabled } })
$base = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\QoS'
$qos = @(Get-ChildItem $base | ForEach-Object { $p = Get-ItemProperty $_.PSPath; if ($p.AlchemyManaged -eq '1') { [pscustomobject]@{ name=$_.PSChildName; exe=$p.'Application Name'; dscp=$p.'DSCP Value' } } })
[pscustomobject]@{ fw=$fw; qos=$qos } | ConvertTo-Json -Compress -Depth 4`);
  try { const j = JSON.parse(out); return { fw: [].concat(j.fw || []), qos: [].concat(j.qos || []), games: GAMES }; } catch { return { fw: [], qos: [], games: GAMES }; }
}

function fwBlocks(name, tcp, udp) {
  if (!NAME_RE.test(name || '')) throw new Error('Nome inválido (use letras, números, espaço, _ ou -; até 40 caracteres).');
  const t = ports(tcp, 'Portas TCP'), u = ports(udp, 'Portas UDP');
  if (!t.length && !u.length) throw new Error('Informe ao menos uma porta TCP ou UDP.');
  const rule = (proto, dir, list) => `New-NetFirewallRule -DisplayName ${q(`Alchemy_FW_${name}_${proto}_${dir === 'Inbound' ? 'IN' : 'OUT'}`)} -Direction ${dir} -Protocol ${proto} ${dir === 'Inbound' ? '-LocalPort' : '-RemotePort'} ${list.map(q).join(',')} -Action Allow -ErrorAction Stop | Out-Null`;
  const lines = [];
  for (const [proto, list] of [['TCP', t], ['UDP', u]]) if (list.length) lines.push(rule(proto, 'Inbound', list), rule(proto, 'Outbound', list));
  // recria do zero: remove as regras antigas com o mesmo nome antes de criar
  const script = `Get-NetFirewallRule -DisplayName ${q(`Alchemy_FW_${name}_*`)} -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction SilentlyContinue\n${lines.join('\n')}\nif (-not (Get-NetFirewallRule -DisplayName ${q(`Alchemy_FW_${name}_*`)} -ErrorAction SilentlyContinue)) { throw 'Regras nao foram criadas.' }`;
  return [{ id: `fw:${name}`, action: 'apply', script }];
}

const fwRemoveBlocks = () => [{ id: 'fw:all', action: 'remove', script: `Get-NetFirewallRule -DisplayName 'Alchemy_FW_*' -ErrorAction SilentlyContinue | Remove-NetFirewallRule -ErrorAction Stop` }];

function qosBlocks(name, exe) {
  if (!NAME_RE.test(name || '')) throw new Error('Nome inválido (use letras, números, espaço, _ ou -; até 40 caracteres).');
  const file = path.basename(String(exe || '').trim().replace(/^"|"$/g, ''));
  if (!EXE_RE.test(file)) throw new Error('Informe um executável válido terminando em .exe (ex: cs2.exe).');
  const key = `HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\QoS\\${name}`;
  return [{ id: `qos:${name}`, action: 'apply', script: `
$k = ${q(key)}
if ((Test-Path -LiteralPath $k) -and ((Get-ItemProperty -LiteralPath $k).AlchemyManaged -ne '1')) { throw 'Ja existe uma politica QoS com esse nome que nao foi criada pelo Alchemy: escolha outro nome.' }
New-Item -Path $k -Force -ErrorAction Stop | Out-Null
$v = @{ 'Application Name'=${q(file)}; 'DSCP Value'='46'; 'Local IP'='*'; 'Local IP Prefix Length'='*'; 'Local Port'='*'; 'Protocol'='*'; 'Remote IP'='*'; 'Remote IP Prefix Length'='*'; 'Remote Port'='*'; 'Throttle Rate'='-1'; 'Version'='1.0'; 'AlchemyManaged'='1' }
foreach ($n in $v.Keys) { New-ItemProperty -LiteralPath $k -Name $n -Value $v[$n] -PropertyType String -Force -ErrorAction Stop | Out-Null }
Start-Process gpupdate.exe -ArgumentList '/target:computer /force' -WindowStyle Hidden -Wait -ErrorAction SilentlyContinue
if ((Get-ItemProperty -LiteralPath $k).'DSCP Value' -ne '46') { throw 'Politica QoS nao foi confirmada no registro.' }` }];
}

// remove so as politicas marcadas AlchemyManaged=1
const qosRemoveBlocks = () => [{ id: 'qos:all', action: 'remove', script: `
$base = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\QoS'
$n = 0
foreach ($c in @(Get-ChildItem $base -ErrorAction SilentlyContinue)) { if ((Get-ItemProperty $c.PSPath).AlchemyManaged -eq '1') { Remove-Item -LiteralPath $c.PSPath -Recurse -Force -ErrorAction Stop; $n++ } }
Write-Output ("Politicas removidas: " + $n)
Start-Process gpupdate.exe -ArgumentList '/target:computer /force' -WindowStyle Hidden -Wait -ErrorAction SilentlyContinue` }];

module.exports = { GAMES, status, fwBlocks, fwRemoveBlocks, qosBlocks, qosRemoveBlocks, ports };
