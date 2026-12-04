(() => {
const RISK = { 'ALTO RISCO': 'r-alto', 'EXPERIMENTAL': 'r-exp', 'MODERADO': 'r-mod', 'BAIXO RISCO': 'r-baixo' };
const D = { q: '', risk: 'all', open: new Set() };
let root;

// Mostra o que o tweak realmente executa: comandos de aplicar e de reverter, sem o ruido de redirecionamento.
const clean = s => String(s).split('\n').map(l => l.replace(/\s*2>\$null\s*\|\s*Out-Null/g, '').replace(/\s*\|\s*Out-Null/g, '').replace(/\s*-EA SilentlyContinue/g, '').replace(/^\s{6}/, '').trimEnd()).join('\n').trim();

function list() {
  const q = D.q.trim().toLowerCase();
  return S.tweaks.filter(t => (D.risk === 'all' || t.risk === D.risk) &&
    (!q || `${t.id} ${t.nome} ${t.desc} ${t.riskMsg} ${t.benefit} ${t.apply}`.toLowerCase().includes(q)));
}

function paint() {
  if (!root?.isConnected) return;
  const items = list();
  $('#dc-count', root).textContent = `${items.length} de ${S.tweaks.length}`;
  const box = $('#dc-list', root); box.replaceChildren();
  if (!items.length) { box.append(el('div', 'empty', 'Nada encontrado.')); return; }
  items.forEach(t => {
    const open = D.open.has(t.id);
    const c = el('div', 'doc' + (open ? ' open' : ''), `<div class="doc-h"><span class="id">#${t.id}</span><b>${esc(t.nome)}</b><span class="badge ${RISK[t.risk] || 'r-mod'}">${esc(t.risk)}</span>${S.applied[t.id] ? '<span class="badge applied">Aplicado</span>' : ''}<span class="cat">${esc(t.cat)}</span><button class="link" data-go>Localizar em Tweaks</button><i>⌄</i></div>
      <p class="doc-d">${esc(t.desc)}</p>
      <div class="doc-b">
        <div class="doc-cols"><div><h4>Risco</h4><p>${esc(t.riskMsg)}</p></div><div><h4>Benefício esperado</h4><p>${esc(t.benefit)}</p></div></div>
        ${t.evidenceNote ? `<h4>Evidência</h4><p>${esc(t.evidenceNote)}</p>` : ''}<h4>O que é executado ao aplicar</h4><pre>${esc(clean(t.apply))}</pre>
        <h4>O que é executado ao reverter (depois, o app devolve os valores que guardou antes de aplicar)</h4><pre>${esc(clean(t.remove))}</pre>
      </div>`);
    c.querySelector('.doc-h').onclick = e => { if (e.target.closest('[data-go]')) return; D.open.has(t.id) ? D.open.delete(t.id) : D.open.add(t.id); c.classList.toggle('open'); };
    c.querySelector('[data-go]').onclick = () => go('tweaks', { focus: t.id });
    box.append(c);
  });
}

Pages.docs = {
  title: 'Comandos dos ajustes', icon: 'docs',
  render(r, params = {}) {
    root = r;
    if (params.focus) { D.q = ''; D.risk = 'all'; D.open = new Set([params.focus]); }
    r.innerHTML = `<div class="nw"><div class="page-head"><h1>Comandos dos ajustes</h1><span class="sub-note">Tudo que cada tweak faz, com os comandos exatos — <span id="dc-count"></span></span>
        <div class="search"><input id="dc-search" type="search" placeholder="Buscar por nome, chave de registro, serviço…" autocomplete="off"></div></div>
      <div class="chips" id="dc-chips"></div><div id="dc-list" class="doc-list"></div></div>`;
    const chips = $('#dc-chips', r);
    [['all', 'Todos'], ['ALTO RISCO', 'Alto risco'], ['EXPERIMENTAL', 'Experimental'], ['MODERADO', 'Moderado'], ['BAIXO RISCO', 'Baixo risco']].forEach(([k, l]) => {
      const b = el('button', 'fchip' + (D.risk === k ? ' active' : ''), l);
      b.onclick = () => { D.risk = k; chips.querySelectorAll('.fchip').forEach(x => x.classList.toggle('active', x === b)); paint(); }; chips.append(b);
    });
    const s = $('#dc-search', r); s.value = D.q; s.oninput = e => { D.q = e.target.value; paint(); };
    paint();
    if (params.focus) [...r.querySelectorAll('.doc')].find(d => d.querySelector('.id')?.textContent === `#${params.focus}`)?.scrollIntoView({ block: 'center' });
  },
  destroy() { root = null; },
};
})();
