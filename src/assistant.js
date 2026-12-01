// Componente opcional do assistente: llama.cpp (so CPU) + EmbeddingGemma, baixados quando o usuario pede.
// Cada arquivo e conferido por tamanho e SHA-256 fixados aqui. O servidor escuta so no proprio PC, com chave aleatoria,
// e e encerrado apos alguns minutos sem uso.
const fs = require('fs'), os = require('os'), path = require('path');
const core = require('./assistant-core');
const comp = require('./component');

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
  const cache = new Map();   // texto -> vetor (achados, ajustes e jogos se repetem entre perguntas)
  const installed = () => fs.existsSync(exe) && fs.existsSync(model) && fs.statSync(model).size === PARTS[1].size;
  const status = () => ({ installed: installed(), installing: !!job, size: total });

  async function install() {
    if (job) return { error: 'A instalação já está em andamento.' };
    job = new AbortController(); const { signal } = job;
    try {
      log('INFO', 'Assistente: baixando o componente');
      await comp.install([{ ...PARTS[0], to: bin, has: exe }, { ...PARTS[1], has: installed() ? model : null }], dir, { onProgress, signal });
      log('OK', 'Assistente instalado'); return { ok: true };
    } catch (e) { const msg = comp.message(e, signal); log('WARN', `Assistente: ${msg}`); return { error: msg }; }
    finally { job = null; }
  }

  function stop() { clearTimeout(idle); if (server) { try { server.child.kill(); } catch {} server = null; } index = null; }
  function remove() {
    if (job) job.abort(); stop();
    for (const p of [bin, model]) fs.rmSync(p, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    try { fs.rmdirSync(dir); } catch {}   // so se nao sobrou o consultor
    log('INFO', 'Assistente removido'); return status();
  }

  function start() {
    if (server) return Promise.resolve(server);
    const threads = String(Math.max(1, Math.min(4, os.cpus().length >> 1)));
    return (starting ||= comp.serve(exe, ['-m', model, '--embeddings', '--device', 'none', '-ngl', '0', '-t', threads, '-tb', threads, '-c', '2048', '-ub', '2048'],
      { seconds: 30, onExit: c => { if (server?.child === c) { server = null; index = null; } } }).then(s => (server = s)).finally(() => (starting = null)));
  }
  async function embed(s, input) {
    const r = await fetch(`${s.url}/v1/embeddings`, { method: 'POST', headers: s.headers, body: JSON.stringify({ input }), signal: AbortSignal.timeout(60000) });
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

  // consultor sem modelo de conversa: quais achados do diagnostico tem a ver com a pergunta (nada e gerado)
  // min: semelhanca minima (a busca sempre devolve os n mais proximos, mesmo sem nada a ver)
  async function related(question, findings, n = 3, min = -1) {
    const q = String(question || '').trim().slice(0, 300);
    if (q.length < 3) return { error: 'Escreva a sua pergunta.' };
    if (!installed()) return { error: 'Instale o assistente primeiro.' };
    try {
      clearTimeout(idle);
      const s = await start(), texts = findings.map(f => core.docText({ title: f.title, text: f.evidence })), missing = texts.filter(t => !cache.has(t));
      for (let i = 0; i < missing.length; i += 16) (await embed(s, missing.slice(i, i + 16))).forEach((v, k) => cache.set(missing[i + k], v));
      const vectors = texts.map(t => cache.get(t));
      const [v] = await embed(s, [core.queryText(q)]);
      return { tags: core.rank(v, vectors, findings, n).filter(f => f.score >= min).map(f => f.tag) };
    } catch (e) { log('WARN', `Assistente: ${e.message}`); return { error: e.message }; }
    finally { clearTimeout(idle); idle = setTimeout(stop, IDLE_MS); }
  }

  return { status, install, related, cancel: () => job?.abort(), remove, search, shutdown() { job?.abort(); stop(); } };
}

module.exports = { createAssistant, PARTS, TERMS };
