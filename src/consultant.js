// Consultor com conversa (opcional, para quem tem placa de vídeo): llama.cpp com Vulkan + Gemma 4 QAT, baixados
// quando o usuário pede. O modelo só recebe o último diagnóstico e escreve texto: não executa nem altera nada.
// É descarregado quando um jogo abre, durante capturas, após alguns minutos parado e ao fechar o app.
const { execFile } = require('child_process');
const fs = require('fs'), path = require('path');
const core = require('./consultant-core');
const comp = require('./component');

const RUNTIME = { file: 'llama-b12839-bin-win-vulkan-x64.zip', size: 39357348, sha256: '679b335cbf2cc54eae058153b45ef72339c7220bd3569fb0d04e543d16d89cd3',
  url: 'https://github.com/ggml-org/llama.cpp/releases/download/b12839/llama-b12839-bin-win-vulkan-x64.zip' };
const MODELS = {
  e4b: { name: 'Gemma 4 E4B', minGB: 5.8, experimental: true, file: 'gemma-4-E4B_q4_0-it.gguf', size: 5154941280, sha256: '676c35070db6dbe52f93e9c864ee0fba4eddea94b9c875d9cb10daff453fbaee',
    url: 'https://huggingface.co/google/gemma-4-E4B-it-qat-q4_0-gguf/resolve/4b4a2c1d584be7264f87aac328a1bc739ce81b6c/gemma-4-E4B_q4_0-it.gguf' },
  '12b': { name: 'Gemma 4 12B', minGB: 11.5, file: 'gemma-4-12b-it-qat-q4_0.gguf', size: 6975879296, sha256: '93567e57a8fe10b23569b9d9ec38cd005deedf71e29477c421a4b83f418a538b',
    url: 'https://huggingface.co/google/gemma-4-12B-it-qat-q4_0-gguf/resolve/29d097773436b69ff9feafd636ab4cf873786537/gemma-4-12b-it-qat-q4_0.gguf' },
};
const IDLE_MS = 5 * 60e3;

// memória dedicada da maior placa de vídeo (registro do driver; vale para NVIDIA, AMD e Intel)
const gpuInfo = () => new Promise(res => execFile('powershell.exe', ['-NoProfile', '-Command',
  "Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*' -ErrorAction SilentlyContinue | Where-Object { $_.'HardwareInformation.qwMemorySize' } | Sort-Object { [int64]$_.'HardwareInformation.qwMemorySize' } -Descending | Select-Object -First 1 | ForEach-Object { '{0}|{1}' -f $_.DriverDesc, [int64]$_.'HardwareInformation.qwMemorySize' }"],
  { windowsHide: true }, (_e, out) => { const [name, bytes] = String(out || '').trim().split('|'); res({ name: name || null, gb: bytes ? Math.round(+bytes / 2 ** 30 * 10) / 10 : 0 }); }));

