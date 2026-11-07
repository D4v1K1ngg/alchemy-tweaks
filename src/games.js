// Meus jogos: detecta jogos instalados (Steam, Epic, Riot) e cruza com a base de perfis. Leitura de arquivos apenas.
// Acoes por jogo (todas reversiveis): Modo Jogo, preferencia de GPU do Windows para o executavel, opcoes de inicializacao (copiar), dicas.
const fs = require('fs'), path = require('path');
const { execFile } = require('child_process');
const { KINDS, GAMES } = require('./gamedb');

const kv = (text, key) => { const m = String(text).match(new RegExp(`"${key}"\\s+"([^"]*)"`, 'i')); return m ? m[1].replace(/\\\\/g, '\\') : null; };
const safeRead = f => { try { return fs.readFileSync(f, 'utf8'); } catch { return null; } };
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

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
      if (appid && dir) out.push({ launcher: 'Steam', appid, name, dir: path.join(lib, 'steamapps', 'common', dir) });
    }
  }
  return out;
}

function detectEpic(manifestDir) {
  const out = []; let files = []; try { files = fs.readdirSync(manifestDir).filter(f => /\.item$/i.test(f)); } catch { return out; }
  for (const f of files) {
    try {
      const j = JSON.parse(safeRead(path.join(manifestDir, f)).replace(/^\uFEFF/, ''));
      if (j.InstallLocation && !j.bIsIncompleteInstall) out.push({ launcher: 'Epic Games', app: j.AppName, name: j.DisplayName, dir: j.InstallLocation, launchExe: j.LaunchExecutable });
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

// cruza o que foi detectado com a base de perfis; o que nao esta na base vira perfil generico (so se o executavel for conhecido)
function match(installs, customs = []) {
  const games = [], seen = new Set(); let unknownSteam = 0;
  for (const it of installs) {
    const db = GAMES.find(g => (it.appid && g.steam === it.appid) || (it.riot && g.riot === it.riot) || (it.launcher === 'Epic Games' && (g.epic || []).some(n => norm(n) === norm(it.app) || norm(n) === norm(it.name))));
    if (!db) {
      if (it.launcher === 'Epic Games' && it.launchExe && /\.exe$/i.test(it.launchExe)) {
        const exePath = path.join(it.dir, it.launchExe); const id = 'epic:' + norm(it.app || it.name);
        if (!seen.has(id)) { seen.add(id); games.push({ id, name: it.name || it.app, launcher: it.launcher, kind: 'generic', exeName: path.basename(it.launchExe), exePath: fs.existsSync(exePath) ? exePath : null, dir: it.dir, launch: null, tips: [], generic: true }); }
      } else if (it.launcher === 'Steam') unknownSteam++;
      continue;
    }
    if (seen.has(db.id)) continue; seen.add(db.id);
    games.push({ id: db.id, name: db.name, launcher: it.launcher, kind: db.kind, exeName: db.exe, exePath: findExe(it.dir, db.exe), dir: it.dir, launch: db.launch, launchNote: db.launchNote || '', tips: db.tips || [], generic: false });
  }
  for (const c of customs) if (!seen.has(c.id)) { seen.add(c.id); games.push({ ...c, kind: 'generic', launcher: 'Adicionado por você', launch: null, tips: [], generic: true, custom: true }); }
  return { games: games.sort((a, b) => a.name.localeCompare(b.name)), unknownSteam };
}

function detectAll(env = process.env, customs = []) {
  const pf86 = env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', pd = env.ProgramData || 'C:\\ProgramData';
  const steamRoots = [path.join(pf86, 'Steam'), path.join(env.ProgramFiles || 'C:\\Program Files', 'Steam')].filter(p => fs.existsSync(p));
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

module.exports = { detectAll, detectSteam, detectEpic, detectRiot, match, findExe, profileFor, gpuGet, gpuSet, okExe, KEY };
