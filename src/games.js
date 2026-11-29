// Meus jogos: detecta jogos instalados (Steam, Epic, Riot) e cruza com a base de perfis. Leitura de arquivos apenas.
// Acoes por jogo (todas reversiveis): Modo Jogo, preferencia de GPU do Windows para o executavel, opcoes de inicializacao (copiar), dicas.
const fs = require('fs'), path = require('path');
const { execFile } = require('child_process');
const { KINDS, GAMES } = require('./gamedb');

const kv = (text, key) => { const m = String(text).match(new RegExp(`"${key}"\\s+"([^"]*)"`, 'i')); return m ? m[1].replace(/\\\\/g, '\\') : null; };
const safeRead = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// na Steam também há programas e componentes: não entram na biblioteca (o resto pode ser ocultado à mão)
const NOT_GAME_IDS = new Set(['228980', '250820', '365670', '431960', '993090', '1905180', '1070560', '1391110', '1628350']);
const NOT_GAME = /redistributable|steamvr|^proton|steam linux runtime|dedicated server|\bsdk\b|soundtrack/i;
const num = v => (Number(v) > 0 ? Number(v) : null);

// executáveis que nunca são o jogo
const NOT_EXE = /unins|setup|redist|prereq|crash|report|launcher|install|updater|helper|webview|anticheat|easyanti|battleye|beservice|dxsetup|dotnet|selector|touchup|cleanup|notification|bootstrap/i;
// palpite do executável: o de build final da Unreal, o de nome parecido com o jogo ou o maior. Quem confirma é o dono.
function guessExe(dir, name = '', depth = 5) {
  const found = [];
  (function walk(d, n) {
    if (n < 0 || found.length > 200) return; let ents; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) { if (!/^(_redist|redist|_commonredist|__installer|\.|extras)/i.test(e.name)) walk(p, n - 1); }
      else if (/\.exe$/i.test(e.name) && !NOT_EXE.test(e.name)) { let size = 0; try { size = fs.statSync(p).size; } catch {} found.push({ p, size, base: norm(e.name.slice(0, -4)).replace(/ /g, '') }); }
    }
  })(dir, depth);
  const names = [norm(name), norm(path.basename(String(dir || '')))].map(x => x.replace(/ /g, '')).filter(x => x.length > 2);
  const score = f => (/-win(64|gdk)-shipping\.exe$/i.test(f.p) ? 4 : 0) + (names.includes(f.base) ? 2 : names.some(x => f.base.length > 3 && (x.startsWith(f.base) || f.base.startsWith(x))) ? 1 : 0);
  return found.sort((a, b) => score(b) - score(a) || b.size - a.size)[0]?.p || null;
}

// procura o executavel dentro da pasta do jogo (profundidade limitada)
function findExe(dir, exe, depth = 4) {
  if (!dir || !exe) return null;
  const want = exe.toLowerCase(); let found = null;
  (function walk(d, n) {
    if (found || n < 0) return; let ents; try { ents = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of ents) if (e.isFile() && e.name.toLowerCase() === want) { found = path.join(d, e.name); return; }
    for (const e of ents) if (e.isDirectory() && !/^(_redist|redist|__installer|engine|\.)/i.test(e.name)) walk(path.join(d, e.name), n - 1);
  })(dir, depth);
  return found;
}

function steamLibraries(root) {
  const libs = new Set([root]); const vdf = safeRead(path.join(root, 'steamapps', 'libraryfolders.vdf'));
  if (vdf) for (const m of vdf.matchAll(/"path"\s+"([^"]+)"/gi)) libs.add(m[1].replace(/\\\\/g, '\\'));
  return [...libs].filter(l => fs.existsSync(path.join(l, 'steamapps')));
}

function detectSteam(roots) {
  const out = [];
  for (const root of roots) for (const lib of steamLibraries(root)) {
    let files = []; try { files = fs.readdirSync(path.join(lib, 'steamapps')).filter(f => /^appmanifest_\d+\.acf$/i.test(f)); } catch {}
    for (const f of files) {
      const t = safeRead(path.join(lib, 'steamapps', f)); if (!t) continue;
      const appid = kv(t, 'appid'), name = kv(t, 'name'), dir = kv(t, 'installdir');
      if (appid && dir && !out.some(o => o.appid === appid)) out.push({ launcher: 'Steam', appid, name, dir: path.join(lib, 'steamapps', 'common', dir), size: num(kv(t, 'SizeOnDisk')), lastPlayed: num(kv(t, 'LastPlayed')) });
    }
  }
  return out;
}

