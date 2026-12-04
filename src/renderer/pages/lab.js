(() => {
// Laboratório A/B: mede ANTES, aplica o(s) tweak(s), mede DEPOIS e mostra se a diferença passa do ruído.
const L = { st: { current: null, history: [] }, pick: new Set(), q: '', mode: 'bench', proc: '', secs: 30, runs: 3, procs: [], busy: false, res: null, auto: true };
let root;
const EV = { real: ['r-baixo', 'real'], small: ['r-mod', 'pequeno'], none: ['ev-none', 'sem efeito'], harmful: ['r-exp', 'prejudicial'] };
const V = { melhor: ['r-baixo', 'melhorou'], pior: ['r-alto', 'piorou'], igual: ['ev-none', 'igual'], poucos: ['ev-none', 'poucos dados'], misto: ['r-mod', 'misto'] };
const byId = id => S.tweaks.find(t => t.id === id);
const names = ids => ids.map(id => byId(id)?.nome || id);
const fmt = (v, u) => (v == null ? '—' : `${v}${u ? ' ' + u : ''}`);

function resultHtml(res, mode) {
  return `<table class="tbl"><thead><tr><th>Métrica</th><th>Antes</th><th>Depois</th><th>Variação</th><th>Ruído</th><th></th></tr></thead><tbody>${res.rows.map(r => r.verdict === 'poucos' ? `<tr><td>${esc(r.label)}</td><td colspan="5">poucos dados</td></tr>` :
    `<tr><td>${esc(r.label)}</td><td>${fmt(r.before.mean, r.unit)} <small>±${r.before.sd}</small></td><td>${fmt(r.after.mean, r.unit)} <small>±${r.after.sd}</small></td><td>${r.deltaPct > 0 ? '+' : ''}${r.deltaPct}%</td><td>±${r.noisePct}%</td><td><span class="badge ${V[r.verdict][0]}">${V[r.verdict][1]}</span></td></tr>`).join('')}</tbody></table>
    <div class="pm-verdict"><span class="badge ${V[res.overall][0]}">${V[res.overall][1]}</span><b>${esc(res.text)}</b><p class="s">Variação positiva = melhor (em FPS, mais é melhor; em ms, menos é melhor). "Ruído" é a oscilação da própria medição: só vale como ganho o que passa dele e de 2%.</p></div>`;
}

function paint() {
  if (!root?.isConnected) return;
  const cur = L.st.current, box = $('#lb-body', root);
  if (cur) {
    const phase = { before: 'Medir ANTES', applied: 'Medir DEPOIS', measured: '' }[cur.phase];
    box.innerHTML = `<div class="panel"><div class="panel-h"><h3>Experimento em andamento</h3><span>${cur.mode === 'game' ? 'Jogo (PresentMon)' : 'Benchmark do app'} · ${cur.runs} rodada(s)</span></div>
      <p><b>${esc(names(cur.tweaks).join(' + '))}</b></p>
      <ol class="lb-steps"><li class="${cur.before.length ? 'done' : 'now'}">1. Medir ANTES ${cur.before.length ? `(${cur.before.length} rodadas feitas)` : ''}</li><li class="${cur.phase === 'applied' || cur.phase === 'measured' ? 'done' : cur.before.length ? 'now' : ''}">2. Aplicar ${cur.phase !== 'before' ? '(aplicado)' : ''}</li><li class="${cur.phase === 'measured' ? 'done' : cur.phase === 'applied' ? 'now' : ''}">3. Medir DEPOIS ${cur.after.length ? `(${cur.after.length} rodadas)` : ''}</li></ol>
      ${cur.reboot && cur.phase === 'applied' ? '<div class="notice">Este ajuste só vale depois de reiniciar o PC. Reinicie e volte aqui: o experimento fica salvo.</div>' : ''}
      ${cur.mode === 'game' ? `<p class="s">Mantenha o jogo <b>${esc(cur.proc)}</b> aberto, na mesma cena, a cada medição.</p>` : '<p class="s">Feche navegadores e outros programas pesados e não use o PC durante as rodadas (cada uma leva ~12 s).</p>'}
      ${L.res && cur.phase === 'measured' ? resultHtml(L.res, cur.mode) : ''}
      <div class="btnrow" style="margin-top:12px">${cur.phase === 'before' ? `<button class="btn primary" id="lb-before" ${L.busy ? 'disabled' : ''}>${cur.before.length ? 'Medir ANTES de novo' : 'Medir ANTES'}</button>${cur.before.length ? '<button class="btn" id="lb-apply">Aplicar o(s) tweak(s)</button>' : ''}` : ''}
        ${cur.phase === 'applied' ? `<button class="btn primary" id="lb-after" ${L.busy ? 'disabled' : ''}>Medir DEPOIS</button>` : ''}
        ${cur.phase === 'measured' ? '<button class="btn primary" id="lb-keep">Manter aplicado</button><button class="btn" id="lb-revert">Reverter</button>' : ''}
        <button class="btn ghost" id="lb-abort" ${L.busy ? 'disabled' : ''}>Cancelar experimento</button></div></div>`;
  } else {
    const q = L.q.toLowerCase(), list = S.tweaks.filter(t => (t.evidence !== 'harmful' || S.advanced || L.pick.has(t.id)) && (q ? `${t.id} ${t.nome} ${t.cat}`.toLowerCase().includes(q) : !t.dup)).slice(0, 60);
    box.innerHTML = `<div class="panel"><div class="panel-h"><h3>Novo experimento</h3><span>${L.pick.size} tweak(s) escolhido(s)</span></div>
      <p class="s">Escolha o que quer testar. Com vários, o resultado vale para o <b>conjunto</b>. Cada ajuste continua reversível.</p>
      <div class="pm-form" style="grid-template-columns:minmax(0,2fr) 160px 90px auto">
        <label>Modo de medição<select id="lb-mode" class="select"><option value="bench" ${L.mode === 'bench' ? 'selected' : ''}>Benchmark do app (CPU, memória, disco, timer)</option><option value="game" ${L.mode === 'game' ? 'selected' : ''}>Jogo real (PresentMon: FPS e frametime)</option></select></label>
        <label>${L.mode === 'game' ? 'Duração por rodada' : 'Rodadas'}<select id="lb-secs" class="select">${(L.mode === 'game' ? [15, 30, 60] : [3, 4, 5]).map(v => `<option value="${v}" ${(L.mode === 'game' ? L.secs : L.runs) === v ? 'selected' : ''}>${v}${L.mode === 'game' ? ' s' : ''}</option>`).join('')}</select></label>
        <label>${L.mode === 'game' ? 'Rodadas' : ''}${L.mode === 'game' ? `<select id="lb-runs" class="select">${[2, 3, 4].map(v => `<option value="${v}" ${L.runs === v ? 'selected' : ''}>${v}</option>`).join('')}</select>` : ''}</label><span></span></div>
      ${L.mode === 'game' ? `<label class="lb-proc">Jogo aberto<select id="lb-proc" class="select">${L.procs.length ? L.procs.map(p => `<option value="${esc(p.name)}" ${p.name === L.proc ? 'selected' : ''}>${esc(p.name)}${p.title ? ' — ' + esc(p.title.slice(0, 40)) : ''}</option>`).join('') : '<option value="">Nenhum programa com janela</option>'}</select></label>` : ''}
      <input id="lb-q" class="inp" style="width:100%;margin:10px 0" placeholder="Buscar tweak…" value="${esc(L.q)}">
      <div class="st-list">${list.map(t => `<div class="st-row" data-t="${t.id}"><span class="switch${L.pick.has(t.id) ? ' on' : ''}" role="switch"></span><span><b>#${t.id} ${esc(t.nome)}</b> <span class="badge ${EV[t.evidence]?.[0] || ''}">${EV[t.evidence]?.[1] || ''}</span></span></div>`).join('')}</div>
      <label class="check" style="margin-top:10px"><input type="checkbox" id="lb-auto" ${L.auto ? 'checked' : ''}><span>Fazer tudo em sequência: medir antes, aplicar e medir depois</span></label>
      <div class="btnrow" style="margin-top:12px"><button class="btn primary" id="lb-start" ${L.pick.size && S.admin && (L.mode === 'bench' || L.proc) ? '' : 'disabled'}>Começar experimento</button>${S.admin ? '' : '<span class="s">Precisa de administrador.</span>'}</div></div>
      ${L.st.history.length ? `<div class="panel" style="margin-top:14px;padding:6px 12px"><table class="tbl"><thead><tr><th>Quando</th><th>Tweaks</th><th>Modo</th><th>Resultado</th></tr></thead><tbody>${[...L.st.history].reverse().map(h => `<tr><td>${new Date(h.at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td><td>${esc(h.names.join(' + '))}</td><td>${h.mode === 'game' ? 'Jogo' : 'Benchmark'}</td><td><span class="badge ${V[h.overall][0]}">${V[h.overall][1]}</span> <small>${h.kept ? 'mantido' : 'revertido'}</small></td></tr>`).join('')}</tbody></table></div>` : ''}`;
  }
  const on = (id, f) => { const b = $(id, root); if (b) b.onclick = f; };
  on('#lb-start', start); on('#lb-before', () => measure('before')); on('#lb-after', () => measure('after')); on('#lb-apply', apply); on('#lb-abort', abort); on('#lb-keep', () => end(true)); on('#lb-revert', () => end(false));
  $('#lb-auto', root)?.addEventListener('change', e => (L.auto = e.target.checked));
  $('#lb-mode', root)?.addEventListener('change', e => { L.mode = e.target.value; L.runs = L.mode === 'game' ? 2 : 3; if (L.mode === 'game') loadProcs(); paint(); });
  $('#lb-secs', root)?.addEventListener('change', e => { L.mode === 'game' ? (L.secs = +e.target.value) : (L.runs = +e.target.value); });
  $('#lb-runs', root)?.addEventListener('change', e => (L.runs = +e.target.value)); $('#lb-proc', root)?.addEventListener('change', e => (L.proc = e.target.value));
  $('#lb-q', root)?.addEventListener('input', e => { L.q = e.target.value; const p = e.target.selectionStart; paint(); const i = $('#lb-q', root); i.focus(); i.setSelectionRange(p, p); });
  root.querySelectorAll('[data-t]').forEach(r => (r.onclick = () => { L.pick.has(r.dataset.t) ? L.pick.delete(r.dataset.t) : L.pick.add(r.dataset.t); const y = $('#page')?.scrollTop; paint(); if (y != null) $('#page').scrollTop = y; }));
}

async function loadProcs() { L.procs = await window.api.pm.procs(); if (!L.procs.some(p => p.name === L.proc)) L.proc = L.procs[0]?.name || ''; paint(); }
const save = () => window.api.lab.saveCurrent(L.st.current);

async function start() {
  const ids = [...L.pick].sort((a, b) => a - b), needReboot = ids.some(id => /reiniciar/i.test(`${byId(id).desc} ${byId(id).riskMsg}`));
  L.st.current = { tweaks: ids, mode: L.mode, proc: L.proc, secs: L.secs, runs: L.runs, phase: 'before', before: [], after: [], reboot: needReboot, at: new Date().toISOString() };
  L.res = null; await save(); paint();
  if (L.auto) await chain();
}

// medir antes, aplicar e medir depois, sem o dono precisar clicar em cada passo
async function chain() {
  const c = L.st.current, secs = c.runs * (c.mode === 'game' ? c.secs : 12) * 2;
  const ok = await confirmModal('Medir e aplicar?', `<p>O app vai <b>medir antes</b>, aplicar <b>${esc(names(c.tweaks).join(' + '))}</b> e <b>medir depois</b>, em cerca de ${secs < 90 ? `${Math.ceil(secs / 10) * 10} segundos` : `${Math.round(secs / 60)} minutos`}.</p>
    <p class="s">${c.mode === 'game' ? `Mantenha o jogo <b>${esc(c.proc)}</b> aberto, na mesma cena, em todas as rodadas.` : 'Feche navegadores e outros programas pesados e não use o PC durante as medições.'} No fim você mantém ou reverte.</p>${c.reboot ? '<p class="s">Este ajuste só vale depois de reiniciar: o experimento para depois de aplicar e você mede DEPOIS ao voltar.</p>' : ''}`, 'Começar');
  if (!ok) return;
  if (!(await measure('before', true))) return;
  if (!(await apply(true))) return;
  if (!c.reboot) await measure('after');
}

// uma sequencia de rodadas com a tela de progresso (porcentagem pelo numero de rodadas, e pelo tempo no modo jogo)
async function measure(which, chained = false) {
  const c = L.st.current, out = []; L.busy = true; paint();
  Progress.open({ title: which === 'before' ? 'Medindo ANTES' : 'Medindo DEPOIS', total: c.runs, unit: 'Rodadas', onCancel: () => window.api.lab.cancel() });
  let cancelled = false, err = null;
  for (let i = 0; i < c.runs; i++) {
    Progress.set({ label: c.mode === 'game' ? `Rodada ${i + 1} de ${c.runs}: jogue normalmente na mesma cena…` : `Rodada ${i + 1} de ${c.runs}: não use o PC…`, sub: c.mode === 'game' ? `${c.secs} s por rodada` : '', done: i, pct: i / c.runs * 100, restartClock: i === 0 });
    L.roundBase = i;
    const r = await window.api.lab.measure({ mode: c.mode, process: c.proc, seconds: c.secs });
    if (r.cancelled) { cancelled = true; break; } if (r.error) { err = r.error; break; }
    out.push(r.sample); Progress.log(`Rodada ${i + 1}`, true, Object.entries(r.sample).slice(0, 3).map(([k, v]) => `${k} ${v}`).join(' · '));
  }
  L.busy = false;
  if (err) Progress.finish({ ok: false, title: 'Medição interrompida', text: err });
  else if (cancelled) Progress.finish({ ok: false, title: 'Medição cancelada', text: '' });
  else {
    if (which === 'before') { c.before = out; } else { c.after = out; c.phase = 'measured'; L.res = await window.api.lab.analyze({ mode: c.mode, before: c.before, after: c.after }); }
    Progress.set({ done: c.runs, pct: 100 }); await save();
    if (!chained) Progress.finish({ ok: true, title: which === 'before' ? 'Medição concluída' : 'Valeu a pena?', text: which === 'before' ? 'Agora aplique o(s) tweak(s).' : L.res.text });
  }
  paint();
  return !err && !cancelled;
}

window.api.lab.onEvent(ev => {
  if (!Progress.active() || !L.st.current) return;
  const c = L.st.current;
  if (ev.type === 'tick') Progress.set({ pct: Math.min(99, ((L.roundBase + ev.elapsed / ev.seconds) / c.runs) * 100) });
  else if (ev.type === 'bench') { const steps = { cpu: 0.25, mem: 0.5, disk: 0.75, latency: 1 }; if (steps[ev.step]) Progress.set({ pct: ((L.roundBase + steps[ev.step]) / c.runs) * 100 }); }
});

let applying = 0;
window.api.onProgress(p => { if (p.phase === 'done' && Progress.active() && L.busy) Progress.set({ done: ++applying, label: p.name }); });

async function apply(chained = false) {
  const c = L.st.current; applying = 0;
  if (!chained && !(await confirmModal('Aplicar para o teste?', `<p>Vai aplicar: <b>${esc(names(c.tweaks).join(' + '))}</b>.</p><p class="s">Dá para reverter ao final do experimento.</p>`, 'Aplicar'))) return false;
  L.busy = true; paint(); Progress.open({ title: 'Aplicando tweak(s)', total: c.tweaks.length, unit: 'Tweaks' });
  const r = await window.api.run({ ids: c.tweaks, action: 'apply', restorePoint: false }); L.busy = false;
  const failed = !!(r.error || r.fail);
  if (failed) { Progress.finish({ ok: false, title: 'Falha ao aplicar', text: r.error || `${r.fail} com falha` }); }
  else { S.applied = r.applied; c.phase = 'applied'; await save(); if (!chained || c.reboot) Progress.finish({ ok: true, title: 'Aplicado', text: c.reboot ? 'Reinicie o PC e volte para medir DEPOIS.' : 'Agora meça DEPOIS.' }); }
  paint();
  return !failed;
}

async function end(keep) {
  const c = L.st.current; let res = L.res; applying = 0;
  if (!keep) {
    L.busy = true; paint(); Progress.open({ title: 'Revertendo', total: c.tweaks.length, unit: 'Tweaks' });
    const r = await window.api.run({ ids: c.tweaks, action: 'revert', restorePoint: false }); L.busy = false;
    if (r.error || r.fail) { Progress.finish({ ok: false, title: 'Falha ao reverter', text: r.error || `${r.fail} com falha` }); paint(); return; }
    S.applied = r.applied; Progress.finish({ ok: true, title: 'Revertido', text: 'O PC voltou ao estado de antes.' });
  }
  L.st = await window.api.lab.finish({ at: new Date().toISOString(), tweaks: c.tweaks, names: names(c.tweaks), mode: c.mode, overall: res?.overall || 'poucos', kept: keep, rows: (res?.rows || []).map(r => ({ key: r.key, deltaPct: r.deltaPct, verdict: r.verdict })) });
  L.res = null; paint();
}

async function abort() {
  if (!(await confirmModal('Cancelar o experimento?', `<p>As medições salvas serão descartadas.${L.st.current.phase !== 'before' ? ' <b>O tweak já aplicado continua aplicado</b>; reverta pela aba Tweaks se quiser.' : ''}</p>`, 'Cancelar experimento'))) return;
  await window.api.lab.saveCurrent(null); L.st.current = null; L.res = null; paint();
}

Pages.lab = {
  title: 'Antes e depois', icon: 'lab', state: L,
  render(r, params = {}) {
    root = r; if (params.pick) { L.pick = new Set(params.pick.map(String)); L.q = ''; }
    if (params.auto !== undefined) L.auto = !!params.auto;
    if (params.mode === 'game') { L.mode = 'game'; L.runs = 2; if (params.proc) L.proc = params.proc; loadProcs().then(() => { if (params.proc && L.procs.some(p => p.name === params.proc)) L.proc = params.proc; paint(); }); }
    r.innerHTML = `<div class="nw"><div class="page-head"><h1>Antes e depois</h1><span class="sub-note">Descubra quais ajustes realmente mexem no seu PC</span></div><div id="lb-body"></div><div id="lb-more"></div></div>`;
    foldPage($('#lb-more', r), 'bench', 'Medir o PC sem mudar nada', 'benchmark rápido e histórico das medições');
    paint();
    window.api.lab.state().then(async s => { L.st = s; if (s.current?.phase === 'measured') L.res = await window.api.lab.analyze({ mode: s.current.mode, before: s.current.before, after: s.current.after }); if (!L.procs.length && L.mode === 'game') await loadProcs(); paint(); if (params.start && !s.current && S.admin && L.mode === 'bench' && root === r) start(); });
  },
  destroy() { root = null; Pages.bench.destroy?.(); },
};
})();
