// Arquivos duplicados. Para ter certeza o CONTEÚDO é lido aqui no PC e comparado por impressão digital (SHA-256);
// nada sai do computador. Só entram tipos pessoais (fotos, vídeos, músicas, documentos, compactados) em pastas do
// dono: fora ficam Windows, programas, jogos, projetos e o OneDrive (ler um arquivo "só na nuvem" o baixaria).
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { isMainThread, parentPort, workerData, Worker } = require('worker_threads');
const { zone } = require('./space');

const MIN = 1024 * 1024, EDGE = 64 * 1024;
const TYPES = /\.(jpe?g|png|heic|heif|gif|webp|bmp|tiff?|raw|cr2|nef|arw|dng|psd|mp4|mkv|mov|avi|wmv|flv|webm|m4v|3gp|mp3|wav|flac|aac|m4a|ogg|pdf|docx?|xlsx?|pptx?|odt|ods|zip|rar|7z|iso)$/i;
const PROJECT = new Set(['.git', 'package.json', 'cargo.toml', 'go.mod', 'pom.xml']);

// pastas do dono com arquivos de tipo pessoal, a partir de MIN bytes
function candidates(root, { min = MIN, progress = () => {} } = {}) {
  const base = path.resolve(root), out = [], seen = new Set();
  let count = 0, last = Date.now();
  const stack = [''];
  while (stack.length) {
    const rel = stack.pop(), dir = rel ? path.join(base, rel) : base;
    let entries; try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { continue; }
    // pasta de programa (.dll) ou de projeto: nada nela nem abaixo dela
    if (rel && !/(^|[\\/])downloads$/i.test(rel) && entries.some(e => PROJECT.has(e.name.toLowerCase()) || /\.dll$/i.test(e.name))) continue;
    for (const e of entries) {
      if (e.isSymbolicLink()) continue;
      const child = rel ? `${rel}${path.sep}${e.name}` : e.name, win = child.split(path.sep).join('\\');
      if (e.isDirectory()) { if (!/^onedrive/i.test(e.name) && zone(win) === 'seu') stack.push(child); continue; }
      count++;
      if (!e.isFile() || !TYPES.test(e.name) || zone(win) !== 'seu') continue;
      let s; try { s = fs.lstatSync(path.join(base, child), { bigint: true }); } catch { continue; }
      const size = Number(s.size); if (size < min) continue;
      // o mesmo arquivo com dois nomes (ligação) não ocupa espaço duas vezes
      const id = `${s.dev}:${s.ino}`; if (s.ino && seen.has(id)) continue; seen.add(id);
      out.push({ rel: win, size, mtime: Number(s.mtimeMs) });
    }
    if (Date.now() - last >= 400) { last = Date.now(); progress({ stage: 'listar', files: count, dir: rel }); }
  }
  return out;
}

// impressão digital: só as pontas (rápido, para separar) ou o arquivo inteiro (para ter certeza)
function digest(file, size, edgesOnly, onBytes = () => {}) {
  const hash = crypto.createHash('sha256'), buf = Buffer.alloc(edgesOnly ? EDGE : 1 << 20), fd = fs.openSync(file, 'r');
  try {
    if (edgesOnly) {
      for (const pos of [0, Math.max(0, size - EDGE)]) hash.update(buf.subarray(0, fs.readSync(fd, buf, 0, EDGE, pos)));
    } else for (let n; (n = fs.readSync(fd, buf, 0, buf.length, null)) > 0;) { hash.update(buf.subarray(0, n)); onBytes(n); }
  } finally { fs.closeSync(fd); }
  return hash.digest('hex');
}

const groupBy = (list, key) => { const m = new Map(); for (const f of list) { const k = key(f); if (k === null) continue; (m.get(k) || m.set(k, []).get(k)).push(f); } return [...m.values()].filter(g => g.length > 1); };

// grupos de arquivos idênticos, do que mais desperdiça para o que menos
function find(root, opts = {}) {
  const progress = opts.progress || (() => {});
  const safe = fn => f => { try { return fn(f); } catch { return null; } };
  const full = f => path.join(path.resolve(root), ...f.rel.split('\\'));
  const bySize = groupBy(candidates(root, opts), f => f.size);
  const byEdge = bySize.flatMap(g => groupBy(g, safe(f => digest(full(f), f.size, true))));
  const total = byEdge.reduce((a, g) => a + g.reduce((b, f) => b + f.size, 0), 0);
  let done = 0, last = Date.now();
  const tick = n => { done += n; if (Date.now() - last >= 400) { last = Date.now(); progress({ stage: 'comparar', done, total }); } };
  const groups = byEdge.flatMap(g => groupBy(g, safe(f => digest(full(f), f.size, false, tick))))
    .map(files => ({ size: files[0].size, wasted: files[0].size * (files.length - 1), files: files.sort((a, b) => a.mtime - b.mtime) }))
    .sort((a, b) => b.wasted - a.wasted);
  let id = 0;
  for (const g of groups) for (const f of g.files) f.id = id++;
  return { groups, wasted: groups.reduce((a, g) => a + g.wasted, 0) };
}

// o que pode ir para a Lixeira: nunca todas as cópias de um grupo. Devolve { ok: [...], blocked: n }
function choose(groups, ids) {
  const want = new Set(ids), ok = [];
  let blocked = 0;
  for (const g of groups) {
    const sel = g.files.filter(f => want.has(f.id)), keep = g.files.filter(f => !want.has(f.id));
    if (!sel.length) continue;
    if (!keep.length) { blocked++; continue; }
    ok.push(...sel.map(f => ({ ...f, keep })));
  }
  return { ok, blocked };
}
// na hora de apagar: o arquivo não mudou e pelo menos uma cópia que fica continua lá, igual
function stillSafe(root, f) {
  const same = x => { try { const s = fs.lstatSync(path.join(path.resolve(root), ...x.rel.split('\\'))); return s.isFile() && s.size === x.size && Math.abs(s.mtimeMs - x.mtime) <= 1000; } catch { return false; } };
  return same(f) && f.keep.some(same);
}

function scan(root, progress = () => {}) {
  const w = new Worker(__filename, { workerData: { dupes: true, root } });
  const promise = new Promise((resolve, reject) => {
    w.on('message', m => (m.result ? resolve(m.result) : progress(m)));
    w.on('error', reject);
    w.on('exit', code => reject(new Error(code === 1 ? 'Busca cancelada.' : 'A busca parou.')));
  });
  return { promise, cancel: () => w.terminate() };
}
if (!isMainThread && workerData?.dupes) parentPort.postMessage({ result: find(workerData.root, { progress: p => parentPort.postMessage(p) }) });

module.exports = { candidates, find, choose, stillSafe, scan, MIN };