function detectEpic(manifestDir) {
  const out = []; let files = []; try { files = fs.readdirSync(manifestDir).filter(f => /\.item$/i.test(f)); } catch { return out; }
  for (const f of files) {
    try {
      const j = JSON.parse(safeRead(path.join(manifestDir, f)).replace(/^\uFEFF/, ''));
      if (j.InstallLocation && !j.bIsIncompleteInstall) out.push({ launcher: 'Epic Games', app: j.AppName, name: j.DisplayName, dir: j.InstallLocation, launchExe: j.LaunchExecutable, size: num(j.InstallSize) });
    } catch {}
  }
  return out;
}

function detectRiot(metaDir) {
  const out = []; let files = []; try { files = fs.readdirSync(metaDir, { recursive: true }).filter(f => /\.product_settings\.yaml$/i.test(String(f))); } catch { return out; }
  for (const f of files) {
    const t = safeRead(path.join(metaDir, String(f))); const m = t && t.match(/product_install_full_path:\s*"?([^"\r\n]+)"?/);
    if (m) out.push({ launcher: 'Riot Games', riot: path.basename(String(f)).split('.')[0].toLowerCase(), dir: m[1].trim() });
  }
  return out;
}

// cruza o que foi detectado com a base de perfis; o que não está na base entra com perfil genérico
function match(installs, customs = []) {
  const games = [], seen = new Set();
  const add = g => { if (!seen.has(g.id)) { seen.add(g.id); games.push(g); } };
  for (const it of installs) {
    const db = GAMES.find(g => (it.appid && g.steam === it.appid) || (it.riot && g.riot === it.riot) || (it.launcher === 'Epic Games' && (g.epic || []).some(n => norm(n) === norm(it.app) || norm(n) === norm(it.name))));
    const info = { launcher: it.launcher, appid: it.appid || null, dir: it.dir, size: it.size || null, lastPlayed: it.lastPlayed || null };
    if (db) {
      if (seen.has(db.id)) continue;
      const known = findExe(it.dir, db.exe), exePath = known || guessExe(it.dir, db.name);
      add({ ...info, id: db.id, name: db.name, kind: db.kind, exeName: known || !exePath ? db.exe : path.basename(exePath), exePath, exeGuess: !known && !!exePath, launch: db.launch, launchNote: db.launchNote || '', tips: db.tips || [], generic: false });
      continue;
    }
    const name = it.name || (it.riot ? path.basename(it.dir) : it.app);
    if (!name || !it.dir || NOT_GAME_IDS.has(it.appid) || NOT_GAME.test(name) || (it.riot && /riot.?client/i.test(it.riot))) continue;
    // a Epic informa o executável de abertura; nos outros casos ele é adivinhado
    const told = it.launchExe && /\.exe$/i.test(it.launchExe) ? path.join(it.dir, it.launchExe) : null;
    const exePath = told && fs.existsSync(told) ? told : guessExe(it.dir, name);
    add({ ...info, id: it.appid ? `steam:${it.appid}` : it.riot ? `riot:${it.riot}` : `epic:${norm(it.app || it.name)}`, name, kind: 'generic',
      exeName: exePath ? path.basename(exePath) : told ? path.basename(told) : null, exePath, exeGuess: !!exePath && exePath !== told,
      launch: it.launcher === 'Steam' ? '' : null, tips: [], generic: true });
  }
  for (const c of customs) add({ ...c, kind: 'generic', launcher: 'Adicionado por você', launch: null, tips: [], generic: true, custom: true });
  return { games: games.sort((a, b) => a.name.localeCompare(b.name)) };
}

// capa que a própria Steam já guardou no PC (em pé ou, se não houver, deitada); nada é baixado
function steamCover(roots, appid) {
  if (!/^\d+$/.test(String(appid || ''))) return null;
  for (const root of roots) {
    const dir = path.join(root, 'appcache', 'librarycache', String(appid)); let files;
    try { files = fs.readdirSync(dir, { recursive: true }).map(String); } catch { continue; }
    for (const re of [/library_600x900\.jpg$/i, /library_capsule\.jpg$/i, /header\.jpg$/i]) { const f = files.find(x => re.test(x)); if (f) return path.join(dir, f); }
  }
  return null;
}

