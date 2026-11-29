// Peças comuns dos componentes opcionais de IA: baixar conferindo tamanho e SHA-256, extrair e ligar o llama-server
// escondido, só para este PC e com chave aleatória.
const { spawn, execFile } = require('child_process');
const fs = require('fs'), path = require('path'), net = require('net'), crypto = require('crypto');

async function download(part, dir, onBytes, signal) {
  const dest = path.join(dir, part.file), tmp = `${dest}.part`;
  const r = await fetch(part.url, { signal, headers: { 'User-Agent': 'alchemy-tweaks' } });
  if (!r.ok) throw new Error(`O servidor respondeu ${r.status} ao baixar ${part.file}.`);
  const hash = crypto.createHash('sha256'), fd = fs.openSync(tmp, 'w'); let n = 0, last = 0;
  try {
    for await (const chunk of r.body) {
      n += chunk.length; if (n > part.size) throw new Error(`${part.file} veio maior que o esperado; descartado.`);
      hash.update(chunk); fs.writeSync(fd, chunk);
      if (Date.now() - last > 200) { last = Date.now(); onBytes(n); }
    }
    if (n !== part.size || hash.digest('hex') !== part.sha256) throw new Error(`${part.file} não confere com o arquivo esperado; descartado.`);
  } catch (e) { fs.closeSync(fd); fs.rmSync(tmp, { force: true }); throw e; }
  fs.closeSync(fd); fs.renameSync(tmp, dest); return dest;
}

// tar do próprio Windows (o do Git no PATH não abre zip)
const extract = (zip, to) => new Promise((ok, no) => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', to], { windowsHide: true },
  e => (e ? no(new Error('Não foi possível extrair o llama.cpp.')) : ok())));

// baixa as partes que faltam; zips vão para a pasta `to` e são apagados
async function install(parts, dir, { onProgress, signal }) {
  const total = parts.reduce((a, p) => a + p.size, 0); let done = 0;
  fs.mkdirSync(dir, { recursive: true });
  const disk = fs.statfsSync(dir); if (disk.bavail * disk.bsize < total * 1.15 + 2e8) throw new Error(`Falta espaço em disco (são necessários cerca de ${((total * 1.15 + 2e8) / 1e9).toFixed(1)} GB livres).`);
  for (const p of parts) {
    if (p.has && fs.existsSync(p.has)) { done += p.size; continue; }
    const file = await download(p, dir, n => onProgress({ done: done + n, total }), signal);
    if (p.to) { fs.mkdirSync(p.to, { recursive: true }); await extract(file, p.to); fs.rmSync(file, { force: true }); if (!fs.existsSync(p.has)) throw new Error('llama-server.exe não veio no pacote.'); }
    done += p.size;
  }
  onProgress({ done: total, total });
}

const message = (e, signal) => (signal?.aborted ? 'Instalação cancelada.' : e.message === 'fetch failed' ? 'Sem conexão com a internet.' : e.message);

const freePort = () => new Promise(res => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });

// liga o llama-server e espera ficar pronto; onExit avisa se ele cair depois
async function serve(exe, args, { seconds = 60, onExit } = {}) {
  const port = await freePort(), key = crypto.randomBytes(24).toString('hex');
  const child = spawn(exe, [...args, '--host', '127.0.0.1', '--port', String(port)], { windowsHide: true, stdio: 'ignore', env: { ...process.env, LLAMA_API_KEY: key } });
  let dead = false; child.on('error', () => (dead = true)); child.on('exit', () => { dead = true; onExit?.(child); });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < seconds * 4 && !dead; i++) {
    await new Promise(r => setTimeout(r, 250));
    try { if ((await fetch(`${url}/health`)).ok) return { child, url, headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` } }; } catch {}
  }
  child.kill(); throw new Error('A IA não iniciou. Tente remover e instalar de novo.');
}

module.exports = { download, extract, install, message, serve };
