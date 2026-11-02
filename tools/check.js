// Gera o script PowerShell de todos os tweaks (apply e remove) e confere se parseia, sem executar nada.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const engine = require('../src/engine');

const ids = engine.tweaks.map(t => t.id);
let bad = 0;
for (const action of ['apply', 'remove']) {
  const file = path.join(os.tmpdir(), `alchemy-check-${action}.ps1`);
  fs.writeFileSync(file, engine.buildScript(ids, action), 'utf8');
  const out = execFileSync('powershell.exe', ['-NoProfile', '-Command',
    `$e=$null;$t=$null;[void][System.Management.Automation.Language.Parser]::ParseFile('${file}',[ref]$t,[ref]$e);$e|%{"$($_.Extent.StartLineNumber): $($_.Message)"}`],
    { encoding: 'utf8' }).trim();
  if (out) { bad++; console.log(`${action}: ERROS\n${out}`); } else console.log(`${action}: ${ids.length} tweaks, sintaxe OK`);
}
const noRisk = engine.tweaks.filter(t => !t.risk).length;
console.log(`perfis: ${Object.entries(engine.profiles).map(([k, v]) => `${k}=${v.length}`).join(', ')}; sem risco: ${noRisk}`);
const unknown = Object.values(engine.profiles).flat().filter(id => !engine.byId.has(id));
if (unknown.length) { bad++; console.log('ids de perfil desconhecidos:', unknown); }
process.exit(bad ? 1 : 0);