const GB = 2 ** 30, gb = b => `${(b / GB).toFixed(b < 10 * GB ? 1 : 0).replace('.', ',')} GB`;
// o que vale a pena neste jogo, calculado do que foi medido. disk: { letter, media, free, total }; captures: as deste jogo
function advise({ disk, captures = [] } = {}) {
  const out = [], add = (sev, text) => out.push({ sev, text });
  if (disk?.media === 'HDD') add('warn', `Está instalado em um HD (unidade ${disk.letter}:). Em um SSD o jogo carrega mais rápido e pode travar menos ao carregar o cenário. Na Steam dá para mover em Propriedades → Arquivos instalados.`);
  if (disk?.free != null && disk.total && (disk.free < 20 * GB || disk.free / disk.total < 0.1)) add('warn', `Pouco espaço na unidade ${disk.letter}: ${gb(disk.free)} livres. Atualizações do jogo podem falhar; libere espaço.`);
  const c = captures.at(-1);
  if (!c) { add('info', 'Ainda não há captura deste jogo. Meça no Analisador de jogo para saber o que limita o FPS antes de mudar configurações.'); return out; }
  const head = `Na última captura: ${c.fpsAvg} FPS médios${c.fps1Low != null ? ` e 1% low de ${c.fps1Low} FPS` : ''}.`;
  const why = { gpu: 'O limite foi a placa de vídeo: reduzir resolução, sombras e efeitos (ou usar DLSS/FSR, se o jogo tiver) tende a aumentar o FPS.', cpu: 'O limite foi o processador: reduzir a resolução ajuda pouco; reduza distância de visão e quantidade de objetos e feche programas em segundo plano.', cap: 'Havia um teto de FPS (V-Sync ou limitador): o número não mostra o máximo do PC.', balanced: 'Processador e placa ficaram equilibrados.' }[c.bound];
  add('info', why ? `${head} ${why}` : head);
  const s = c.eventCount ?? c.stutters;
  if (s > 0) add('info', `Travadinhas nessa captura: ${s}. Veja os instantes no Analisador de jogo.`);
  return out;
}

// SSD ou HD de cada letra (uma consulta ao Windows; falhando, fica sem essa informação)
const MEDIA_PS = "Get-Partition | Where-Object DriveLetter | ForEach-Object { $n = $_.DiskNumber; [pscustomobject]@{ l = [string]$_.DriveLetter; m = [string](Get-PhysicalDisk | Where-Object DeviceId -eq $n).MediaType } } | ConvertTo-Json -Compress";
let mediaCache = null;
const diskMedia = () => (mediaCache ||= new Promise(res => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', MEDIA_PS], { windowsHide: true, timeout: 20000 }, (e, out) => {
  try { res(Object.fromEntries([].concat(JSON.parse(out)).map(x => [x.l.toUpperCase(), x.m]))); } catch { mediaCache = null; res({}); }
})));
async function diskOf(dir) {
  const letter = /^[a-z]:/i.test(dir || '') ? dir[0].toUpperCase() : null; if (!letter) return null;
  let free = null, total = null;
  try { const s = fs.statfsSync(`${letter}:\\`); free = s.bavail * s.bsize; total = s.blocks * s.bsize; } catch {}
  return { letter, media: (await diskMedia())[letter] || null, free, total };
}

const steamRootsFor = (env = process.env) => [path.join(env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Steam'), path.join(env.ProgramFiles || 'C:\\Program Files', 'Steam')].filter(p => fs.existsSync(p));

function detectAll(env = process.env, customs = []) {
  const pd = env.ProgramData || 'C:\\ProgramData';
  const steamRoots = steamRootsFor(env);
  const installs = [...detectSteam(steamRoots), ...detectEpic(path.join(pd, 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests')), ...detectRiot(path.join(pd, 'Riot Games', 'Metadata'))];
  return match(installs, customs);
}

// dicas + tweaks do tipo do jogo (a lista vem do tipo; as dicas especificas vem do jogo)
const profileFor = g => ({ kind: KINDS[g.kind] || KINDS.generic, tips: [...(g.tips || []), ...(KINDS[g.kind] || KINDS.generic).tips] });

// ---------- preferencia de GPU do Windows por executavel (HKCU; sem administrador) ----------
const KEY = 'HKCU\\Software\\Microsoft\\DirectX\\UserGpuPreferences';
const okExe = p => typeof p === 'string' && /^[A-Za-z]:\\[^"<>|?*;\r\n]+\.exe$/i.test(p);
const reg = args => new Promise(res => execFile('reg.exe', args, { windowsHide: true, timeout: 8000 }, (e, out) => res({ ok: !e, out: String(out || '') })));
async function gpuGet(exe) {
  if (!okExe(exe)) return null;
  const r = await reg(['query', KEY, '/v', exe]); if (!r.ok) return null;
  const m = r.out.match(/REG_SZ\s+(.*)$/m); return m ? m[1].trim() : null;
}
async function gpuSet(exe, on, prev) {
  if (!okExe(exe)) throw new Error('Caminho do executável inválido.');
  if (on) { const r = await reg(['add', KEY, '/v', exe, '/t', 'REG_SZ', '/d', 'GpuPreference=2;', '/f']); if (!r.ok) throw new Error('Não foi possível gravar a preferência de GPU.'); return; }
  if (prev) await reg(['add', KEY, '/v', exe, '/t', 'REG_SZ', '/d', prev, '/f']); else await reg(['delete', KEY, '/v', exe, '/f']);
}

module.exports = { diskOf, guessExe, steamRootsFor, steamCover, advise, detectAll, detectSteam, detectEpic, detectRiot, match, findExe, profileFor, gpuGet, gpuSet, okExe, KEY };
