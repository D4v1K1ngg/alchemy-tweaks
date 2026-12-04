(() => {
const CATS = ['Desempenho', 'Rede', 'Privacidade', 'Aparência', 'Serviços', 'Limpeza'];
const RISK = { 'ALTO RISCO': ['r-alto', 'Alto risco'], 'EXPERIMENTAL': ['r-exp', 'Experimental'], 'MODERADO': ['r-mod', 'Moderado'], 'BAIXO RISCO': ['r-baixo', 'Baixo risco'] };
const EVID = { none: ['ev-none', 'Sem efeito comprovado'], small: ['ev-small', 'Ganho pequeno'], harmful: ['ev-harm', 'Não recomendado'] };
const RISK_ORDER = ['ALTO RISCO', 'EXPERIMENTAL', 'MODERADO', 'BAIXO RISCO'];

// selecao e filtros sobrevivem a troca de pagina
const T = { cat: 'all', filter: 'all', q: '', sel: new Set(), busy: false, status: {}, all: false, view: null, rec: [], measure: false };
// a tela abre nos recomendados para este PC (do diagnóstico); os demais ficam em "Todos"
const onlyRec = () => T.view === 'rec' && !T.q.trim() && T.filter === 'all';
// ocultos por padrao: repetidos e sem efeito (a busca, os filtros e o que ja esta aplicado continuam aparecendo)
const hidden = t => (t.dup || t.evidence === 'none') && !S.applied[t.id];
// os perigosos (nao recomendados) so existem com "avancados" ligado, ou quando ja aplicados (para reverter), ou abertos pelo numero
const dangerous = t => t.evidence === 'harmful';
const allowed = t => !dangerous(t) || S.advanced || !!S.applied[t.id] || T.peek === t.id;
const listed = () => S.tweaks.filter(t => allowed(t) && (T.all || !hidden(t)));
const UNDO = { previous: 'Reverter devolve o valor que existia antes (o que foi aplicado antes da versão 5.15 volta ao padrão).', default: 'Reverter não recupera tudo: parte volta ao padrão.', none: 'Não tem como desfazer.' };
const byId = id => S.tweaks.find(t => t.id === id);
let root;

function visible() {
  const q = T.q.trim().toLowerCase();
  if (onlyRec()) return T.rec.map(byId).filter(t => t && allowed(t));
  return (q || T.filter !== 'all' ? S.tweaks.filter(allowed) : listed()).filter(t => {
    if (T.cat !== 'all' && t.cat !== T.cat) return false;
    if (T.filter === 'applied' && !S.applied[t.id]) return false;
    if (T.filter === 'selected' && !T.sel.has(t.id)) return false;
    if (RISK[T.filter] && t.risk !== T.filter) return false;
    return matches(t, q);
  });
}
const matches = (t, q) => !q || `${t.id} ${t.nome} ${t.desc} ${t.risk} ${t.riskMsg} ${t.benefit}`.toLowerCase().includes(q);

function cardFor(t) {
  const [rc, rl] = RISK[t.risk] || ['r-mod', t.risk];
  const c = el('div', 'card' + (T.sel.has(t.id) ? ' sel' : '') + (T.status[t.id] ? ' ' + T.status[t.id] : ''));
  c.dataset.id = t.id;
  c.innerHTML = `<div class="info">
      <div class="row"><span class="name">${esc(t.nome)}</span>${t.risk === 'BAIXO RISCO' ? '' : `<span class="badge ${rc}">${rl}</span>`}${EVID[t.evidence] ? `<span class="badge ${EVID[t.evidence][0]}" title="${esc(t.evidenceNote)}">${EVID[t.evidence][1]}</span>` : ''}${S.applied[t.id] ? '<span class="badge applied">Aplicado</span>' : ''}${t.dup ? `<span class="badge ev-none">Repetido do #${t.dup}</span>` : ''}</div>
      <p class="desc">${esc(t.desc)}</p>
      <div class="more"><div><b>Risco (${rl.toLowerCase()}):</b> ${esc(t.riskMsg)}</div><div style="margin-top:4px"><b>Benefício:</b> ${esc(t.benefit)}</div>${t.evidenceNote ? `<div style="margin-top:4px"><b>Evidência:</b> ${esc(t.evidenceNote)}</div>` : ''}<div style="margin-top:4px"><b>Desfazer:</b> ${UNDO[t.undo] || ''}</div><div class="s" style="margin-top:4px">Tweak #${t.id}</div><div class="btnrow" style="margin-top:6px">${aiButton(`Para que serve o ajuste #${t.id} e vale a pena no meu PC?`, 'Perguntar à IA')}<button class="btn small ghost" data-docs="${t.id}">Ver comandos</button></div></div>
    </div><button class="expand" title="Detalhes">⌄</button><span class="switch" role="switch"></span>`;
  c.querySelector('.expand').onclick = e => { e.stopPropagation(); c.classList.toggle('open'); };
  c.querySelector('[data-docs]').onclick = e => { e.stopPropagation(); go('docs', { focus: t.id }); };
  c.onclick = () => { if (T.busy) return; toggle(t.id); c.classList.toggle('sel', T.sel.has(t.id)); updateBar(); };
  c.querySelector('.switch').setAttribute('aria-checked', T.sel.has(t.id));
  return c;
}

function toggle(id, on) { (on ?? !T.sel.has(id)) ? T.sel.add(id) : T.sel.delete(id); }

function renderList() {
  const list = $('#tw-list', root); list.replaceChildren();
  const items = visible();
  if (!items.length) list.append(el('div', 'empty', 'Nenhum tweak encontrado.'));
  items.forEach(t => list.append(cardFor(t)));
  const q = T.q.trim().toLowerCase(), kept = q ? S.tweaks.filter(t => !allowed(t) && matches(t, q)).length : 0;
  if (kept) list.append(el('div', 'empty', `${kept} ajuste(s) não recomendado(s) ficaram de fora desta busca. Para vê-los, use “Mostrar avançados”.`));
  $('#tw-title', root).textContent = onlyRec() ? 'Tweaks' : (T.cat === 'all' ? 'Tweaks' : T.cat) + ` · ${items.length}`;
  $('#tw-cat-bar', root).hidden = T.view === 'rec';
}

async function toggleAdvanced() {
  if (!S.advanced && !(await confirmModal('Mostrar ajustes não recomendados?', '<p>São ajustes que <b>reduzem segurança, diagnóstico ou compatibilidade</b> sem ganho que compense. Não entram em perfis nem no Check-up.</p><p class="s">Aparecem até você fechar o app ou ocultar de novo.</p>', 'Mostrar'))) return;
  S.advanced = !S.advanced;
  if (!S.advanced) { T.peek = null; S.tweaks.filter(t => dangerous(t) && !S.applied[t.id]).forEach(t => T.sel.delete(t.id)); }
  if (root?.isConnected) { renderSide(); renderList(); updateBar(); }
}

function renderSide() {
  const base = listed(), counts = {}; base.forEach(t => (counts[t.cat] = (counts[t.cat] || 0) + 1));
  const nav = (label, n, active, fn) => {
    const b = el('button', 'pill' + (active ? ' active' : ''), `<span>${esc(label)}</span>${n != null ? `<span class="n">${n}</span>` : ''}`);
    b.onclick = fn; return b;
  };
  const cats = $('#tw-cats', root); cats.replaceChildren(nav('Todos', base.length, T.cat === 'all', () => { T.cat = 'all'; renderSide(); renderList(); }));
  CATS.forEach(k => cats.append(nav(k, counts[k] || 0, T.cat === k, () => { T.cat = k; renderSide(); renderList(); })));
  const more = nav(T.all ? 'Ocultar extras' : `Mostrar mais ${S.tweaks.filter(hidden).length}`, null, false, () => { T.all = !T.all; renderSide(); renderList(); });
  more.classList.add('more-pill'); more.title = 'Repetidos e sem efeito comprovado'; cats.append(more);
  const adv = nav(S.advanced ? 'Ocultar avançados' : `Mostrar avançados (${S.tweaks.filter(dangerous).length})`, null, false, toggleAdvanced);
  adv.classList.add('more-pill'); adv.title = 'Ajustes não recomendados: reduzem segurança, diagnóstico ou compatibilidade'; cats.append(adv);

  // filtro: um unico seletor (era uma fileira de 10 botoes que quebrava em duas linhas)
  const f = $('#tw-filter', root), opt = (v, l) => `<option value="${v}"${T.filter === v ? ' selected' : ''}>${esc(l)}</option>`;
  f.innerHTML = `<optgroup label="Estado">${opt('all', 'Sem filtro')}${opt('applied', 'Aplicados')}${opt('selected', 'Selecionados')}</optgroup>
    <optgroup label="Risco">${RISK_ORDER.map(r => opt(r, RISK[r][1])).join('')}</optgroup>`;
  f.onchange = () => { T.filter = f.value; renderList(); };

  const v = $('#tw-view', root); v.replaceChildren();
  const view = (key, label) => { const b = el('button', 'pill' + (T.view === key ? ' active' : ''), label); b.onclick = () => { T.view = key; T.filter = 'all'; renderSide(); renderList(); }; v.append(b); };
  if (T.rec.length) view('rec', `Recomendados para este PC <span class="n">${T.rec.length}</span>`);
  view('all', 'Todos os ajustes');
  const p = $('#tw-profile', root);
  p.innerHTML = `<option value="">Marcar um perfil pronto…</option>${Object.entries(S.profiles).map(([name, ids]) => `<option value="${esc(name)}">${esc(name)} · ${ids.length} ajustes</option>`).join('')}`;
  p.onchange = () => p.value && applyProfile(p.value);
  markProfiles();
}

// mostra o perfil cuja lista é exatamente a seleção atual
function markProfiles() {
  const p = root && $('#tw-profile', root); if (!p) return;
  p.value = Object.keys(S.profiles).find(name => { const ids = S.profiles[name]; return ids.length === T.sel.size && ids.every(id => T.sel.has(id)); }) || '';
}

function applyProfile(name, silent) {
  if (T.busy) return;
  T.sel = new Set(S.profiles[name]); T.view = 'all'; T.cat = 'all'; T.filter = 'selected';
  if (root?.isConnected) { renderSide(); renderList(); updateBar(); }
  if (!silent) toast(`Perfil ${name}: ${T.sel.size} tweaks selecionados — revise e clique em Aplicar`);
}

function updateBar() {
  if (!root?.isConnected) return;
  const n = T.sel.size, counts = {};
  T.sel.forEach(id => { const r = byId(id)?.risk; counts[r] = (counts[r] || 0) + 1; });
  $('#selCount', root).textContent = n; markProfiles(); $('#btnNone', root).hidden = !n;
  $('#selRisk', root).innerHTML = RISK_ORDER.filter(r => counts[r]).map(r => `<span class="badge ${RISK[r][0]}">${counts[r]} ${RISK[r][1].toLowerCase()}</span>`).join(' ');
  const off = !n || T.busy || !S.admin;
  $('#btnApply', root).disabled = off; $('#btnRevert', root).disabled = off;
}

async function run(action) {
  const ids = [...T.sel].sort((a, b) => a - b);
  const risky = ids.map(byId).filter(t => t.risk === 'ALTO RISCO' || t.risk === 'EXPERIMENTAL');
  if (action === 'apply') {
    const bad = ids.map(byId).filter(dangerous), stuck = ids.map(byId).filter(t => t.undo !== 'previous');
    if (bad.length && !(await confirmModal('Isto não é recomendado', `<p>Você marcou <b>${bad.length}</b> ajuste(s) que pioram o PC em troca de pouco ou nada:</p><ul>${bad.map(t => `<li><b>#${t.id} ${esc(t.nome)}</b> — ${esc(t.riskMsg)}</li>`).join('')}</ul>`, 'Continuar mesmo assim'))) return;
    if (T.measure) return go('lab', { pick: ids, auto: true, start: true });   // o Antes e depois confirma, mede, aplica e mede de novo
    const body = `<p>Você vai aplicar <b>${ids.length}</b> tweak(s) no sistema.</p>` + (risky.length
      ? `<p style="color:var(--r-exp)">Inclui ${risky.length} item(ns) de risco alto/experimental:</p><ul>${risky.map(t => `<li><b>${esc(t.nome)}</b> — ${esc(t.riskMsg)}</li>`).join('')}</ul>` : '')
      + (stuck.length ? `<p>Sem volta completa:</p><ul>${stuck.map(t => `<li><b>#${t.id} ${esc(t.nome)}</b> — ${t.undo === 'none' ? 'não tem como desfazer' : 'parte volta só ao padrão'}</li>`).join('')}</ul><p>Nos demais, o app guarda o valor atual para o botão <b>Reverter</b>.</p>` : `<p>O app guarda os valores atuais antes de mudar: o botão <b>Reverter</b> devolve o que você tinha.</p>`);
    if (!(await confirmModal('Aplicar tweaks?', body, 'Aplicar'))) return;
  } else if (!(await confirmModal('Reverter tweaks?', `<p>Reverter <b>${ids.length}</b> tweak(s) selecionado(s).</p><p class="s">O app devolve o valor guardado antes de aplicar. O que foi aplicado antes da versão 5.15 volta ao padrão.</p>`, 'Reverter'))) return;

  const verb = action === 'apply' ? 'Aplicando' : 'Revertendo';
  RUN = { verb, total: ids.length, done: 0, fails: [] };
  Progress.open({ title: `${verb} ${ids.length} tweak${ids.length > 1 ? 's' : ''}`, total: ids.length, unit: 'Tweaks' });
  T.busy = true; T.status = {}; document.body.classList.add('busy'); updateBar(); renderList();
  const res = await window.api.run({ ids, action, restorePoint: action === 'apply' && $('#chkRestore', root)?.checked });
  T.busy = false; document.body.classList.remove('busy');
  if (res.error) { Progress.finish({ ok: false, title: 'Não foi possível executar', text: res.error }); }
  else {
    S.applied = res.applied;
    Progress.finish({ ok: res.fail === 0, title: `${action === 'apply' ? 'Aplicação' : 'Reversão'} concluída`, text: `${res.ok} concluído(s)${res.fail ? `, ${res.fail} com falha` : ''}${action === 'apply' && res.ok ? '. Quer saber se valeu a pena? Da próxima vez, marque “Medir antes e depois”.' : ''}`, rows: RUN.fails });
  }
  RUN = null;
  if (root?.isConnected) { renderList(); updateBar(); }
}

// execucao em andamento (alimenta a tela de progresso)
let RUN = null;
window.api.onProgress(p => {
  if (p.phase === 'stage') { if (RUN) Progress.set(/restauração/i.test(p.label) ? { label: p.label, pct: null } : { label: p.label, pct: 0, restartClock: true }); return; }
  if (p.phase === 'begin') { if (RUN) Progress.set({ label: `${RUN.verb}: ${p.name}`, sub: `Tweak ${RUN.done + 1} de ${RUN.total} · #${p.id}` }); return; }
  S.applied = p.applied; T.status[p.id] = p.ok ? 'done' : 'fail';
  if (RUN) { RUN.done++; if (!p.ok) RUN.fails.push({ text: `#${p.id} ${p.name}`, detail: p.error }); Progress.log(`#${p.id} ${p.name}`, p.ok, p.ok ? '' : p.error); Progress.set({ done: RUN.done }); }
  const card = root?.isConnected && root.querySelector(`.card[data-id="${p.id}"]`);
  if (card) card.replaceWith(cardFor(byId(p.id)));
});

Pages.tweaks = {
  title: 'Tweaks', icon: 'tweaks',
  render(r, params = {}) {
    root = r;
    r.innerHTML = `<div class="tw">
      <div class="page-head"><h1 id="tw-title"></h1><span class="sub-note">Ligue, revise o risco e confirme</span>
        <div class="search"><input id="tw-search" type="search" placeholder="Buscar tweak…  (Ctrl+K)" autocomplete="off"></div>
        <select id="tw-filter" class="select" title="Filtrar por estado, risco ou evidência"></select></div>
      <div class="tw-bar tw-views"><div id="tw-view" class="pills"></div><select id="tw-profile" class="select" aria-label="Perfil pronto"></select></div>
      <div class="tw-bar" id="tw-cat-bar"><span class="tw-lbl">Categoria</span><div id="tw-cats" class="pills"></div></div>
      <div id="tw-list" class="list"></div>
      <div class="actionbar">
        <div class="summary"><b id="selCount">0</b> selecionados <span id="selRisk"></span> <button id="btnNone" class="link" hidden>limpar</button></div>
        <label class="check" title="Mede o PC antes e depois e diz se melhorou, ficou igual ou piorou"><input type="checkbox" id="chkMeasure"><span>Medir antes e depois</span></label>
        <label class="check"><input type="checkbox" id="chkRestore" checked><span>Criar ponto de restauração</span></label>
        <button id="btnRevert" class="btn" disabled>Reverter</button><button id="btnApply" class="btn primary" disabled>Aplicar</button>
      </div></div>`;
    if (params.profile) applyProfile(params.profile, true);
    if (params.select) { T.sel = new Set(params.select.filter(id => byId(id) && allowed(byId(id)))); T.cat = 'all'; T.filter = 'selected'; toast(`${T.sel.size} tweaks de rede selecionados — revise e clique em Aplicar`); }
    T.peek = params.focus || null;
    if (params.profile || params.select || params.focus) T.view = 'all';
    if (params.focus) { T.cat = 'all'; T.filter = 'all'; T.q = ''; }
    if (params.focus && byId(params.focus) && hidden(byId(params.focus))) T.all = true;
    if (T.view == null) T.view = 'all';
    window.api.diag.last().then(l => {
      const rec = (l?.result?.recommendation?.ids || []).filter(id => byId(id));
      if (!root?.isConnected) return;
      const first = !T.chosen; T.chosen = true; T.rec = rec;
      if (first && rec.length && !params.profile && !params.select && !params.focus) T.view = 'rec';
      renderSide(); renderList();
    });
    renderSide(); renderList(); updateBar();
    if (params.focus) { const c = r.querySelector(`.card[data-id="${params.focus}"]`); if (c) { c.scrollIntoView({ block: 'center' }); c.classList.add('flash', 'open'); } }
    const s = $('#tw-search', r); s.value = T.q; s.oninput = e => { T.q = e.target.value; renderList(); };
    $('#btnNone', r).onclick = () => { T.sel.clear(); renderList(); updateBar(); };
    $('#btnApply', r).onclick = () => run('apply');
    const m = $('#chkMeasure', r); m.checked = T.measure; m.onchange = () => (T.measure = m.checked);
    $('#btnRevert', r).onclick = () => run('remove');
    if (params.profile) toast(`Perfil ${params.profile}: ${T.sel.size} tweaks selecionados — revise e clique em Aplicar`);
  },
  focusSearch() { $('#tw-search', root)?.focus(); },
};
})();
