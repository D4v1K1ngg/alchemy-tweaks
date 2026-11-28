// Painel "Qual é o seu problema?" do Início. O elemento é um só e é recolocado quando o Início redesenha,
// para a pergunta e as sugestões não sumirem.
const Assistant = (() => {
  const A = { st: null, q: '', res: null, open: {}, busy: false, error: '', pct: 0, agreed: false };
  let box = null;
  const mb = n => `${Math.round(n / 1e6)} MB`;

  function html() {
    if (!A.st) return '<div class="muted-note">Verificando o assistente…</div>';
    const err = A.error ? `<div class="notice err" style="margin-top:10px">${esc(A.error)}</div>` : '';
    if (A.st.installing) return `<p class="s">Baixando o assistente… <b id="as-pct">${A.pct}%</b> de ${mb(A.st.size)}</p><div class="bar"><i id="as-bar" style="width:${A.pct}%;background:var(--gold)"></i></div><div class="btnrow"><button class="btn small" data-a="cancel">Cancelar</button></div>`;
    if (!A.st.installed) return `<p class="s">Descreva o problema com as suas palavras e receba três caminhos dentro do app. É um adicional de ${mb(A.st.size)} (llama.cpp e o modelo EmbeddingGemma, do Google), que roda no seu PC, só no processador. Ele apenas escolhe entre telas e ajustes do app: não escreve respostas nem altera nada.</p>
      <label class="check" style="margin:10px 0"><input type="checkbox" id="as-ok" ${A.agreed ? 'checked' : ''}><span>Aceito os <button class="link" data-a="terms">termos de uso do Gemma</button></span></label>
      <button class="btn primary" data-a="install" ${A.agreed ? '' : 'disabled'}>Instalar assistente (${mb(A.st.size)})</button>${err}`;
    const results = !A.res ? '' : A.res.refused ? '<div class="notice" style="margin-top:10px">Não ajudo com isso: é inseguro ou fora das regras de uso.</div>'
      : `<div class="as-list">${A.res.results.map((r, i) => `<div class="as-item"><div class="as-head"><div><span class="badge ${r.kind === 'tweak' ? 'applied' : 'r-baixo'}">${r.kind === 'tweak' ? 'Ajuste' : 'Tela'}</span> <b>${esc(r.title)}</b><span class="s">${esc(r.text)}</span></div><button class="btn small" data-open="${i}">${r.kind === 'tweak' ? 'Ver ajuste' : 'Abrir'}</button></div>
          ${r.questions ? `<div class="chips">${r.questions.map(([k], j) => `<button class="fchip ${A.open[i] === j ? 'active' : ''}" data-ask="${i}:${j}">${esc(k)}</button>`).join('')}</div>${A.open[i] != null ? `<p class="as-answer">${esc(r.questions[A.open[i]][1])}</p>` : ''}` : ''}</div>`).join('')}</div>
        <button class="link" data-a="none">Nenhuma dessas: fazer o diagnóstico</button>`;
    return `<form class="as-form" id="as-form"><input id="as-q" class="inp" maxlength="300" placeholder="ex: meu mouse demora para responder" value="${esc(A.q)}" aria-label="Qual é o seu problema?"><button class="btn primary" ${A.busy ? 'disabled' : ''}>${A.busy ? 'Procurando…' : 'Procurar'}</button></form>${err}${results}
      <div class="as-foot"><button class="link" data-a="remove">Remover assistente</button></div>`;
  }
  function draw() { if (box) box.querySelector('.as-body').innerHTML = html(); }
  async function refresh() { A.st = await window.api.ai.status(); draw(); }

  async function install() {
    A.error = ''; A.pct = 0; A.st = { ...A.st, installing: true }; draw();
    const r = await window.api.ai.install(); A.error = r.error || ''; await refresh();
  }
  async function search() {
    if (A.busy) return;
    A.busy = true; A.error = ''; A.res = null; A.open = {}; draw();
    const r = await window.api.ai.search(A.q); A.busy = false;
    if (r.error) A.error = r.error; else A.res = r;
    draw(); box?.querySelector('#as-q')?.focus();
  }

  function create() {
    box = el('section', 'panel assistant', '<div class="panel-h"><h3>Qual é o seu problema?</h3><span>assistente opcional</span></div><div class="as-body"></div>');
    box.addEventListener('submit', e => { e.preventDefault(); A.q = box.querySelector('#as-q').value; search(); });
    box.addEventListener('input', e => { if (e.target.id === 'as-q') A.q = e.target.value; });
    box.addEventListener('change', e => { if (e.target.id === 'as-ok') { A.agreed = e.target.checked; draw(); } });
    box.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.ask) { const [i, j] = b.dataset.ask.split(':').map(Number); A.open[i] = A.open[i] === j ? null : j; return draw(); }
      if (b.dataset.open) { const r = A.res.results[+b.dataset.open]; return r.kind === 'tweak' ? go('tweaks', { focus: r.id }) : go(r.page); }
      const a = b.dataset.a; if (!a) return;
      e.preventDefault();
      if (a === 'terms') window.api.ai.terms();
      else if (a === 'install') install();
      else if (a === 'cancel') window.api.ai.cancel();
      else if (a === 'none') go('diag');
      else if (a === 'remove' && await confirmModal('Remover assistente?', '<p>Apaga o llama.cpp e o modelo baixados. Para usar de novo será preciso baixar outra vez.</p>', 'Remover')) { A.st = await window.api.ai.remove(); A.res = null; A.agreed = false; draw(); }
    });
    window.api.ai.onProgress(p => { A.pct = Math.floor(p.done / p.total * 100); const t = box.querySelector('#as-pct'), i = box.querySelector('#as-bar'); if (t) t.textContent = `${A.pct}%`; if (i) i.style.width = `${A.pct}%`; });
  }

  return { mount(after) { const first = !box; if (first) create(); after.after(box); draw(); if (first || !A.st) refresh(); } };
})();