function createConsultant({ dir, log, onProgress, onToken, busy }) {
  const bin = path.join(dir, 'llama-gpu'), exe = path.join(bin, 'llama-server.exe');
  const modelPath = k => path.join(dir, MODELS[k].file);
  const installed = k => fs.existsSync(exe) && fs.existsSync(modelPath(k)) && fs.statSync(modelPath(k)).size === MODELS[k].size;
  let job = null, server = null, starting = null, idle = null, abort = null, gpu = null;

  async function status() {
    gpu ||= await gpuInfo();
    return { gpu, installing: job?.key || null,
      models: Object.entries(MODELS).map(([key, m]) => ({ key, name: m.name, experimental: !!m.experimental, minGB: m.minGB, size: m.size + (fs.existsSync(exe) ? 0 : RUNTIME.size), installed: installed(key), fits: core.fits(gpu.gb, m.minGB) })) };
  }

  async function install(key) {
    if (!MODELS[key]) return { error: 'Modelo desconhecido.' };
    if (job) return { error: 'Já existe uma instalação em andamento.' };
    if (!core.fits((gpu ||= await gpuInfo()).gb, MODELS[key].minGB)) return { error: 'A placa de vídeo deste PC não atende a este modelo.' };
    job = Object.assign(new AbortController(), { key }); const me = job;
    try {
      log('INFO', `Consultor: baixando ${MODELS[key].name}`);
      await comp.install([{ ...RUNTIME, to: bin, has: exe }, { ...MODELS[key], has: installed(key) ? modelPath(key) : null }], dir, { onProgress, signal: me.signal });
      log('OK', `Consultor instalado: ${MODELS[key].name}`); return { ok: true };
    } catch (e) { const msg = comp.message(e, me.signal); log('WARN', `Consultor: ${msg}`); return { error: msg }; }
    finally { job = null; }
  }

  function unload() { clearTimeout(idle); abort?.abort(); if (server) { try { server.child.kill(); } catch {} server = null; } }
  function remove(key) {
    if (job?.key === key) job.abort(); unload();
    if (MODELS[key]) fs.rmSync(modelPath(key), { force: true, maxRetries: 10, retryDelay: 200 });
    if (!Object.keys(MODELS).some(installed)) fs.rmSync(bin, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    try { fs.rmdirSync(dir); } catch {}
    log('INFO', 'Consultor: modelo removido'); return status();
  }

  function start(key) {
    if (server?.key === key) return Promise.resolve(server);
    unload();
    return (starting ||= (async () => {
      const listing = await new Promise(res => execFile(exe, ['--list-devices'], { windowsHide: true }, (_e, o, er) => res(`${o}\n${er}`)));
      const device = core.pickDevice(listing);
      if (!device) throw new Error('Nenhuma placa de vídeo compatível com Vulkan foi encontrada. Atualize o driver.');
      const s = await comp.serve(exe, ['-m', modelPath(key), '--device', device, '-ngl', '999', '-c', '12288', '--parallel', '1', '--jinja'], { seconds: 180, onExit: c => { if (server?.child === c) server = null; } });
      return (server = { ...s, key });
    })().finally(() => (starting = null)));
  }

  // responde em pedaços (onToken) e devolve o texto inteiro
  // opts.extra: trechos do app escolhidos para a pergunta; opts.facts: medicoes ligadas a ela, repetidas junto da pergunta
  async function ask(key, report, messages, opts = {}) {
    const turns = core.history(messages);
    if (!turns.length || turns.at(-1).role !== 'user') return { error: 'Escreva a sua pergunta.' };
    // conversa com um pouco de variação; os relatórios continuam sem (temperatura 0)
    return complete(key, [{ role: 'system', content: core.system(report, opts.extra, opts.owner) }, ...core.remind(turns, opts.facts)], onToken, 2000, 0.7);
  }

  async function complete(key, messages, token, max = 1400, temperature = 0) {
    if (!MODELS[key] || !installed(key)) return { error: 'Instale o consultor primeiro.' };
    if (busy()) return { error: 'Há um jogo ou uma captura em andamento. A conversa fica pausada para não disputar a placa de vídeo.' };
    if (abort) return { error: 'Aguarde a resposta atual terminar.' };
    clearTimeout(idle); let text = '', mine = null;
    try {
      const s = await start(key);
      mine = abort = new AbortController();
      const r = await fetch(`${s.url}/v1/chat/completions`, { method: 'POST', headers: s.headers, signal: AbortSignal.any([mine.signal, AbortSignal.timeout(300000)]),
        body: JSON.stringify({ messages, temperature, top_p: 0.9, max_tokens: max, stream: true, chat_template_kwargs: { enable_thinking: false } }) });
      if (!r.ok) throw new Error((await r.text()).includes('exceed') ? 'A conversa ficou longa demais. Comece uma nova.' : 'O modelo não respondeu.');
      const dec = new TextDecoder(); let buf = '';
      for await (const chunk of r.body) {
        buf += dec.decode(chunk, { stream: true }); const lines = buf.split('\n'); buf = lines.pop();
        for (const l of lines) {
          if (!l.startsWith('data: ') || l.includes('[DONE]')) continue;
          const t = JSON.parse(l.slice(6)).choices?.[0]?.delta?.content; if (t) { text += t; token(t); }
        }
      }
      return text.trim() ? { text: text.trim(), risky: core.risky(text) } : { error: 'O modelo devolveu uma resposta vazia.' };
    } catch (e) {
      if (mine?.signal.aborted) return { text: text.trim(), stopped: true };
      log('WARN', `Consultor: ${e.message}`); return { error: e.message };
    } finally { if (abort === mine) abort = null; clearTimeout(idle); idle = setTimeout(unload, IDLE_MS); }
  }

  return { status, install, cancel: () => job?.abort(), remove, ask, complete, stop: () => abort?.abort(), unload, shutdown() { job?.abort(); unload(); } };
}

module.exports = { createConsultant, MODELS, RUNTIME, gpuInfo };
