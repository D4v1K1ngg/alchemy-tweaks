// Análise de espaço em disco. O código varre e soma (a IA não decide nada aqui) e separa por risco:
//   seguro limpar  - temporários e caches (mesma limpeza do Check-up, em junk.js) e a Lixeira
//   você decide    - vídeos, compactados, imagens de disco, instaladores e o que está em Downloads: vai para a Lixeira
//   não mexer      - Windows, programas, dados de programas, jogos e tudo o que não reconhecemos: só informa
// Só nomes, caminhos, tamanhos e datas são lidos; o conteúdo dos arquivos não é aberto. Nunca segue atalhos ou junções.
const fs = require('fs'), path = require('path');
const { isMainThread, parentPort, workerData, Worker } = require('worker_threads');
const junk = require('./junk');

const MB = 2 ** 20, BIG = 100 * MB, KEEP = 300;
const KINDS = {
  video: /\.(mp4|mkv|mov|avi|wmv|flv|webm|m4v)$/i, compactado: /\.(zip|rar|7z|tar|gz|xz)$/i, 'imagem de disco': /\.(iso|img)$/i,
  instalador: /\.(exe|msi|msix|msixbundle|appx)$/i, foto: /\.(psd|tif|tiff|raw|cr2|nef|arw|dng)$/i, áudio: /\.(wav|flac|aiff)$/i,
  'máquina virtual': /\.(vhd|vhdx|vmdk|vdi|qcow2)$/i,
};
const kindOf = name => Object.keys(KINDS).find(k => KINDS[k].test(name)) || 'outro';

const SYSTEM = new Set(['windows', 'program files', 'program files (x86)', 'programdata', '$recycle.bin', 'system volume information', 'recovery', 'boot', '$windows.~bt', '$windows.~ws', '$winreagent', 'windows.old', 'perflogs', 'msocache']);
const ROOT_FILES = /^(pagefile|hiberfil|swapfile|dumpstack\.log)\.?/i;
const APPS = /(^|\\)(appdata|steamapps|steamlibrary|epic games|riot games|xboxgames|windowsapps|wpsystem|gog galaxy|ea games|ubisoft game launcher|battle\.net|node_modules|\.git|\.cargo|\.gradle|\.nuget|\.ollama|\.lmstudio|\.cache)(\\|$)/i;

// relative = caminho a partir da raiz da unidade, com barras do Windows
function zone(relative) {
  const parts = relative.toLowerCase().split('\\');
  if (SYSTEM.has(parts[0]) || (parts.length === 1 && ROOT_FILES.test(parts[0]))) return 'sistema';
  // pasta de jogos na raiz da unidade (C:/Games, D:/Jogos)
  return APPS.test(relative) || (parts.length > 1 && (parts[0] === 'games' || parts[0] === 'jogos')) ? 'programa' : 'seu';
}
// o que a tela deixa mandar para a Lixeira: arquivo pessoal de um tipo que reconhecemos
function canTrash(relative) {
  if (zone(relative) !== 'seu') return false;
  const name = relative.split('\\').pop(), kind = kindOf(name), downloads = /(^|\\)downloads\\/i.test(relative);
  if (kind === 'máquina virtual') return false;
  if (kind === 'instalador') return downloads;   // um .exe fora de Downloads pode ser o próprio programa
  return downloads || kind !== 'outro';
}

