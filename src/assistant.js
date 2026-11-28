// Componente opcional do assistente: llama.cpp (so CPU) + EmbeddingGemma, baixados quando o usuario pede.
// Cada arquivo e conferido por tamanho e SHA-256 fixados aqui. O servidor escuta so no proprio PC, com chave aleatoria,
// e e encerrado apos alguns minutos sem uso.
const { spawn, execFile } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path'), net = require('net'), crypto = require('crypto');
const core = require('./assistant-core');

const PARTS = [
  { key: 'server', file: 'llama-b12839-bin-win-cpu-x64.zip', size: 25372609, sha256: '0f480cf605ad49c8aaf5fb18addc2dab74512da414681d929427894f15f77577',
    url: 'https://github.com/ggml-org/llama.cpp/releases/download/b12839/llama-b12839-bin-win-cpu-x64.zip' },
  { key: 'model', file: 'embeddinggemma-300M-Q8_0.gguf', size: 333590944, sha256: 'b5ce9d77a3fc4b3b39ccb5643c36777911cc4eb46a66962eadfa3f5f60490d63',
    url: 'https://huggingface.co/ggml-org/embeddinggemma-300M-GGUF/resolve/0f741b5a6585bd53aeb15cd1372c56f2a0f65e12/embeddinggemma-300M-Q8_0.gguf' },
];
const TERMS = 'https://ai.google.dev/gemma/terms';
const IDLE_MS = 3 * 60e3;

function createAssistant({ dir, tweaks, log, onProgress }) {
  const bin = path.join(dir, 'llama'), exe = path.join(bin, 'llama-server.exe'), model = path.join(dir, PARTS[1].file);
  const total = PARTS.reduce((a, p) => a + p.size, 0);
  let job = null, server = null, starting = null, idle = null, index = null;
  const installed = () => fs.existsSync(exe) && fs.existsSync(model) && fs.statSync(model).size === PARTS[1].size;
  const status = () => ({ installed: installed(), installing: !!job, size: total });

  async function download(part, done, signal) {
    const dest = path.join(dir, part.file), tmp = `${dest}.part`;
    const r = await fetch(part.url, { signal, headers: { 'User-Agent': 'alchemy-tweaks' } });
    if (!r.ok) throw new Error(`O servidor respondeu ${r.status} ao baixar ${part.file}.`);
    const hash = crypto.createHash('sha256'), fd = fs.openSync(tmp, 'w'); let n = 0, last = 0;
    try {
      for await (const chunk of r.body) {
        n += chunk.length; if (n > part.size) throw new Error(`${part.file} veio maior que o esperado; descartado.`);
        hash.update(chunk); fs.writeSync(fd, chunk);
        if (Date.now() - last > 200) { last = Date.now(); onProgress({ done: done + n, total }); }
      }
    } finally { fs.closeSync(fd); }
    if (n !== part.size || hash.digest('hex') !== part.sha256) throw new Error(`${part.file} não confere com o arquivo esperado; descartado.`);
    fs.renameSync(tmp, dest); return dest;
  }

  async function install() {
    if (job) return { error: 'A instalação já está em andamento.' };
    job = new AbortController(); const { signal } = job;
    try {
      fs.mkdirSync(bin, { recursive: true });
      const free = fs.statfsSync(dir); if (free.bavail * free.bsize < total * 1.5) throw new Error('Falta espaço em disco (são necessários cerca de 600 MB livres).');
      log('INFO', 'Assistente: baixando o componente');
      const zip = await download(PARTS[0], 0, signal);
      // tar do proprio Windows (o do Git no PATH nao abre zip)
      await new Promise((ok, no) => execFile(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', zip, '-C', bin], { windowsHide: true }, e => (e ? no(new Error('Não foi possível extrair o llama.cpp.')) : ok())));
      fs.rmSync(zip, { force: true });
      if (!fs.existsSync(exe)) throw new Error('llama-server.exe não veio no pacote.');
      await download(PARTS[1], PARTS[0].size, signal);
      onProgress({ done: total, total }); log('OK', 'Assistente instalado'); return { ok: true };
    } catch (e) {
      for (const p of PARTS) fs.rmSync(path.join(dir, `${p.file}.part`), { force: true });
      const msg = signal.aborted ? 'Instalação cancelada.' : e.message === 'fetch failed' ? 'Sem conexão com a internet.' : e.message;
      log('WARN', `Assistente: ${msg}`); return { error: msg };
    } finally { job = null; }
  }

  function stop() { clearTimeout(idle); if (server) { try { server.child.kill(); } catch {} server = null; } index = null; }
  function remove() { if (job) job.abort(); stop(); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); log('INFO', 'Assistente removido'); return status(); }

  const freePort = () => new Promise(res => { const s = net.createServer().listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => res(port)); }); });
  function start() {
    if (server) return Promise.resolve(server);
    return (starting ||= (async () => {
      const port = await freePort(), key = crypto.randomBytes(24).toString('hex'), threads = String(Math.max(1, Math.min(4, os.cpus().length >> 1)));
      const child = spawn(exe, ['-m', model, '--host', '127.0.0.1', '--port', String(port), '--embeddings', '--device', 'none', '-ngl', '0', '-t', threads, '-tb', threads, '-c', '2048', '-ub', '2048'],
        { windowsHide: true, stdio: 'ignore', env: { ...process.env, LLAMA_API_KEY: key } });
      let dead = false; child.on('error', () => (dead = true)); child.on('exit', () => { dead = true; if (server?.child === child) { server = null; index = null; } });
      const url = `http://127.0.0.1:${port}`;
      for (let i = 0; i < 120 && !dead; i++) {
        await new Promise(r => setTimeout(r, 250));
        try { if ((await fetch(`${url}/health`)).ok) return (server = { child, url, key }); } catch {}
      }
      child.kill(); throw new Error('O assistente não iniciou. Tente remover e instalar de novo.');
    })().finally(() => (starting = null)));
  }
  async function embed(s, input) {
    const r = await fetch(`${s.url}/v1/embeddings`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${s.key}` }, body: JSON.stringify({ input }), signal: AbortSignal.timeout(60000) });
    const j = await r.json(); if (!j.data) throw new Error('O assistente não conseguiu ler o texto.');
    return j.data.map(d => core.unit(d.embedding));
  }

  async function search(question) {
    const q = String(question || '').trim().slice(0, 300);
    if (q.length < 3) return { error: 'Escreva o que está acontecendo.' };
    if (core.unsafe(q)) return { refused: true };
    if (!installed()) return { error: 'Instale o assistente primeiro.' };
    try {
      clearTimeout(idle);
      const s = await start();
      if (!index) {
        const list = core.docs(tweaks), vectors = [];
        for (let i = 0; i < list.length; i += 16) vectors.push(...await embed(s, list.slice(i, i + 16).map(core.docText)));
        index = { list, vectors };
      }
      const [v] = await embed(s, [core.queryText(q)]);
      const results = core.rank(v, index.vectors, index.list).map(({ score, ...d }) => (d.kind === 'tweak' ? { ...d, questions: core.answers(tweaks.find(t => t.id === d.id)) } : d));
      return { results };
    } catch (e) { log('WARN', `Assistente: ${e.message}`); return { error: e.message }; }
    finally { clearTimeout(idle); idle = setTimeout(stop, IDLE_MS); }
  }

  return { status, install, cancel: () => job?.abort(), remove, search, shutdown() { job?.abort(); stop(); } };
}

module.exports = { createAssistant, PARTS, TERMS };
