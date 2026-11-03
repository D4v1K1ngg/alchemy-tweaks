// Aplica e reverte de verdade tweaks de baixo risco e confere que o estado volta IDENTICO ao original.
// Uso: node tools/test-roundtrip.js 140 141 143 144   (precisa de administrador para HKLM/powercfg)
const { execFileSync } = require('child_process');
const e = require('../src/engine');

const ps = c => execFileSync('powershell', ['-NoProfile', '-Command', `$ErrorActionPreference='SilentlyContinue'; ${c}`], { encoding: 'utf8' }).trim();
const READ = {
  '140': () => ps(`$k='HKCU:\\Software\\Microsoft\\GameBar'; "$((Get-ItemProperty $k).AutoGameModeEnabled)|$((Get-ItemProperty $k).AllowAutoGameMode)"`),
  '141': () => ps(`(Get-ItemProperty 'HKCU:\\Software\\Microsoft\\DirectX\\UserGpuPreferences').DirectXUserGlobalSettings`),
  '143': () => ps(`(Get-ItemProperty 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\DeliveryOptimization').DODownloadMode`),
  '144': () => ps(`$s=(powercfg /getactivescheme) -replace '.*: ([0-9a-f-]{36}).*','$1'; (powercfg /query $s 2a737441-1930-4402-8d77-b2bebba308a3 48e6b7a6-50f5-4782-a5d4-53bb8f07e226 | Select-String '0x[0-9a-f]{8}' | ForEach-Object { $_.Matches[0].Value }) -join ','`),
  '145': () => ps(`$s=(powercfg /getactivescheme) -replace '.*: ([0-9a-f-]{36}).*','$1'; (powercfg /query $s 501a4d13-42af-4429-9fd1-a8218c268e20 ee12f906-d277-404b-b6da-e5fa1a576df5 | Select-String '0x[0-9a-f]{8}' | ForEach-Object { $_.Matches[0].Value }) -join ','`),
};
(async () => {
  let fail = 0;
  for (const id of process.argv.slice(2)) {
    const before = READ[id]();
    const a = (await e.run([id], 'apply', () => {}))[0];
    const during = READ[id]();
    const r = (await e.run([id], 'remove', () => {}))[0];
    const after = READ[id]();
    const ok = a.ok && r.ok && before === after;
    if (!ok) fail++;
    console.log(`#${id} ${e.byId.get(id).nome}\n   antes=[${before}] aplicado=[${during}] depois=[${after}]  apply:${a.ok ? 'ok' : a.error} remove:${r.ok ? 'ok' : r.error}  ${ok ? 'VOLTOU AO ORIGINAL' : 'FALHOU'}`);
  }
  process.exit(fail ? 1 : 0);
})();
