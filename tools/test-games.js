// Testa deteccao de jogos (Steam/Epic/Riot em pastas falsas), a base de perfis e a validacao de caminhos. So le arquivos.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const G = require('../src/games'), { GAMES, KINDS } = require('../src/gamedb'), e = require('../src/engine');
const BS = String.fromCharCode(92), esc = p => p.split(BS).join(BS + BS);
// base: ids/appids unicos, tweaks existentes e com evidencia real
assert.strictEqual(new Set(GAMES.map(g => g.id)).size, GAMES.length); const ap = GAMES.filter(g => g.steam).map(g => g.steam); assert.strictEqual(new Set(ap).size, ap.length);
for (const g of GAMES) { assert(KINDS[g.kind], g.id); assert(/^[\w .()+-]+\.exe$/i.test(g.exe), g.id); assert(g.tips.length, g.id); if (g.launch) assert(!/[;&|`$"]/.test(g.launch), g.id); }
for (const k of Object.values(KINDS)) for (const id of k.tweaks) { const t = e.byId.get(id); assert(t && t.evidence === 'real' && t.risk !== 'ALTO RISCO', 'tweak ' + id); }
// arvore falsa
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'gm-')), w = (p, t = '') => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); };
const steam = path.join(d, 'Steam'), lib2 = path.join(d, 'SteamLib2');
w(path.join(steam, 'steamapps', 'libraryfolders.vdf'), `"libraryfolders" { "0" { "path" "${esc(steam)}" } "1" { "path" "${esc(lib2)}" } }`);
w(path.join(lib2, 'steamapps', 'appmanifest_730.acf'), '"AppState" { "appid" "730" "name" "Counter-Strike 2" "installdir" "Counter-Strike Global Offensive" }');
w(path.join(lib2, 'steamapps', 'common', 'Counter-Strike Global Offensive', 'game', 'bin', 'win64', 'cs2.exe'));
w(path.join(steam, 'steamapps', 'appmanifest_999999.acf'), '"AppState" { "appid" "999999" "name" "Jogo Desconhecido" "installdir" "X" }');
const epic = path.join(d, 'epic');
w(path.join(epic, 'a.item'), JSON.stringify({ AppName: 'Fortnite', DisplayName: 'Fortnite', InstallLocation: path.join(d, 'Fortnite'), LaunchExecutable: 'FortniteGame/Binaries/Win64/FortniteClient-Win64-Shipping.exe' }));
w(path.join(epic, 'b.item'), JSON.stringify({ AppName: 'Zz', DisplayName: 'Jogo Epic Qualquer', InstallLocation: path.join(d, 'Qualquer'), LaunchExecutable: 'q.exe' }));
w(path.join(epic, 'c.item'), JSON.stringify({ AppName: 'Inc', DisplayName: 'Incompleto', InstallLocation: path.join(d, 'Inc'), LaunchExecutable: 'i.exe', bIsIncompleteInstall: true }));
const riot = path.join(d, 'riot'); w(path.join(riot, 'valorant.live', 'valorant.live.product_settings.yaml'), `product_install_full_path: "${path.join(d, 'VALORANT')}"\n`);
const r = G.match([...G.detectSteam([steam]), ...G.detectEpic(epic), ...G.detectRiot(riot)]);
const by = Object.fromEntries(r.games.map(g => [g.id, g]));
assert(by.cs2 && by.cs2.exePath && /cs2\.exe$/i.test(by.cs2.exePath) && by.cs2.launcher === 'Steam');   // achou pela 2a biblioteca e achou o exe no fundo da pasta
assert(by.fortnite && by.fortnite.launcher === 'Epic Games' && by.fortnite.exeName === 'FortniteClient-Win64-Shipping.exe');
assert(by.valorant && by.valorant.launcher === 'Riot Games');
assert(Object.values(by).some(g => g.generic && g.name === 'Jogo Epic Qualquer')); assert(!Object.values(by).some(g => /Incompleto/.test(g.name)));
assert.strictEqual(r.unknownSteam, 1);
// validacao de caminho do executavel (vai para o registro)
assert(G.okExe('C:' + BS + 'Games' + BS + 'a b' + BS + 'cs2.exe'));
for (const bad of ['cs2.exe', 'C:' + BS + 'x' + BS + 'a;b.exe', 'C:' + BS + 'x' + BS + 'a"b.exe', 'C:' + BS + 'x' + BS + 'run.bat', 'C:' + BS + 'x' + BS + 'a.dll', '']) assert(!G.okExe(bad), bad);
assert(G.profileFor(by.cs2).tips.length > 3);
fs.rmSync(d, { recursive: true, force: true });
console.log('games OK');
