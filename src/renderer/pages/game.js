(() => {
// Analisador de jogo: captura pelo atalho (ou pelo botão), detalhes de cada captura, comparação e exportação.
const G = { st: null, rec: null, procs: [], hist: [], cur: null, picked: new Set(), cmp: null, proc: '', note: '', tab: 'frames', zoom: null, id: null };
let root;
const BOUND = { gpu: ['r-exp', 'Gargalo de GPU'], cpu: ['r-mod', 'Gargalo de CPU'], cap: ['applied', 'Teto de FPS'], balanced: ['r-baixo', 'Equilibrado'], unknown: ['ev-none', '—'] };
const key = h => h.replace('Control', 'Ctrl');
const fmtDate = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const n = (v, u = '') => (v == null ? '—' : `${v.toLocaleString('pt-BR')}${u}`);
const select = (id, list, cur) => `<select id="${id}" class="select">${list.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
const keepScroll = f => { const p = $('#page'), y = p?.scrollTop; f(); if (y != null) p.scrollTop = y; };

// ---------- captura ----------
function statusHtml() {
  const s = G.rec?.state || { phase: 'idle' }, busy = G.rec?.busy;
  if (!busy) return `<div class="cp-status"><span class="cp-dot"></span><div><b>Pronto para capturar</b><small>${esc(s.message || `Entre no jogo e aperte ${key(G.rec.settings.hotkey)}, ou use o botão.`)}</small></div><button class="btn primary" id="cp-go" ${S.admin ? '' : 'disabled'}>Capturar agora</button></div>`;
  const rounds = s.rounds > 1 ? ` · rodada ${s.round} de ${s.rounds}` : '';
  const title = s.phase === 'countdown' ? `Começando em ${s.left}…${rounds}` : s.phase === 'processing' ? 'Processando a captura…' : s.phase === 'recording' ? `Capturando desempenho${rounds}` : 'Preparando…';
  const time = s.phase === 'recording' ? `${mmss(s.elapsed)}${s.duration ? ` / ${mmss(s.duration)}` : ''}` : '';
  return `<div class="cp-status on"><span class="cp-dot"></span><div><b>${title}</b><small>${s.phase === 'recording' ? `Aperte ${key(G.rec.settings.hotkey)} para encerrar.` : 'Volte ao jogo.'}</small></div><span class="cp-time">${time}</span>
    ${s.phase === 'recording' ? '<button class="btn primary" id="cp-stop">Encerrar e analisar</button>' : ''}<button class="btn ghost" id="cp-cancel">Cancelar</button></div>`;
}

function capturePanel() {
  const c = G.rec.settings, presets = [15, 30, 60, 120, 300], custom = c.duration && !presets.includes(c.duration);
  return `<div class="panel"><div id="cp-live">${statusHtml()}</div>
    ${!G.rec.hotkeyOk ? `<div class="notice err" style="margin-top:10px">O atalho ${esc(key(c.hotkey))} já está em uso por outro programa. Escolha outro.</div>` : ''}${!S.admin ? '<div class="notice" style="margin-top:10px">Abra como administrador: o Windows exige para medir quadros.</div>' : ''}
    <details class="cp-opts" ${G.opts ? 'open' : ''}><summary>Opções da captura</summary><div class="cp-form">
      <label>Jogo / programa${select('cp-proc', [['', 'Automático (o jogo em primeiro plano)'], ...G.procs.map(p => [p.name, `${p.name}${p.title ? ` — ${p.title.slice(0, 36)}` : ''}`])], G.proc)}</label>
      <label>Duração${select('cp-dur', [...presets.map(s => [s, s < 120 ? `${s} s` : `${s / 60} min`]), ['custom', 'Personalizada…'], [0, 'Até eu apertar o atalho']], custom ? 'custom' : c.duration)}</label>
      ${custom || G.custom ? `<label>Segundos (5 a ${G.rec.max})<input id="cp-secs" class="inp" type="number" min="5" max="${G.rec.max}" value="${c.duration || 90}"></label>` : ''}
      <label>Contagem antes${select('cp-delay', [0, 3, 5, 10, 15, 30].map(s => [s, s ? `${s} s` : 'Sem contagem']), c.delay)}</label>
      <label>Rodadas (com média)${select('cp-rounds', [1, 2, 3, 4, 5].map(s => [s, s === 1 ? '1' : `${s} + média`]), c.rounds)}</label>
      <label>Atalho${select('cp-key', G.rec.hotkeys.map(h => [h, key(h)]), c.hotkey)}</label>
      <label class="cp-wide">Observação para as próximas capturas<input id="cp-note" class="inp" maxlength="120" placeholder="ex: mapa Erangel, depois do perfil E-sport" value="${esc(G.note)}"></label></div>
    <div class="cp-flags"><div class="st-row" data-flag="sound"><span class="switch${c.sound ? ' on' : ''}"></span><span><b>Aviso sonoro</b><em> — no início e no fim</em></span></div>
      <div class="st-row" data-flag="keepInTray"><span class="switch${c.keepInTray ? ' on' : ''}"></span><span><b>Manter na bandeja ao fechar</b><em> — para o atalho continuar valendo com a janela fechada</em></span></div></div></details></div>`;
}

// ---------- detalhes ----------
const MAIN = new Set(['FPS médio', '1% low', '0,1% low', 'Travadinhas']);
const tile = ([k, v, u]) => `<div><small>${k}</small><b>${n(v, u)}</b></div>`;
function detail(r) {
  const tiles = [['FPS médio', r.fpsAvg], ['1% low', r.fps1Low], ['0,2% low', r.fps02Low], ['0,1% low', r.fps01Low], ['FPS mínimo', r.fpsMin], ['FPS máximo', r.fpsMax],
    ['Frametime P95', r.ftP95, ' ms'], ['Frametime P99', r.ftP99, ' ms'], ['P99,9', r.ftP999, ' ms'], ['Desvio padrão', r.ftStd, ' ms'], ['Entre quadros', r.ftVar, ' ms'], ['Travadinhas', r.eventCount ?? r.stutters]];
  const full = !!r.timeline, tabs = [['frames', 'Frametime'], ...(r.sensors?.length ? [['sensors', 'Sensores']] : []), ...(full ? [['dist', 'Distribuição'], ['events', `Travadinhas (${r.eventCount})`]] : [])];
  if (!tabs.some(t => t[0] === G.tab)) G.tab = 'frames';
  return `<div class="panel" style="margin-top:14px"><div class="panel-h"><div><h3>${esc(r.name || r.process)}</h3><div class="s">${esc(r.process)} · ${fmtDate(r.at)} · ${n(r.frames)} quadros em ${n(r.seconds, ' s')}${r.mode ? ` · ${esc(r.mode)}` : ''}</div></div>
      <div class="btnrow">${aiButton(`Analise a captura "${r.name || r.process}" de ${fmtWhen(r.at)}.`)}<button class="btn small" data-exp="csv" ${full ? '' : 'disabled'}>CSV</button><button class="btn small" data-exp="png" ${full ? '' : 'disabled'}>Imagem</button><button class="btn small" data-exp="html">Relatório</button></div></div>
    <div class="cp-names"><input id="cp-name" class="inp" maxlength="80" value="${esc(r.name || '')}" placeholder="Nome da captura"><input id="cp-onote" class="inp" maxlength="120" value="${esc(r.note || '')}" placeholder="Observação"></div>
    <div class="cp-tiles">${tiles.filter(([k]) => MAIN.has(k)).map(tile).join('')}</div>
    <details class="cp-opts" ${G.more ? 'open' : ''} data-more><summary>Mais números</summary><div class="cp-tiles">${tiles.filter(([k]) => !MAIN.has(k)).map(tile).join('')}</div></details>
    <div class="pm-verdict"><span class="badge ${BOUND[r.bound]?.[0] || ''}">${BOUND[r.bound]?.[1] || '—'}</span><b>${esc(r.title || '')}</b>${(r.advice || []).map(a => `<p>${esc(a)}</p>`).join('')}
      <p class="s">${r.cpuBusy != null ? `CPU ocupada ${n(r.cpuBusy, ' ms')} · GPU ocupada ${n(r.gpuBusy, ' ms')} por quadro. ` : ''}${r.displayLatency != null ? `Latência até a tela ${n(r.displayLatency, ' ms')}. ` : ''}${r.sensorSummary?.limited ? `A GPU esteve limitada em ${r.sensorSummary.limited.pct}% do tempo (${esc(r.sensorSummary.limited.main)}).` : ''}</p></div>
    <div class="chips" style="margin:14px 0 10px">${tabs.map(([k, l]) => `<button class="fchip ${G.tab === k ? 'active' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
    <div id="cp-chart"></div></div>`;
}

function drawDetail() {
  const r = G.cur, box = $('#cp-chart', root); if (!r || !box) return;
  if (G.tab === 'frames') {
    const pts = r.timeline || (r.series || []).map((v, i, a) => [r.seconds * i / a.length, v]);
    if (!pts.length) { box.innerHTML = '<div class="muted-note">Uma média de rodadas não tem linha do tempo: abra cada rodada no histórico.</div>'; return; }
    box.innerHTML = '<h4>Frametime (ms) ao longo da captura — quanto mais baixo e liso, melhor</h4><div id="cp-ft"></div>';
    Charts.line($('#cp-ft', box), [{ name: 'Frametime', points: pts }], { height: 240, unit: ' ms', xUnit: ' s', zoom: true, range: G.zoom, onZoom: z => (G.zoom = z) });
  } else if (G.tab === 'sensors') {
    const defs = [['gpu', 'Uso de GPU', '%'], ['temp', 'Temperatura da GPU', ' °C'], ['clock', 'Clock da GPU', ' MHz'], ['power', 'Potência da GPU', ' W'], ['cpu', 'Uso de CPU (média)', '%'], ['cpumax', 'Núcleo mais usado', '%'], ['ram', 'Memória em uso', ' GB']];
    const list = defs.filter(([k]) => r.sensors.some(s => s[k] != null));
    box.innerHTML = `<div class="cp-sensors">${list.map(([k, l, u]) => `<div><h4>${l} <small>média ${n(r.sensorSummary?.[k]?.avg, u)} · máx ${n(r.sensorSummary?.[k]?.max, u)}</small></h4><div id="cp-s-${k}"></div></div>`).join('')}</div>`;
    for (const [k, , u] of list) Charts.line($(`#cp-s-${k}`, box), [{ name: k, points: r.sensors.filter(s => s[k] != null).map(s => [s.t, s[k]]) }], { height: 130, unit: u, xUnit: ' s', yZero: k === 'gpu' || k === 'cpu' || k === 'cpumax' });
  } else if (G.tab === 'dist') {
    box.innerHTML = '<div class="grid2"><div><h4>Quantos quadros em cada faixa de frametime</h4><div id="cp-hist"></div></div><div><h4>Tempo abaixo de cada taxa</h4><div id="cp-below"></div></div></div><h4>Frametime por percentil (ms)</h4><div id="cp-curve"></div>';
    Charts.bars($('#cp-hist', box), r.hist.filter(h => h.pct > 0).map(h => ({ label: h.hi == null ? `acima de ${n(h.lo)} ms` : `${n(h.lo)}–${n(h.hi)} ms`, value: h.pct, text: `${n(h.pct)}%` })));
    Charts.bars($('#cp-below', box), r.below.map(b => ({ label: `abaixo de ${b.fps} FPS`, value: b.pct, text: `${n(b.pct)}% (${n(b.seconds, ' s')})` })));
    Charts.line($('#cp-curve', box), [{ name: 'Frametime', points: r.curve }], { height: 180, unit: ' ms', xUnit: '%' });
  } else {
    box.innerHTML = r.events.length ? `<p class="s">${r.eventCount} quadro(s) muito acima do normal${r.eventCount > r.events.length ? `; mostrando os ${r.events.length} piores` : ''}. As colunas mostram o que o PC fazia naquele instante.</p><div class="cp-scroll"><table class="tbl"><thead><tr><th>Instante</th><th>Quadro</th><th>CPU no quadro</th><th>GPU no quadro</th><th>Uso GPU</th><th>Temp.</th><th>Limitador</th><th>CPU / núcleo máx.</th></tr></thead><tbody>${r.events.map(e => `<tr><td>${n(e.t, ' s')}</td><td><b>${n(e.ft, ' ms')}</b></td><td>${n(e.cpuBusy, ' ms')}</td><td>${n(e.gpuBusy, ' ms')}</td><td>${n(e.gpu, '%')}</td><td>${n(e.temp, ' °C')}</td><td>${esc(e.limit || '—')}</td><td>${n(e.cpu, '%')} / ${n(e.cpumax, '%')}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Nenhuma travadinha nesta captura.</div>';
  }
}

// ---------- comparação ----------
const ROWS = [['FPS médio', 'fpsAvg'], ['1% low', 'fps1Low'], ['0,2% low', 'fps02Low'], ['0,1% low', 'fps01Low'], ['Frametime P95', 'ftP95', true], ['Frametime P99', 'ftP99', true], ['P99,9', 'ftP999', true], ['Desvio padrão', 'ftStd', true], ['Entre quadros', 'ftVar', true], ['CPU ocupada', 'cpuBusy', true], ['GPU ocupada', 'gpuBusy', true]];
function compareHtml() {
  const list = G.cmp; if (!list) return '';
  const base = list[0], d = (v, b, low) => { if (v == null || !b) return ''; const p = Math.round(((low ? b - v : v - b) / b) * 1000) / 10; return ` <span class="delta ${p > 1 ? 'up' : p < -1 ? 'down' : ''}">${p > 0 ? '+' : ''}${p}%</span>`; };
  return `<div class="panel" style="margin-top:14px"><div class="panel-h"><h3>Comparação</h3><button class="btn ghost small" id="cp-cmp-close">Fechar</button></div>
    <div class="cp-scroll"><table class="tbl"><thead><tr><th>Métrica</th>${list.map((r, i) => `<th><i class="cp-key" style="background:${Charts.color(i)}"></i>${esc(r.name || r.process)}${i ? '' : ' (base)'}</th>`).join('')}</tr></thead><tbody>${ROWS.map(([l, k, low]) => `<tr><td>${l}</td>${list.map((r, i) => `<td>${n(r[k])}${i ? d(r[k], base[k], low) : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
    <h4>Frametime por percentil (ms) — a linha mais baixa é a melhor</h4><div id="cp-cmp-chart"></div><p class="s">Percentual positivo = melhor que a base. Compare a mesma cena, e só confie em diferenças maiores que a variação entre rodadas.</p></div>`;
}

function historyHtml() {
  if (!G.hist.length) return '<div class="empty" style="margin-top:14px">Nenhuma captura ainda.</div>';
  return `<div class="panel" style="margin-top:14px"><div class="panel-h"><h3>Histórico (${G.hist.length})</h3><div class="btnrow"><button class="btn small" id="cp-compare" ${G.picked.size >= 2 && G.picked.size <= 4 ? '' : 'disabled'}>Comparar selecionadas (${G.picked.size})</button><button class="btn ghost small" id="cp-del" ${G.picked.size ? '' : 'disabled'}>Apagar selecionadas</button></div></div>
    <div class="cp-scroll"><table class="tbl"><thead><tr><th></th><th>Captura</th><th>Quando</th><th>Duração</th><th>FPS</th><th>1% low</th><th>P99 (ms)</th><th>Leitura</th></tr></thead><tbody>${[...G.hist].reverse().map(h => `<tr class="pm-row${h.id === G.id ? ' sel-row' : ''}" data-id="${h.id}"><td><input type="checkbox" data-pick="${h.id}" ${G.picked.has(h.id) ? 'checked' : ''} aria-label="Selecionar para comparar"></td><td><b>${esc(h.name || h.label || h.process)}</b>${h.note ? `<br><small>${esc(h.note)}</small>` : ''}</td><td>${fmtDate(h.at)}</td><td>${n(h.seconds, ' s')}</td><td>${n(h.fpsAvg)}</td><td>${n(h.fps1Low)}</td><td>${n(h.ftP99)}</td><td><span class="badge ${BOUND[h.bound]?.[0] || ''}">${BOUND[h.bound]?.[1] || '—'}</span></td></tr>`).join('')}</tbody></table></div>
    <p class="s">Clique numa linha para ver os detalhes. Marque de 2 a 4 para comparar (a primeira marcada é a base).</p></div>`;
}

function paint() {
  if (!root?.isConnected || !G.rec) return;
  const body = $('#pm-body', root);
  if (G.st && !G.st.installed) { body.innerHTML = `<div class="panel pm-install"><h2>Falta o PresentMon</h2><p>O Analisador usa o <b>PresentMon</b> (Intel, código aberto). Instale com <code>npm run get-presentmon -- --yes</code> e clique em “Atualizar”.</p></div>`; return; }
  body.innerHTML = `${capturePanel()}${compareHtml()}${G.cur ? detail(G.cur) : ''}${historyHtml()}`;
  bindCapture(); drawDetail();
  if (G.cmp) Charts.line($('#cp-cmp-chart', root), G.cmp.filter(r => r.curve).map((r, i) => ({ name: r.name || r.process, points: r.curve, color: Charts.color(G.cmp.indexOf(r)) })), { height: 220, unit: ' ms', xUnit: '%', yZero: false });
  const on = (id, f) => { const b = $(id, body); if (b) b.onclick = f; };
  on('#cp-cmp-close', () => { G.cmp = null; repaint(); });
  on('#cp-compare', async () => { G.cmp = (await Promise.all([...G.picked].map(id => window.api.cap.get(id)))).filter(Boolean); repaint(); });
  on('#cp-del', async () => { if (!(await confirmModal('Apagar capturas?', `<p>Apaga ${G.picked.size} captura(s) e os arquivos CSV delas.</p>`, 'Apagar'))) return; G.hist = await window.api.cap.remove([...G.picked]); if (G.picked.has(G.id)) { G.cur = null; G.id = null; } G.picked.clear(); G.cmp = null; repaint(); });
  body.querySelectorAll('[data-pick]').forEach(c => (c.onclick = e => { e.stopPropagation(); const id = +c.dataset.pick; c.checked ? G.picked.add(id) : G.picked.delete(id); repaint(); }));
  body.querySelectorAll('tr[data-id]').forEach(tr => (tr.onclick = () => open(+tr.dataset.id)));
  body.querySelectorAll('[data-tab]').forEach(b => (b.onclick = () => { G.tab = b.dataset.tab; repaint(); }));
  body.querySelectorAll('[data-exp]').forEach(b => (b.onclick = () => exportAs(b.dataset.exp)));
  for (const id of ['#cp-name', '#cp-onote']) { const i = $(id, body); if (i) i.onchange = async () => { await window.api.cap.rename({ id: G.id, name: $('#cp-name', body).value, note: $('#cp-onote', body).value }); await refresh(); toast('Salvo.'); }; }
}
const repaint = () => keepScroll(paint);

function bindLive() {
  const on = (id, f) => { const b = $(id, root); if (b) b.onclick = f; };
  on('#cp-go', () => window.api.rec.start({ process: G.proc || null, note: G.note })); on('#cp-stop', () => window.api.rec.stop()); on('#cp-cancel', () => window.api.rec.cancel());
}
function bindCapture() {
  bindLive();
  const set = async patch => { G.rec = await window.api.rec.set(patch); repaint(); };
  const change = (id, f) => { const e = $(id, root); if (e) e.onchange = () => f(e.value); };
  root.querySelectorAll('.cp-opts').forEach(d => (d.ontoggle = () => (d.hasAttribute('data-more') ? (G.more = d.open) : (G.opts = d.open))));
  change('#cp-proc', v => (G.proc = v)); change('#cp-delay', v => set({ delay: +v })); change('#cp-rounds', v => set({ rounds: +v })); change('#cp-key', v => set({ hotkey: v })); change('#cp-secs', v => { G.custom = false; set({ duration: +v }); });
  change('#cp-dur', v => { if (v === 'custom') { G.custom = true; repaint(); } else { G.custom = false; set({ duration: +v }); } });
  const note = $('#cp-note', root); if (note) note.oninput = () => (G.note = note.value);
  root.querySelectorAll('[data-flag]').forEach(r => (r.onclick = () => set({ [r.dataset.flag]: !G.rec.settings[r.dataset.flag] })));
}

async function exportAs(type) {
  let data;
  if (type === 'png') { if (G.tab !== 'frames') { G.tab = 'frames'; repaint(); } data = await Charts.png($('#cp-ft', root), `${G.cur.name} — frametime (ms) · ${G.cur.fpsAvg} FPS médios · 1% low ${G.cur.fps1Low}`); if (!data) return toast('Não consegui gerar a imagem.'); }
  const r = await window.api.cap.export({ id: G.id, type, data });
  if (!r.canceled) toast(r.error || 'Arquivo salvo.');
}

async function open(id) { const c = await window.api.cap.get(id); if (!c) return; G.cur = c; G.id = id; G.zoom = null; repaint(); }
async function refresh() { G.hist = await window.api.cap.list(); if (G.id) G.cur = await window.api.cap.get(G.id); repaint(); }

// o estado chega a cada segundo durante a captura: atualiza so a faixa de status; ao terminar, abre a captura nova
window.api.rec.onState(async s => {
  const was = G.rec?.busy, last = G.rec?.state?.lastId; G.rec = s;
  if (!root?.isConnected) return;
  const live = $('#cp-live', root); if (live) { live.innerHTML = statusHtml(); bindLive(); }
  if (!s.busy && s.state.lastId && (was || s.state.lastId !== last)) { G.hist = await window.api.cap.list(); G.tab = 'frames'; await open(s.state.lastId); }
});

async function load() {
  [G.st, G.rec, G.procs, G.hist] = await Promise.all([window.api.pm.status(), window.api.rec.get(), window.api.pm.procs(), window.api.cap.list()]);
  if (G.proc && !G.procs.some(p => p.name === G.proc)) G.procs.unshift({ name: G.proc });
  const want = G.hist.some(h => h.id === G.id) ? G.id : G.hist.at(-1)?.id;
  if (want) { G.id = want; G.cur = await window.api.cap.get(want); } else { G.id = null; G.cur = null; }
  paint();
}

Pages.game = {
  title: 'Analisador de jogo', icon: 'fps', state: G,
  render(r, params = {}) {
    root = r; if (params.proc) G.proc = params.proc;
    r.innerHTML = '<div class="nw"><div class="page-head"><h1>Analisador de jogo</h1><span class="sub-note">Capture com um atalho durante a partida e veja onde o desempenho cai</span><button class="btn small" id="pm-refresh">Atualizar</button></div><div id="pm-body"></div></div>';
    $('#pm-refresh', r).onclick = load; paint(); load();
  },
  destroy() { root = null; },
};
})();
