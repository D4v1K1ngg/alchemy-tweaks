// Consultor: a análise do último diagnóstico escrita pelo código e, ao lado, as perguntas.
// Com o consultor instalado há conversa; só com o assistente, mostra os achados relacionados (sem texto gerado).
(() => {
const C = { d: null, msgs: [], key: null, q: '', busy: false, error: '', hits: [], pct: 0, at: null };
let root;
const SEV = { critical: ['r-alto', 'Crítico'], warn: ['r-exp', 'Atenção'], info: ['applied', 'Informação'], ok: ['r-baixo', 'Ok'] };
const gb = n => (n >= 1e9 ? `${(n / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.round(n / 1e6)} MB`);
const rich = t => esc(t).replace(/^([ 	]*)\*[ 	]+/gm, '$1• ').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
const fixLabel = f => ({ nav: 'Abrir a tela', tweak: 'Ver ajuste', open: 'Abrir no Windows' })[f?.type];

function item(i) {
  return `<div class="cs-item${C.hits.includes(i.tag) ? ' hit' : ''}" data-tag="${i.tag}"><span class="cs-tag">${i.tag}</span><span class="badge ${SEV[i.sev][0]}">${SEV[i.sev][1]}</span> <b>${esc(i.title)}</b>
    <p>${esc(i.evidence)}</p>${i.how ? `<p class="how"><b>O que fazer:</b> ${esc(i.how)}</p>` : ''}${fixLabel(i.fix) ? `<button class="btn small" data-fix="${i.tag}">${fixLabel(i.fix)}</button>` : ''}</div>`;
}

function analysis() {
  const r = C.d.report, bad = r.items.filter(i => i.sev !== 'ok'), hit = r.items.filter(i => i.sev === 'ok' && C.hits.includes(i.tag));
  return `<div class="panel"><div class="panel-h"><h3>Análise</h3><span>diagnóstico de ${new Date(r.at).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · nota ${r.score}</span></div>
    <div class="cs-list">${bad.length ? bad.map(item).join('') : '<div class="muted-note">Nenhum problema encontrado.</div>'}${hit.map(item).join('')}</div>
    <button class="link" data-a="diag" style="margin-top:10px">Refazer o diagnóstico</button></div>`;
}

function offers() {
  const { gpu, models, installing } = C.d.chat;
  if (installing) return `<div class="cs-offer"><p class="s">Baixando ${esc(models.find(m => m.key === installing).name)}… <b id="cs-pct">${C.pct}%</b></p><div class="bar"><i id="cs-bar" style="width:${C.pct}%;background:var(--gold)"></i></div><div class="btnrow"><button class="btn small" data-a="cancel">Cancelar</button></div></div>`;
  const can = models.filter(m => m.fits && !m.installed), have = models.filter(m => m.installed);
  const intro = !models.some(m => m.fits) ? `<p class="s">A conversa com IA precisa de uma placa de vídeo com pelo menos 6 GB. Neste PC: ${esc(gpu.name || 'placa não identificada')}${gpu.gb ? ` (${gpu.gb} GB)` : ''}. A análise e a busca continuam disponíveis.</p>`
    : can.length ? `<p class="s"><b>Seu PC atende</b> (${esc(gpu.name)}, ${gpu.gb} GB). ${have.length ? 'Outros modelos:' : 'Instale um modelo para conversar sobre este diagnóstico, sem internet depois do download. Respostas de IA podem errar: confira na análise.'}</p>` : '';
  const warn = models.some(m => m.experimental && m.fits) ? '<p class="s">Experimental: nos testes, o modelo menor errou mais do que o limite que adotamos.</p>' : '';
  return `<div class="cs-offer">${intro}${warn}<div class="btnrow">${can.map((m, i) => `<button class="btn small${!have.length && i === can.length - 1 ? ' primary' : ''}" data-install="${m.key}">Instalar ${esc(m.name)}${m.experimental ? ' · experimental' : ''} (${gb(m.size)})</button>`).join('')}${have.map(m => `<button class="link" data-remove="${m.key}">Remover ${esc(m.name)}</button>`).join('')}</div></div>`;
}

function talk() {
  const have = C.d.chat.models.filter(m => m.installed), search = C.d.search.installed;
  const err = C.error ? `<div class="notice err" style="margin-bottom:10px">${esc(C.error)}</div>` : '';
  const form = (ph, label) => `<form class="as-form" id="cs-form"><input id="cs-q" class="inp" maxlength="500" placeholder="${ph}" value="${esc(C.q)}" aria-label="Pergunta" ${C.busy ? 'disabled' : ''}><button class="btn primary" ${C.busy ? 'disabled' : ''}>${label}</button></form>`;
  let body;
  if (have.length) {
    if (!have.some(m => m.key === C.key)) C.key = have.at(-1).key;
    body = `<div class="cs-chat" id="cs-chat">${C.msgs.map(m => `<div class="cs-msg ${m.role}">${rich(m.content) || '<span class="s">Preparando o modelo…</span>'}</div>`).join('') || '<div class="muted-note">Peça uma opinião sobre o seu PC ou pergunte sobre um item da análise.</div>'}</div>${err}
      ${!C.msgs.length ? '<div class="chips"><button class="fchip" data-say="Analise meu PC e me diga o que eu poderia fazer para melhorar o desempenho dele.">Analise meu PC</button><button class="fchip" data-say="Qual é o mais urgente e por quê?">O que é mais urgente?</button></div>' : ''}
      ${form('ex: isso pode estragar meu PC?', C.busy ? 'Respondendo…' : 'Enviar')}
      <div class="btnrow">${have.length > 1 ? `<select id="cs-model" class="select" ${C.busy ? 'disabled' : ''}>${have.map(m => `<option value="${m.key}" ${m.key === C.key ? 'selected' : ''}>${esc(m.name)}${m.experimental ? ' · experimental' : ''}</option>`).join('')}</select>` : `<span class="s">${esc(have[0].name)}${have[0].experimental ? ' · experimental' : ''}</span>`}
        ${C.busy ? '<button class="btn small" data-a="stop">Parar</button>' : C.msgs.length ? '<button class="link" data-a="new">Nova conversa</button>' : ''}</div>`;
  } else if (search) {
    body = `<p class="s">A busca destaca na análise o que o diagnóstico mediu sobre o assunto. Ela não escreve respostas.</p>${form('ex: meu SSD está morrendo?', C.busy ? 'Procurando…' : 'Procurar')}${err}${C.hits.length ? `<p class="s">Isto é o que o diagnóstico mediu de mais próximo: <b>${C.hits.join(', ')}</b> (destacado na análise).</p>` : ''}`;
  } else body = `<p class="s">Para procurar na análise pela sua pergunta, instale o assistente no <button class="link" data-a="home">Início</button> (359 MB, funciona em quase qualquer PC).</p>${err}`;
  return `<div class="panel"><div class="panel-h"><h3>Pergunte sobre este diagnóstico</h3><span>${have.length ? 'IA local' : 'sem texto gerado'}</span></div>${body}${offers()}</div>`;
}

function draw() {
  if (!root?.isConnected || !C.d) return;
  const body = $('#cs-body', root);
  if (!C.d.report) { body.innerHTML = '<div class="panel dg-empty"><h2>Primeiro, o diagnóstico</h2><p>O consultor trabalha em cima das medições do seu PC. Leva cerca de 30 segundos e não altera nada.</p><button class="btn primary big" data-a="run">Fazer diagnóstico</button></div>'; return; }
  const list = $('.cs-list', body), y = list ? $('#page .page-in')?.scrollTop : 0;
  body.innerHTML = `<div class="cs-grid">${analysis()}${talk()}</div>`;
  if (y) $('#page .page-in').scrollTop = y;
  const chat = $('#cs-chat', body); if (chat) chat.scrollTop = chat.scrollHeight;
}

async function refresh() {
  C.d = await window.api.cs.get();
  if (C.d.report?.at !== C.at) { C.at = C.d.report?.at; C.msgs = []; C.hits = []; }   // diagnostico novo, conversa nova
  draw();
}

async function send(text) {
  const q = String(text || '').trim(); if (!q || C.busy) return;
  C.error = ''; C.q = '';
  if (!C.d.chat.models.some(m => m.installed)) {
    C.q = q; C.busy = true; C.hits = []; draw();
    const r = await window.api.cs.related(q); C.busy = false; if (r.error) C.error = r.error; else C.hits = r.tags;
    draw(); return $(`.cs-item[data-tag="${C.hits[0]}"]`, root)?.scrollIntoView({ block: 'nearest' });
  }
  const reply = { role: 'assistant', content: '' }, history = [...C.msgs, { role: 'user', content: q }];
  C.msgs = [...history, reply]; C.busy = true; draw();
  const r = await window.api.cs.ask({ key: C.key, messages: history }); C.busy = false;
  if (!C.msgs.includes(reply)) return draw();
  if (r.error || !r.text) { C.msgs = C.msgs.slice(0, -2); C.q = q; C.error = r.error || ''; } else reply.content = r.text + (r.stopped ? ' (interrompido)' : '');
  draw();
}

window.api.cs.onToken(t => {
  const m = C.msgs.at(-1); if (!C.busy || m?.role !== 'assistant') return;
  m.content += t;
  const box = root?.isConnected && root.querySelector('.cs-msg.assistant:last-child'); if (box) { box.innerHTML = rich(m.content); box.parentElement.scrollTop = box.parentElement.scrollHeight; }
});
window.api.cs.onProgress(p => { C.pct = Math.floor(p.done / p.total * 100); const t = root && $('#cs-pct', root), i = root && $('#cs-bar', root); if (t) t.textContent = `${C.pct}%`; if (i) i.style.width = `${C.pct}%`; });

Pages.consult = {
  title: 'Consultor', icon: 'diag', state: C,
  render(r) {
    root = r;
    r.innerHTML = '<div class="nw"><div class="page-head"><h1>Consultor</h1><span class="sub-note">A análise do seu PC e as suas perguntas, tudo neste computador</span></div><div id="cs-body"><div class="muted-note">Lendo o diagnóstico…</div></div></div>';
    r.addEventListener('submit', e => { e.preventDefault(); send($('#cs-q', r).value); });
    r.addEventListener('input', e => { if (e.target.id === 'cs-q') C.q = e.target.value; });
    r.addEventListener('change', e => { if (e.target.id === 'cs-model') { C.key = e.target.value; C.msgs = []; draw(); } });
    r.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      const { a, fix, install, remove, say } = b.dataset;
      if (say) return send(say);
      if (fix) { const f = C.d.report.items.find(i => i.tag === fix).fix; return f.type === 'nav' ? go(f.page) : f.type === 'tweak' ? go('tweaks', { focus: f.id }) : window.api.openSettings(f.uri); }
      if (install) { C.error = ''; C.pct = 0; C.d.chat.installing = install; draw(); const res = await window.api.cs.install(install); C.error = res.error || ''; return refresh(); }
      if (remove) { if (await confirmModal('Remover modelo?', '<p>Apaga o arquivo baixado. Para usar de novo será preciso baixar outra vez.</p>', 'Remover')) { await window.api.cs.remove(remove); C.msgs = []; refresh(); } return; }
      if (a === 'run') go('diag', { auto: true });
      else if (a === 'diag') go('diag', { auto: true });
      else if (a === 'home') go('home');
      else if (a === 'cancel') window.api.cs.cancel();
      else if (a === 'stop') window.api.cs.stop();
      else if (a === 'new') { C.msgs = []; C.error = ''; draw(); }
    });
    if (C.d) draw();
    refresh();
  },
  destroy() { root = null; },
};
})();
