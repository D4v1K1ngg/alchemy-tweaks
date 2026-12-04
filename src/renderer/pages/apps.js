(() => {
const A = { data: null, busy: false, updating: false, sel: new Set(), q: '', status: {}, lines: {} };
let root;

const visible = () => (A.data?.packages || []).filter(p => !A.q || `${p.name} ${p.id}`.toLowerCase().includes(A.q.toLowerCase()));
const STATUS = { start: ['applied', 'Atualizando…'], ok: ['r-baixo', 'Atualizado'], fail: ['r-alto', 'Falhou'] };

function paintList() {
  const box = $('#ap-list', root); if (!box) return;
  const d = A.data;
  if (A.busy && !d) { box.innerHTML = '<div class="muted-note" style="padding:24px">Consultando o winget… (pode levar alguns segundos)</div>'; return; }
  if (!d) return;
  if (d.error) { box.innerHTML = `<div class="notice err">${esc(d.error)}</div>`; return; }
  const items = visible();
  if (!d.packages.length) { box.innerHTML = '<div class="empty">Tudo em dia — nenhum app com atualização disponível. 🎉</div>'; updateBar(); return; }
  box.replaceChildren(...items.map(p => {
    const st = A.status[p.id], [sc, sl] = STATUS[st] || [];
    const c = el('div', 'app-row' + (A.sel.has(p.id) ? ' sel' : ''), `<div class="app-t"><b>${esc(p.name)}</b><span>${esc(p.id)}</span>${A.lines[p.id] ? `<em>${esc(A.lines[p.id])}</em>` : ''}</div>
      <div class="app-v"><span>${esc(p.version)}</span><i>→</i><b>${esc(p.available)}</b></div>${st ? `<span class="badge ${sc}">${sl}</span>` : ''}<span class="switch" role="switch"></span>`);
    c.onclick = () => { if (A.updating) return; A.sel.has(p.id) ? A.sel.delete(p.id) : A.sel.add(p.id); c.classList.toggle('sel'); updateBar(); };
    return c;
  }));
  updateBar();
}

function updateBar() {
  if (!root?.isConnected) return;
  const n = A.sel.size;
  $('#ap-count', root).textContent = n;
  $('#ap-total', root).textContent = A.data?.packages?.length ?? 0;
  $('#ap-go', root).disabled = !n || A.updating || !S.admin;
  $('#ap-all', root).disabled = A.updating || !A.data?.packages?.length;
  $('#ap-cancel', root).hidden = !A.updating;
}

async function scan() {
  A.busy = true; A.status = {}; A.lines = {}; A.sel.clear(); paintList();
  if (root?.isConnected) $('#ap-scan', root).disabled = true;
  A.data = await window.api.appsScan();
  A.busy = false; if (root?.isConnected) { $('#ap-scan', root).disabled = false; paintList(); }
}

async function update() {
  const ids = [...A.sel], names = (A.data.packages || []).filter(p => A.sel.has(p.id));
  if (!(await confirmModal('Atualizar apps?', `<p>O winget vai baixar e instalar novas versões de <b>${ids.length}</b> app(s), em modo silencioso:</p><ul>${names.slice(0, 12).map(p => `<li>${esc(p.name)} <small>${esc(p.version)} → ${esc(p.available)}</small></li>`).join('')}${names.length > 12 ? `<li>… e mais ${names.length - 12}</li>` : ''}</ul><p class="s">Apps abertos podem ser fechados durante a atualização.</p>`, 'Atualizar'))) return;
  A.updating = true; updateBar();
  const r = await window.api.appsUpdate({ ids });
  A.updating = false;
  if (r.error) toast(r.error); else { const ok = r.results.filter(x => x.ok).length; toast(`${ok} de ${r.results.length} atualizado(s)${r.cancelled ? ' — cancelado' : ''}`); }
  if (root?.isConnected) { paintList(); updateBar(); }
}

window.api.onAppsEvent(ev => {
  if (ev.type === 'start') A.status[ev.id] = 'start';
  if (ev.type === 'line') A.lines[ev.id] = ev.line;
  if (ev.type === 'done') { A.status[ev.id] = ev.ok ? 'ok' : 'fail'; delete A.lines[ev.id]; A.sel.delete(ev.id); }
  if (root?.isConnected) paintList();
});

Pages.apps = {
  title: 'Programas', icon: 'apps',
  render(r) {
    root = r;
    r.innerHTML = `<div class="nw"><div class="page-head"><h1>Programas</h1><span class="sub-note">Atualizar, o que abre junto com o Windows e o que veio instalado</span>
        <div class="search"><input id="ap-search" type="search" placeholder="Filtrar apps…" autocomplete="off"></div>
        <button class="btn small" id="ap-all">Selecionar todos</button><button class="btn small" id="ap-scan">Buscar atualizações</button></div>
      <div class="panel" style="padding:10px"><div id="ap-list" class="app-list"></div></div>
      <div class="actionbar" style="padding-left:0"><div class="summary"><b id="ap-count">0</b> selecionados de <span id="ap-total">0</span></div>
        <button class="btn" id="ap-cancel" hidden>Cancelar</button><button class="btn primary" id="ap-go" disabled>Atualizar selecionados</button></div></div>`;
    $('#ap-search', r).value = A.q; $('#ap-search', r).oninput = e => { A.q = e.target.value; paintList(); };
    $('#ap-scan', r).onclick = scan;
    $('#ap-all', r).onclick = () => { visible().forEach(p => A.sel.add(p.id)); paintList(); };
    $('#ap-go', r).onclick = update; $('#ap-cancel', r).onclick = () => window.api.appsCancel();
    paintList(); updateBar();
    if (!A.data && !A.busy) scan();
    foldPage(r, 'cleanup', 'Inicialização e apps pré-instalados', 'o que abre junto com o Windows e o que dá para remover', 'only-programs');
  },
  destroy() { root = null; Pages.cleanup.destroy?.(); },
};
})();