// varredura síncrona (roda num worker); progress é chamada de tempos em tempos
function walk(root, { progress = () => {}, big = BIG, every = 400 } = {}) {
  const base = path.resolve(root), folders = new Map(), kinds = {}, files = [];
  const withDll = new Set();   // pasta com .dll é de programa ou jogo: nada dentro dela é oferecido para apagar
  let bytes = 0, count = 0, denied = 0, last = Date.now();
  const add = (key, size) => { const f = folders.get(key) || { bytes: 0, files: 0 }; f.bytes += size; f.files++; folders.set(key, f); };
  const trim = () => { files.sort((a, b) => b.size - a.size); files.length = Math.min(files.length, KEEP); };
  const stack = [''];
  while (stack.length) {
    const rel = stack.pop(), dir = rel ? path.join(base, rel) : base;
    let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { denied++; continue; }
    for (const e of entries) {
      if (e.isSymbolicLink()) continue;
      const child = rel ? `${rel}${path.sep}${e.name}` : e.name;
      if (e.isDirectory()) { stack.push(child); continue; }
      if (!e.isFile()) continue;
      let s; try { s = fs.lstatSync(path.join(base, child)); } catch { denied++; continue; }
      const size = s.size, parts = child.split(path.sep), kind = kindOf(e.name);
      bytes += size; count++;
      if (rel && /\.dll$/i.test(e.name)) withDll.add(rel.split(path.sep).join('\\'));
      add(parts.length > 1 ? parts[0] : '', size);
      if (parts.length > 2) add(`${parts[0]}${path.sep}${parts[1]}`, size);
      if (kind !== 'outro') kinds[kind] = (kinds[kind] || 0) + size;
      if (size >= big) { files.push({ rel: parts.join('\\'), size, mtime: s.mtimeMs, kind }); if (files.length > KEEP * 3) trim(); }
    }
    if (Date.now() - last >= every) { last = Date.now(); progress({ files: count, bytes, dir: rel }); }
  }
  trim();
  // só se sabe quais pastas são de programa depois de ler tudo; Downloads fica de fora (lá moram instaladores soltos)
  const inProgram = r => { const p = r.split('\\'); return !/(^|\\)downloads\\/i.test(r) && p.slice(0, -1).some((_, i) => withDll.has(p.slice(0, i + 1).join('\\'))); };
  const rows = [...folders].map(([key, v]) => ({ rel: key.split(path.sep).join('\\'), ...v }));
  const top = rows.filter(r => r.rel && !r.rel.includes('\\')).sort((a, b) => b.bytes - a.bytes).slice(0, 20)
    .map(r => ({ ...r, zone: zone(r.rel), children: rows.filter(c => c.rel.startsWith(`${r.rel}\\`)).sort((a, b) => b.bytes - a.bytes).slice(0, 8) }));
  return { root: base, bytes, files: count, denied, loose: folders.get('') || { bytes: 0, files: 0 }, folders: top, kinds,
    big: files.map((f, i) => { const program = inProgram(f.rel); return { id: i, ...f, zone: program && zone(f.rel) === 'seu' ? 'programa' : zone(f.rel), trash: !program && canTrash(f.rel) }; }) };
}

// avisos sobre o que ocupa espaço e não se apaga como arquivo comum
// sizes vem de memoryFiles(): o Node não consegue ler o tamanho de arquivos que o Windows mantém abertos
function advice(root, sizes = {}) {
  const out = [], hiber = sizes['hiberfil.sys'] || 0, page = sizes['pagefile.sys'] || 0;
  if (hiber) out.push({ title: 'Arquivo de hibernação (hiberfil.sys)', bytes: hiber, text: 'Serve à hibernação e à Inicialização Rápida. Só some desligando a hibernação nas opções de energia.' });
  if (page) out.push({ title: 'Arquivo de paginação (pagefile.sys)', bytes: page, text: 'É a memória virtual. Não apague; o tamanho se muda nas propriedades do sistema.' });
  if (fs.existsSync(path.join(root, 'Windows.old'))) out.push({ title: 'Instalação anterior (Windows.old)', text: 'Remova em Configurações › Armazenamento › Arquivos temporários. Depois não dá para voltar à versão anterior.', settings: 'ms-settings:storagesense' });
  return out;
}

