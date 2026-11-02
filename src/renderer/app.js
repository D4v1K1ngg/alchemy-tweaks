const $ = s => document.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CAT_LABEL = { Otimizacao: 'Otimização', Privacidade: 'Privacidade', GPEdit: 'Políticas (GPEdit)', Servicos: 'Serviços', Alchemy: 'Alchemy', Rede: 'Rede', Limpeza: 'Limpeza', Outros: 'Outros' };
const RISK = { 'ALTO RISCO': ['r-alto', 'Alto risco'], 'EXPERIMENTAL': ['r-exp', 'Experimental'], 'MODERADO': ['r-mod', 'Moderado'], 'BAIXO RISCO': ['r-baixo', 'Baixo risco'] };
const RISK_ORDER = ['ALTO RISCO', 'EXPERIMENTAL', 'MODERADO', 'BAIXO RISCO'];

const state = { tweaks: [], profiles: {}, applied: {}, admin: true, cat: 'all', filter: 'all', q: '', sel: new Set(), busy: false, status: {} };
const byId = id => state.tweaks.find(t => t.id === id);

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 3200);
}

function confirmModal(title, bodyHtml, okLabel = 'Continuar') {
  return new Promise(res => {
    $('#mTitle').textContent = title; $('#mBody').innerHTML = bodyHtml; $('#mOk').textContent = okLabel;
    $('#modal').hidden = false;
    const done = v => { $('#modal').hidden = true; $('#mOk').onclick = $('#mCancel').onclick = null; res(v); };
    $('#mOk').onclick = () => done(true); $('#mCancel').onclick = () => done(false);
  });
}

