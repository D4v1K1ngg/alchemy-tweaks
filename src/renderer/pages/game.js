(() => {
const G = { st: null, procs: [], hist: [], res: null, proc: '', secs: 30, label: '', busy: false };
let root;

const BOUND = { gpu: ['r-exp', 'GPU'], cpu: ['r-mod', 'CPU'], cap: ['applied', 'Teto de FPS'], balanced: ['r-baixo', 'Equilibrado'], unknown: ['ev-none', '—'] };
const delta = (cur, prev, lowerBetter) => { if (prev == null || !prev) return ''; const d = Math.round(((lowerBetter ? prev - cur : cur - prev) / prev) * 1000) / 10; return `<span class="delta ${d > 1 ? 'up' : d < -1 ? 'down' : ''}">${d > 0 ? '+' : ''}${d}%</span>`; };
const fmtDate = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function chart(r) {
  const s = r.series || []; if (s.length < 2) return '';
  const w = 700, h = 140, pad = 6, hi = Math.max(...s, r.ftP99 * 1.4), X = i => pad + i / (s.length - 1) * (w - 2 * pad), Y = v => h - pad - v / hi * (h - 2 * pad);
  return `<svg class="stress-chart gm-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><line x1="0" x2="${w}" y1="${Y(r.ftP99)}" y2="${Y(r.ftP99)}" stroke="var(--r-exp)" stroke-dasharray="4 4" opacity=".6"/><line x1="0" x2="${w}" y1="${Y(r.ftP50)}" y2="${Y(r.ftP50)}" stroke="var(--r-baixo)" stroke-dasharray="4 4" opacity=".6"/>
    <polyline fill="none" stroke="var(--violet)" stroke-width="1.6" points="${s.map((v, i) => `${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(' ')}"/></svg>
    <div class="legend"><span><i style="background:var(--violet)"></i>Frametime (ms, maior de cada janela)</span><span><i style="background:var(--r-baixo)"></i>mediana ${r.ftP50} ms</span><span><i style="background:var(--r-exp)"></i>p99 ${r.ftP99} ms</span></div>`;
}

function paint() {
  if (!root?.isConnected) return;
  const st = G.st;
  if (st && !st.installed) {
    $('#pm-body', root).innerHTML = `<div class="panel pm-install"><h2>Falta o PresentMon</h2>
      <p>O Analisador de jogo usa o <b>PresentMon</b> (Intel, código aberto) para medir FPS, 1% low e frametime reais. Ele não vem junto com o app: instale com um comando, que mostra a versão, o tamanho e a origem antes de baixar e confere a assinatura digital da Intel.</p>
      <pre class="doc-pre">npm run get-presentmon            # só mostra o que seria baixado
npm run get-presentmon -- --yes   # baixa (≈ 1 MB) e instala em vendor/presentmon</pre><p class="s">Depois, volte a esta página e clique em “Atualizar lista”.</p></div>`;
    return;
  }
  const r = G.res, p = r?.prev;
  $('#pm-body', root).innerHTML = `
    <div class="panel"><div class="panel-h"><h3>Capturar</h3><span>${st?.info ? `PresentMon ${esc(st.info.version)} · assinado pela Intel` : ''}</span></div>
      <div class="pm-form">
        <label>Jogo / programa<select id="pm-proc" class="select">${G.procs.length ? '' : '<option value="">Nenhum programa com janela encontrado</option>'}${[true, false].map(g => { const l = G.procs.filter(x => x.game === g); return l.length ? `<optgroup label="${g ? 'Jogos conhecidos' : 'Outros programas com janela'}">${l.map(x => `<option value="${esc(x.name)}" ${x.name === G.proc ? 'selected' : ''}>${esc(x.name)}${x.title ? ' — ' + esc(x.title.slice(0, 40)) : ''}</option>`).join('')}</optgroup>` : ''; }).join('')}</select></label>
        <label>Duração<select id="pm-secs" class="select">${[15, 30, 60, 120].map(s => `<option value="${s}" ${s === G.secs ? 'selected' : ''}>${s} s</option>`).join('')}</select></label>
        <label>Nome da captura (opcional)<input id="pm-label" class="inp" maxlength="50" placeholder="ex: antes do perfil E-sport" value="${esc(G.label)}"></label>
        <button class="btn primary" id="pm-go" ${G.busy || !G.proc ? 'disabled' : ''}>Capturar</button></div>
      <p class="s">Como usar: abra o jogo, entre numa partida ou cena representativa, clique em <b>Capturar</b> e volte ao jogo (Alt+Tab). A captura só lê os quadros apresentados; não altera nada.</p></div>
    ${r && r.ok ? `
    <div class="panel" style="margin-top:14px"><div class="panel-h"><h3>${esc(r.process)}${r.label ? ' · ' + esc(r.label) : ''}</h3><span>${r.frames} quadros em ${r.seconds} s · ${esc(r.mode || 'modo de apresentação n/d')}</span></div>
      <div class="pm-cards">
        <div class="bn-card"><div class="k">FPS médio</div><div class="v">${r.fpsAvg}</div>${p ? delta(r.fpsAvg, p.fpsAvg) : ''}</div>
        <div class="bn-card"><div class="k">1% low</div><div class="v">${r.fps1Low}<small> FPS</small></div>${p ? delta(r.fps1Low, p.fps1Low) : ''}</div>
        <div class="bn-card"><div class="k">0,1% low</div><div class="v">${r.fps01Low}<small> FPS</small></div></div>
        <div class="bn-card"><div class="k">Frametime p99</div><div class="v">${r.ftP99}<small> ms</small></div>${p ? delta(r.ftP99, p.ftP99, true) : ''}</div>
        <div class="bn-card"><div class="k">CPU ocupada</div><div class="v">${r.cpuBusy ?? '—'}<small> ms</small></div></div>
        <div class="bn-card"><div class="k">GPU ocupada</div><div class="v">${r.gpuBusy ?? '—'}<small> ms</small></div></div></div>
      ${p ? `<p class="s">Comparado com a captura anterior (${esc(p.label || fmtDate(p.at))}).</p>` : ''}
      ${chart(r)}
      <div class="pm-verdict"><span class="badge ${BOUND[r.bound][0]}">${BOUND[r.bound][1]}</span><b>${esc(r.title)}</b>${r.advice.map(a => `<p>${esc(a)}</p>`).join('')}
        <p class="s">${r.stutters} quadro(s) com pico (${r.stutterPct}%)${r.droppedPct != null ? ` · ${r.droppedPct}% descartados` : ''}${r.displayLatency != null ? ` · latência até a tela ${r.displayLatency} ms` : ''}. Vale só para esta captura: repita em outras cenas e depois de cada ajuste.</p></div></div>` : r && !r.ok ? `<div class="notice err" style="margin-top:14px">${esc(r.error)}</div>` : ''}
    ${G.hist.length ? `<div class="panel" style="margin-top:14px;padding:6px 12px"><table class="tbl"><thead><tr><th>Captura</th><th>Programa</th><th>Quando</th><th>FPS</th><th>1% low</th><th>p99 (ms)</th><th>Leitura</th></tr></thead><tbody>${[...G.hist].reverse().map(h => `<tr class="pm-row" data-id="${h.id}"><td><b>${esc(h.label || '—')}</b></td><td>${esc(h.process)}</td><td>${fmtDate(h.at)}</td><td>${h.fpsAvg}</td><td>${h.fps1Low}</td><td>${h.ftP99}</td><td><span class="badge ${BOUND[h.bound]?.[0] || ''}">${BOUND[h.bound]?.[1] || '—'}</span></td></tr>`).join('')}</tbody></table>
      <div class="btnrow" style="padding:6px 0"><button class="btn ghost small" id="pm-clear">Limpar histórico</button></div></div>` : ''}`;
  $('#pm-proc', root)?.addEventListener('change', e => (G.proc = e.target.value)); $('#pm-secs', root)?.addEventListener('change', e => (G.secs = +e.target.value));
  $('#pm-label', root)?.addEventListener('input', e => (G.label = e.target.value)); $('#pm-go', root)?.addEventListener('click', capture);
  root.querySelectorAll('.pm-row').forEach(tr => (tr.onclick = async () => { const c = await window.api.pm.get(+tr.dataset.id); if (c) { G.res = { ...c, ok: true }; paint(); } }));
  $('#pm-clear', root)?.addEventListener('click', async () => { if (await confirmModal('Limpar histórico?', '<p>Apaga todas as capturas salvas.</p>', 'Limpar')) { G.hist = await window.api.pm.clear(); G.res = null; paint(); } });
}

async function capture() {
  if (!S.admin) return toast('Execute como administrador: o PresentMon exige.');
  G.busy = true; paint();
  Progress.open({ title: `Capturando ${G.proc}`, unit: 'Segundos', onCancel: () => window.api.pm.cancel() });
  Progress.set({ pct: 0, label: 'Volte ao jogo (Alt+Tab) — capturando quadros…', sub: `${G.secs} s de captura`, restartClock: true });
  const r = await window.api.pm.capture({ process: G.proc, seconds: G.secs, label: G.label });
  G.busy = false;
  if (r.error) Progress.finish({ ok: false, title: 'Não foi possível capturar', text: r.error });
  else if (r.cancelled) Progress.finish({ ok: false, title: 'Captura cancelada', text: '' });
  else if (!r.ok) Progress.finish({ ok: false, title: 'Captura sem dados', text: r.error, rows: [{ text: G.proc, detail: r.error }] });
  else { G.res = r; G.label = ''; G.hist = await window.api.pm.history(); Progress.finish({ ok: true, title: 'Captura concluída', text: `${r.fpsAvg} FPS médios · 1% low ${r.fps1Low} · ${r.title}` }); }
  if (r && !r.error && !r.cancelled && !r.ok) G.res = r;
  paint();
}

window.api.pm.onEvent(ev => { if (ev.type === 'tick' && Progress.active()) Progress.set({ pct: Math.min(99, ev.elapsed / ev.seconds * 100), done: Math.round(ev.elapsed), total: ev.seconds }); });

async function load() {
  [G.st, G.procs, G.hist] = await Promise.all([window.api.pm.status(), window.api.pm.procs(), window.api.pm.history()]);
  if (!G.procs.some(p => p.name === G.proc)) G.proc = G.procs[0]?.name || '';
  paint();
}

Pages.game = {
  title: 'Analisador de jogo', icon: 'fps',
  render(r, params = {}) {
    root = r; if (params.proc) G.proc = params.proc;
    r.innerHTML = `<div class="nw"><div class="page-head"><h1>Analisador de jogo</h1><span class="sub-note">FPS, 1% low e frametime reais, com diagnóstico automático do gargalo</span><button class="btn small" id="pm-refresh">Atualizar lista</button></div><div id="pm-body"></div></div>`;
    $('#pm-refresh', r).onclick = load; paint(); load();
  },
  destroy() { root = null; },
};
})();