const memoryFiles = root => new Promise(res => require('child_process').execFile('powershell.exe', ['-NoProfile', '-Command',
  `Get-ChildItem -LiteralPath '${root[0]}:/' -Force -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -in 'pagefile.sys','hiberfil.sys' } | ForEach-Object { '{0}|{1}' -f $_.Name, $_.Length }`],
  { windowsHide: true, timeout: 15000 }, (_e, out) => res(Object.fromEntries(String(out || '').split(String.fromCharCode(10)).map(l => l.trim()).filter(Boolean).map(l => { const [n, s] = l.split('|'); return [n.toLowerCase(), Number(s) || 0]; })))));

// categorias seguras: as do Check-up, mais caches de navegador e shaders do DirectX
function safeCategories(env = process.env) {
  const L = env.LOCALAPPDATA || '';
  const profiles = base => { try { return fs.readdirSync(base).filter(n => n === 'Default' || /^Profile \d+$/.test(n)).map(n => path.join(base, n)); } catch { return []; } };
  const chromium = !L ? [] : ['Google\\Chrome', 'Microsoft\\Edge', 'BraveSoftware\\Brave-Browser'].flatMap(b => profiles(path.join(L, ...b.split('\\'), 'User Data')));
  return [...junk.categories(env),
    { id: 'browser', title: 'Cache dos navegadores', why: 'Cópias de páginas (Chrome, Edge, Brave). Senhas, favoritos e logins ficam. Feche o navegador para limpar tudo.', dirs: chromium.flatMap(p => [path.join(p, 'Cache'), path.join(p, 'Code Cache'), path.join(p, 'GPUCache')]) },
    { id: 'dxcache', title: 'Cache de shaders do DirectX', why: 'Recriado pelos jogos; o primeiro carregamento fica mais lento.', dirs: L ? [path.join(L, 'D3DSCache')] : [] },
  ];
}
const onDrive = (dirs, root) => dirs.filter(d => path.parse(d).root.toLowerCase() === root.toLowerCase());
const recycleDir = (root, sid) => path.join(root, '$Recycle.Bin', sid);

// o que dá para limpar com segurança nesta unidade
async function measureSafe(root, { env = process.env, sid = null } = {}) {
  const out = [];
  for (const c of safeCategories(env)) {
    const dirs = onDrive(c.dirs, root); if (!dirs.length) continue;
    const m = await junk.walk(dirs, { ms: 20000 });
    if (m.bytes >= MB) out.push({ id: c.id, title: c.title, why: c.why, bytes: m.bytes, files: m.files, partial: m.partial });
  }
  if (sid) {
    const m = await junk.walk([recycleDir(root, sid)], { ms: 20000, minAge: 0 });
    if (m.bytes > MB) out.push({ id: 'recycle', title: 'Lixeira desta unidade', why: 'Apaga de vez o que você já jogou fora. Confira a Lixeira antes: não tem volta.', bytes: m.bytes, files: m.files, partial: m.partial });
  }
  return out.sort((a, b) => b.bytes - a.bytes);
}
async function cleanSafe(id, root, { env = process.env, emptyRecycle } = {}) {
  if (id === 'recycle') { await emptyRecycle(root); return {}; }
  const c = safeCategories(env).find(x => x.id === id); if (!c) throw new Error('Categoria de limpeza desconhecida.');
  return junk.walk(onDrive(c.dirs, root), { ms: 300000, remove: true });
}

// varre num worker para a janela não travar; devolve { promise, cancel }
function scan(root, progress = () => {}) {
  const w = new Worker(__filename, { workerData: { space: true, root } });
  const promise = new Promise((resolve, reject) => {
    w.on('message', m => (m.done ? resolve(m.done) : progress(m)));
    w.on('error', reject);
    w.on('exit', code => reject(new Error(code === 1 ? 'Análise cancelada.' : 'A análise parou.')));
  });
  return { promise, cancel: () => w.terminate() };
}

if (!isMainThread && workerData?.space) parentPort.postMessage({ done: walk(workerData.root, { progress: p => parentPort.postMessage(p) }) });

module.exports = { walk, scan, zone, canTrash, kindOf, advice, memoryFiles, safeCategories, measureSafe, cleanSafe, recycleDir };