function visible() {
  const q = state.q.trim().toLowerCase();
  return state.tweaks.filter(t => {
    if (state.cat !== 'all' && t.cat !== state.cat) return false;
    if (state.filter === 'applied' && !state.applied[t.id]) return false;
    if (state.filter === 'selected' && !state.sel.has(t.id)) return false;
    if (RISK[state.filter] && t.risk !== state.filter) return false;
    if (q && !`${t.id} ${t.nome} ${t.desc} ${t.risk} ${t.riskMsg} ${t.benefit}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

function cardFor(t) {
  const [rc, rl] = RISK[t.risk] || ['r-mod', t.risk];
  const c = el('div', 'card' + (state.sel.has(t.id) ? ' sel' : '') + (state.status[t.id] ? ' ' + state.status[t.id] : ''));
  c.dataset.id = t.id;
  c.innerHTML = `<div class="box"></div><div class="info">
      <div class="row"><span class="name">${esc(t.nome)}</span><span class="badge ${rc}">${rl}</span>${state.applied[t.id] ? '<span class="badge applied">Aplicado</span>' : ''}<span class="id">#${t.id}</span></div>
      <p class="desc">${esc(t.desc)}</p>
      <div class="more"><div><b>Risco:</b> ${esc(t.riskMsg)}</div><div style="margin-top:4px"><b>Benefício:</b> ${esc(t.benefit)}</div></div>
    </div><button class="expand" title="Detalhes">⌄</button>`;
  c.querySelector('.expand').onclick = e => { e.stopPropagation(); c.classList.toggle('open'); };
  c.onclick = () => { if (state.busy) return; toggle(t.id); c.classList.toggle('sel', state.sel.has(t.id)); updateBar(); };
  return c;
}

function renderList() {
  const list = $('#list'); list.replaceChildren();
  const items = visible();
  if (!items.length) list.append(el('div', 'empty', 'Nenhum tweak encontrado.'));
  items.forEach(t => list.append(cardFor(t)));
  $('#title').textContent = (state.cat === 'all' ? 'Todos os tweaks' : CAT_LABEL[state.cat] || state.cat) + ` · ${items.length}`;
}

function toggle(id, on) {
  const want = on ?? !state.sel.has(id);
  want ? state.sel.add(id) : state.sel.delete(id);
}

function renderSide() {
  const counts = {}; state.tweaks.forEach(t => (counts[t.cat] = (counts[t.cat] || 0) + 1));
  const cats = $('#cats'); cats.replaceChildren();
  const mk = (key, label, n) => {
    const b = el('button', 'nav' + (state.cat === key ? ' active' : ''), `<span>${esc(label)}</span><span class="n">${n}</span>`);
    b.onclick = () => { state.cat = key; renderSide(); renderList(); }; return b;
  };
  cats.append(mk('all', 'Todos', state.tweaks.length));
  Object.keys(counts).forEach(k => cats.append(mk(k, CAT_LABEL[k] || k, counts[k])));

  const f = $('#filters'); f.replaceChildren();
  const fb = (key, label) => { const b = el('button', 'nav' + (state.filter === key ? ' active' : ''), `<span>${label}</span>`); b.onclick = () => { state.filter = key; renderSide(); renderList(); }; return b; };
  f.append(fb('all', 'Sem filtro'), fb('applied', 'Aplicados'), fb('selected', 'Selecionados'));
  RISK_ORDER.forEach(r => f.append(fb(r, RISK[r][1])));

  const p = $('#profiles'); p.replaceChildren();
  Object.entries(state.profiles).forEach(([name, ids]) => {
    const b = el('button', 'profile' + (name === 'Competitivo' ? ' hot' : ''), `<div class="p-name">${esc(name)}</div><div class="p-n">${ids.length} tweaks</div>`);
    b.onclick = () => applyProfile(name, ids); p.append(b);
  });
}

async function applyProfile(name, ids) {
  if (state.busy) return;
  state.sel = new Set(ids);
  state.cat = 'all'; state.filter = 'selected';
  renderSide(); renderList(); updateBar();
  toast(`Perfil ${name}: ${ids.length} tweaks selecionados — revise e clique em Aplicar`);
}

function updateBar() {
  const n = state.sel.size;
  $('#selCount').textContent = n;
  const counts = {}; state.sel.forEach(id => { const r = byId(id)?.risk; counts[r] = (counts[r] || 0) + 1; });
  $('#selRisk').innerHTML = RISK_ORDER.filter(r => counts[r]).map(r => `<span class="badge ${RISK[r][0]}">${counts[r]} ${RISK[r][1].toLowerCase()}</span>`).join(' ');
  const off = !n || state.busy || !state.admin;
  $('#btnApply').disabled = off; $('#btnRevert').disabled = off;
}

async function run(action) {
  const ids = [...state.sel].sort((a, b) => a - b);
  const risky = ids.map(byId).filter(t => t.risk === 'ALTO RISCO' || t.risk === 'EXPERIMENTAL');
  if (action === 'apply') {
    const body = `<p>Você vai aplicar <b>${ids.length}</b> tweak(s) no sistema.</p>` + (risky.length
      ? `<p style="color:var(--r-exp)">Inclui ${risky.length} item(ns) de risco alto/experimental:</p><ul>${risky.map(t => `<li><b>${esc(t.nome)}</b> — ${esc(t.riskMsg)}</li>`).join('')}</ul>` : '')
      + `<p>Todos podem ser revertidos depois pelo botão <b>Reverter</b>.</p>`;
    if (!(await confirmModal('Aplicar tweaks?', body, 'Aplicar'))) return;
  } else if (!(await confirmModal('Reverter tweaks?', `<p>Reverter <b>${ids.length}</b> tweak(s) selecionado(s) aos valores originais.</p>`, 'Reverter'))) return;

  state.busy = true; state.status = {}; document.body.classList.add('busy'); updateBar(); renderList();
  const res = await window.api.run({ ids, action, restorePoint: action === 'apply' && $('#chkRestore').checked });
  state.busy = false; document.body.classList.remove('busy');
  if (res.error) toast(res.error); else { state.applied = res.applied; toast(`${res.ok} concluído(s)${res.fail ? `, ${res.fail} com falha — veja os logs` : ''}`); }
  renderList(); updateBar();
}

function addLog(line) {
  const pre = $('#logText'); const m = line.match(/\] \[(\w+)\]/);
  const s = el('span', m ? 'l-' + m[1] : '', esc(line) + '\n'); pre.append(s);
  if (pre.childNodes.length > 2000) pre.firstChild.remove();
  pre.scrollTop = pre.scrollHeight;
}

(async function init() {
  const d = await window.api.init();
  Object.assign(state, { tweaks: d.tweaks, profiles: d.profiles, applied: d.applied, admin: d.admin });
  $('#adminBanner').hidden = d.admin;
  $('#btnAdmin').onclick = () => window.api.relaunchAdmin();
  renderSide(); renderList(); updateBar();

  $('#search').oninput = e => { state.q = e.target.value; renderList(); };
  addEventListener('keydown', e => { if (e.ctrlKey && e.key.toLowerCase() === 'k') { e.preventDefault(); $('#search').focus(); } });
  $('#btnAll').onclick = () => { visible().forEach(t => toggle(t.id, true)); renderList(); updateBar(); };
  $('#btnNone').onclick = () => { state.sel.clear(); renderList(); updateBar(); };
  $('#btnApply').onclick = () => run('apply');
  $('#btnRevert').onclick = () => run('remove');
  $('#btnLogs').onclick = () => ($('#logPanel').hidden = false);
  $('#btnCloseLogs').onclick = () => ($('#logPanel').hidden = true);
  $('#btnOpenLogs').onclick = () => window.api.openLogs();

  window.api.onLog(addLog);
  window.api.onProgress(p => {
    state.applied = p.applied; state.status[p.id] = p.ok ? 'done' : 'fail';
    const card = document.querySelector(`.card[data-id="${p.id}"]`);
    if (card) card.replaceWith(cardFor(byId(p.id)));
  });
})();
