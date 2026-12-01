// Tela IA (antigo Consultor): a conversa com a IA é o centro da tela; as pendências do diagnóstico ficam numa segunda visão.
// Com um modelo instalado há conversa; só com o assistente, a busca mostra as medições relacionadas (sem texto gerado).
(() => {
const C = { d: null, msgs: [], key: null, q: '', busy: false, error: '', hits: null, pct: 0, at: null, view: 'chat', focus: null, models: false };
let root;
const SEV = { critical: ['r-alto', 'Crítico', 'Críticas'], warn: ['r-exp', 'Atenção', 'Pedem atenção'], info: ['applied', 'Informação', 'Vale saber'], ok: ['r-baixo', 'Ok', 'Está bem'] };
const SPARK = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.2 6.3L20.5 10.5l-6.3 2.2L12 19l-2.2-6.3L3.500 10.500l6.300-2.200zM19 15l.9 2.6 2.600.9-2.600.9L19 22l-.9-2.6-2.600-.9 2.600-.9z"/></svg>';
const IDEAS = [
  ['diag', 'Analise meu PC', 'Um resumo do que mais importa', 'Analise meu PC e me diga o que eu poderia fazer para melhorar o desempenho dele.'],
  ['adv', 'O que é mais urgente?', 'Por onde começar e por quê', 'Qual é o mais urgente e por quê?'],
  ['hw', 'Meu PC está esquentando?', 'Temperaturas medidas', 'Meu PC está esquentando? Veja o processador e a placa de vídeo.'],
  ['fps', 'Minha última captura', 'FPS, travadas e gargalo', 'Como foi minha última captura de jogo?'],
  ['net', 'Testar minha internet', 'Ping e latência sob carga', 'Faça um teste de internet'],
  ['bench', 'Meus últimos testes', 'Resultados salvos', 'Mostre os resultados dos últimos testes'],
];
const STOPS = { net: () => window.api.netCancel(), latency: () => window.api.hw.cancel(), stress: () => window.api.hw.cancel() };
const RUN = {
  net: async () => { const q = await window.api.netQuick(); const r = await window.api.netBloat(); return r.error || r.cancelled ? r : q; },
  bench: () => window.api.bench.run({ label: 'Pela IA' }),
  latency: () => window.api.hw.latency({ seconds: 10 }),
  stress: () => window.api.hw.stress({ seconds: 25 }),
};
const actionsBox = (m, i) => (m.actions?.length ? `<div class="cs-actions">${m.actions.map((a, k) => `<button class="btn small${a.type === 'run' ? ' primary' : ''}" data-act="${i}:${k}" title="${esc(a.info || '')}" ${C.busy ? 'disabled' : ''}>${esc(a.label)}</button>`).join('')}</div>` : '');
const gb = n => (n >= 1e9 ? `${(n / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.round(n / 1e6)} MB`);
const items = () => C.d.report.items;
const pending = () => items().filter(i => i.sev !== 'ok');
const have = () => C.d.chat.models.filter(m => m.installed);
const fixLabel = f => ({ nav: 'Abrir a tela', tweak: 'Ver ajuste', open: 'Abrir no Windows' })[f?.type];
const answer = m => mdLite(m.content, new Set([...items().map(i => i.tag), ...(m.sources || []).map(s => s.tag)]), !m.direct, m.numbers);
// artigos da base técnica que a IA recebeu para esta resposta, com a fonte
const baseBox = m => { const l = (m.sources || []).filter(s => s.kb); return l.length ? `<div class="cs-base">Base técnica consultada: ${l.map(s => `<button class="cs-cite" data-cite="${s.tag}" title="${esc(s.source || 'Orientação geral, sem fonte conferida')}">${s.tag}</button> ${esc(s.title)}${s.source ? ` <a data-source="${s.tag}" href="#">${esc(new URL(s.source).hostname.replace(/^www\./, ''))}</a>` : ''}`).join(' · ')}</div>` : ''; };
const stamp = m => { const html = answer(m), general = html.includes('class="cs-gen"') || html.includes('class="cs-bad"'); return `${m.risky ? '<div class="cs-risk">Atenção: esta resposta fala em mexer em proteção, registro ou voltagem. Não siga sem confirmar em uma fonte confiável.</div>' : ''}${baseBox(m)}<div class="cs-stamp${general ? ' free' : ''}">${html.includes('class="cs-gen"') ? 'Laranja: afirmação sobre o seu PC sem medição citada. ' : ''}${html.includes('class="cs-bad"') ? 'Vermelho: número que não está nos dados do app. ' : ''}A IA pode errar também no que não está marcado: confira antes de mudar algo.</div>`; };

// medicoes escritas pelo codigo, acima do texto da IA
const factsBox = m => (m.facts?.length ? `<div class="cs-facts"><b>O que foi medido sobre isso</b>${m.facts.map(f => `<div><button class="cs-cite" data-cite="${f.tag}">${f.tag}</button><span><strong>${esc(f.title)}</strong> ${esc(f.text.length > 200 ? `${f.text.slice(0, 200)}…` : f.text)}</span></div>`).join('')}</div>` : '');

function card(i) {
  return `<div class="cs-item${C.focus === i.tag ? ' hit' : ''}" data-tag="${i.tag}"><div class="cs-item-h"><span class="cs-tag">${i.tag}</span><span class="badge ${SEV[i.sev][0]}">${SEV[i.sev][1]}</span><b>${esc(i.title)}</b></div>
    <p>${esc(i.evidence)}</p>${i.how ? `<p class="how"><b>O que fazer:</b> ${esc(i.how)}</p>` : ''}
    <div class="btnrow">${fixLabel(i.fix) ? `<button class="btn small" data-fix="${i.tag}">${fixLabel(i.fix)}</button>` : ''}${have().length && i.sev !== 'ok' ? `<button class="btn small ghost" data-explain="${i.tag}">Perguntar à IA</button>` : ''}</div></div>`;
}

function pendingView() {
  const focused = items().find(i => i.tag === C.focus && i.sev === 'ok');
  const groups = ['critical', 'warn', 'info'].map(s => { const l = pending().filter(i => i.sev === s); return l.length ? `<h4 class="cs-group">${SEV[s][2]} · ${l.length}</h4><div class="cs-list">${l.map(card).join('')}</div>` : ''; }).join('');
  return `${focused ? `<h4 class="cs-group">Medição citada</h4><div class="cs-list">${card(focused)}</div>` : ''}${groups || '<div class="muted-note">Nenhuma pendência no último diagnóstico.</div>'}`;
}

// instalacao e remocao dos modelos
function installBox() {
  const { gpu, models, installing } = C.d.chat;
  if (installing) return `<div class="cs-card"><p>Baixando ${esc(models.find(m => m.key === installing).name)}… <b id="cs-pct">${C.pct}%</b></p><div class="bar"><i id="cs-prog" style="width:${C.pct}%;background:var(--gold)"></i></div><div class="btnrow"><button class="btn small" data-a="cancel">Cancelar</button></div></div>`;
  if (!models.some(m => m.fits)) return `<div class="cs-card"><b>A conversa com IA precisa de uma placa de vídeo com pelo menos 6 GB.</b><p>Neste PC: ${esc(gpu.name || 'placa não identificada')}${gpu.gb ? ` (${gpu.gb} GB)` : ''}. As pendências e a busca continuam disponíveis.</p></div>`;
  const can = models.filter(m => m.fits && !m.installed).sort((a, b) => a.experimental - b.experimental);
  return can.length ? `<div class="cs-card"><b>Ative a IA do seu PC</b><p>${esc(gpu.name)} com ${gpu.gb} GB atende. Baixe uma vez e converse sem internet.</p>
    <div class="btnrow">${can.map((m, i) => `<button class="btn${i === 0 ? ' primary' : ''}" data-install="${m.key}">Instalar ${esc(m.name)}${m.experimental ? ' · experimental' : ''} (${gb(m.size)})</button>`).join('')}</div>
    ${can.some(m => m.experimental) ? '<p class="s">Experimental: nos testes, o modelo menor errou mais do que o limite que adotamos.</p>' : ''}</div>` : '';
}

function hero(chat) {
  return `<div class="cs-hero"><div class="cs-orb">${SPARK}</div>
    <h2>Diagnostique seu PC com <em>inteligência artificial</em></h2>
    <p>${chat ? 'Converse sobre o seu computador: a IA lê as medições, capturas e ajustes e explica o que vale a pena fazer.' : C.d.chat.models.some(m => m.fits) ? 'Seu PC consegue rodar a IA: instale um modelo abaixo para conversar sobre as medições.' : 'Faça uma pergunta e veja o que o diagnóstico mediu sobre o assunto.'}</p>
    <div class="cs-pills"><span>Roda no seu PC</span><span>Lê os dados do seu PC</span><span>Não altera nada sozinha</span></div>
    ${chat ? `<div class="cs-ideas">${IDEAS.map(([ic, t, s, q]) => `<button class="cs-idea" data-say="${esc(q)}">${icon(ic)}<span><b>${t}</b><small>${s}</small></span></button>`).join('')}</div>` : ''}</div>`;
}

function composer(ph, label) {
  const list = have();
  return `<div class="cs-bar">${C.error ? `<div class="notice err">${esc(C.error)}</div>` : ''}
    <form class="cs-form" id="cs-form"><input id="cs-q" maxlength="500" autocomplete="off" placeholder="${ph}" value="${esc(C.q)}" aria-label="Pergunta" ${C.busy ? 'disabled' : ''}>
      ${C.busy && list.length && (!C.testing || STOPS[C.testing.test]) ? '<button type="button" class="btn" data-a="stop">Parar</button>' : `<button class="btn primary" ${C.busy ? 'disabled' : ''}>${label}</button>`}</form>
    ${list.length ? `<div class="cs-meta"><span>Conteúdo gerado por IA: pode ter erros, e não os assumimos.</span>
      ${list.length > 1 ? `<select id="cs-model" class="select" aria-label="Modelo" ${C.busy ? 'disabled' : ''}>${list.map(m => `<option value="${m.key}" ${m.key === C.key ? 'selected' : ''}>${esc(m.name)}${m.experimental ? ' · experimental' : ''}</option>`).join('')}</select>` : `<span>${esc(list[0].name)}${list[0].experimental ? ' · experimental' : ''}</span>`}
      ${C.msgs.length && !C.busy ? '<button class="link" data-a="new">Nova conversa</button>' : ''}<button class="link" data-a="models">Modelos</button></div>` : ''}</div>`;
}

function chatView() {
  const list = have();
  if (list.length) {
    if (!list.some(m => m.key === C.key)) C.key = (list.find(m => !m.experimental) || list[0]).key;
    const talk = C.msgs.map((m, i) => m.role === 'user' ? `<div class="cs-msg user">${esc(m.content)}</div>` : `<div class="cs-reply"><div class="cs-avatar">${SPARK}</div><div class="cs-ans">${factsBox(m)}<div class="cs-msg assistant">${m.content ? answer(m) : '<span class="cs-dots" aria-label="Preparando a resposta"><i></i><i></i><i></i></span>'}</div>${m.done ? actionsBox(m, i) : ''}${m.done && !m.direct ? stamp(m) : ''}</div></div>`).join('');
    const testing = C.testing ? `<div class="cs-card"><b>${esc(C.testing.label)}…</b><p class="s">Aguarde; ao terminar, a IA comenta o resultado.</p></div>` : '';
    const manage = C.models ? `<div class="cs-card"><b>Modelos instalados</b><div class="btnrow">${list.map(m => `<button class="btn small" data-remove="${m.key}">Remover ${esc(m.name)}</button>`).join('')}</div></div>${installBox()}` : C.d.chat.installing ? installBox() : '';
    return `${C.msgs.length ? `<div class="cs-chat">${talk}</div>` : hero(true)}${testing}${manage}${composer(C.msgs.length ? 'Responda ou pergunte outra coisa…' : 'Pergunte sobre o seu PC…', 'Enviar')}`;
  }
  if (C.d.search.installed) return `${hero(false)}${C.hits ? `<p class="s cs-center">Isto é o que o diagnóstico mediu de mais próximo. Nenhum texto foi gerado.</p><div class="cs-list">${C.hits.map(t => items().find(i => i.tag === t)).filter(Boolean).map(card).join('')}</div>` : ''}${installBox()}${composer('ex: meu SSD está morrendo?', C.busy ? 'Procurando…' : 'Procurar')}`;
  return `${hero(false)}${installBox()}<div class="cs-card"><b>Busca nas medições</b><p>Para perguntar sem o modelo de conversa, instale o assistente no Início (359 MB, funciona em quase qualquer PC).</p><div class="btnrow"><button class="btn small" data-a="home">Ir para o Início</button></div></div>`;
}

const pageEl = () => $('#page .page-in');
function draw(scroll) {
  if (!root?.isConnected || !C.d) return;
  const body = $('#cs-body', root);
  if (!C.d.report) { body.innerHTML = `<div class="cs-hero"><div class="cs-orb">${SPARK}</div><h2>Diagnostique seu PC com <em>inteligência artificial</em></h2><p>Primeiro o app mede o seu computador (cerca de 30 segundos, sem alterar nada). Depois a IA explica o que fazer.</p><button class="btn primary big" data-a="diag">Fazer diagnóstico</button></div>`; return; }
  const r = C.d.report, old = Date.now() - new Date(r.at).getTime() > 6 * 3600e3, y = pageEl()?.scrollTop;
  body.innerHTML = `<div class="cs-top"><div class="cs-seg" role="tablist"><button role="tab" data-view="chat" class="${C.view === 'chat' ? 'active' : ''}">Conversa</button><button role="tab" data-view="list" class="${C.view === 'list' ? 'active' : ''}">Pendências <span>${pending().length}</span></button></div>
      <div class="cs-when${old ? ' old' : ''}">Diagnóstico de ${new Date(r.at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · nota ${r.score} <button class="link" data-a="diag">${old ? 'Antigo: refazer' : 'Refazer'}</button></div></div>
    ${C.view === 'list' ? pendingView() : chatView()}`;
  const page = pageEl(); if (!page) return;
  if (scroll === 'end') page.scrollTop = page.scrollHeight;
  else if (scroll === 'top') page.scrollTop = 0;
  else page.scrollTop = y;
}

async function refresh() {
  C.d = await window.api.cs.get();
  if (C.d.report?.at !== C.at) { C.at = C.d.report?.at; C.msgs = []; C.hits = null; C.focus = null; }   // diagnostico novo, conversa nova
  draw();
}

async function send(text) {
  const q = String(text || '').trim(); if (!q || C.busy) return;
  C.error = ''; C.q = ''; C.view = 'chat'; C.models = false;
  if (!have().length) {
    C.q = q; C.busy = true; C.hits = null; draw();
    const r = await window.api.cs.related(q); C.busy = false; if (r.error) C.error = r.error; else C.hits = r.tags;
    return draw();
  }
  const reply = { role: 'assistant', content: '' }, history = [...C.msgs, { role: 'user', content: q }];
  C.msgs = [...history, reply]; C.busy = true; draw('end');
  const r = await window.api.cs.ask({ key: C.key, messages: history.map(({ role, content }) => ({ role, content })) }); C.busy = false;
  if (!C.msgs.includes(reply)) return draw();
  if (r.direct) Object.assign(reply, { content: r.text, actions: r.actions, direct: true, done: true });
  else if (r.error || !r.text) { C.msgs = C.msgs.slice(0, -2); C.q = q; C.error = r.error || ''; } else Object.assign(reply, { content: r.text + (r.stopped ? '\n\n(interrompido)' : ''), facts: r.facts || reply.facts, actions: r.actions, sources: r.sources, numbers: r.numbers, risky: r.risky, done: true });
  draw(C.msgs.length > 2 ? 'end' : undefined);
}

// teste pedido na conversa: só roda com o clique; o resultado é salvo e vira a próxima pergunta
async function runTest(a) {
  if (C.busy) return;
  C.error = ''; C.busy = true; C.testing = a; draw('end');
  let r; try { r = await RUN[a.test](); } catch (e) { r = { error: e.message }; }
  C.busy = false; C.testing = null;
  if (r?.error || r?.cancelled) { C.error = r.error || 'Teste cancelado.'; return draw('end'); }
  send(a.ask);
}

window.api.cs.onToken(t => {
  const m = C.msgs.at(-1); if (!C.busy || m?.role !== 'assistant') return;
  m.content += t;
  const box = root?.isConnected && [...root.querySelectorAll('.cs-msg.assistant')].at(-1), page = pageEl(); if (!box || !page) return;
  const follow = page.scrollHeight - page.scrollTop - page.clientHeight < 80;   // so acompanha quem esta no fim
  box.innerHTML = answer(m); if (follow) page.scrollTop = page.scrollHeight;
});
window.api.cs.onFacts(f => { const m = C.msgs.at(-1); if (C.busy && m?.role === 'assistant') { m.facts = f; draw('end'); } });
window.api.cs.onProgress(p => { C.pct = Math.floor(p.done / p.total * 100); const t = root && $('#cs-pct', root), i = root && $('#cs-prog', root); if (t) t.textContent = `${C.pct}%`; if (i) i.style.width = `${C.pct}%`; });

Pages.consult = {
  title: 'IA', icon: 'spark', state: C,
  render(r, params = {}) {
    root = r;
    if (params.view) C.view = params.view;
    if (params.ask && C.busy) toast('A IA ainda está respondendo.');
    r.innerHTML = '<div class="cs-wrap" id="cs-body"><div class="muted-note">Lendo o diagnóstico…</div></div>';
    r.addEventListener('submit', e => { e.preventDefault(); send($('#cs-q', r).value); });
    r.addEventListener('input', e => { if (e.target.id === 'cs-q') C.q = e.target.value; });
    r.addEventListener('change', e => { if (e.target.id === 'cs-model') { C.key = e.target.value; C.msgs = []; draw(); } });
    r.addEventListener('click', async e => {
      const link = e.target.closest('a[data-source]'); if (link) { e.preventDefault(); return window.api.cs.openSource(link.dataset.source); }
      const b = e.target.closest('button'); if (!b) return;
      const { a, fix, install, remove, say, view, cite, explain, act } = b.dataset;
      if (act) { const [i, k] = act.split(':'), x = C.msgs[i]?.actions?.[k]; if (!x) return; return x.type === 'run' ? runTest(x) : go(x.page, x.params); }
      if (say) return send(say);
      if (view) { C.view = view; C.focus = null; return draw('top'); }
      if (cite && !/^[PB]/.test(cite)) { const src = C.msgs.flatMap(m => m.sources || []).find(x => x.tag === cite); if (src?.kb) return src.source ? window.api.cs.openSource(cite) : toast('Orientação geral do app, sem fonte externa conferida.'); if (src) go(src.go[0], src.go[1] ? { focus: src.go[1] } : undefined); return; }
      if (cite) { C.view = 'list'; C.focus = cite; draw('top'); return $(`.cs-item[data-tag="${cite}"]`, r)?.scrollIntoView({ block: 'center' }); }
      if (explain) { const i = items().find(x => x.tag === explain); return send(`Explique a pendência ${i.tag} (${i.title}) e o que eu devo fazer.`); }
      if (fix) { const f = items().find(i => i.tag === fix).fix; return f.type === 'nav' ? go(f.page) : f.type === 'tweak' ? go('tweaks', { focus: f.id }) : window.api.openSettings(f.uri); }
      if (install) { C.error = ''; C.pct = 0; C.d.chat.installing = install; draw(); const res = await window.api.cs.install(install); C.error = res.error || ''; return refresh(); }
      if (remove) { if (await confirmModal('Remover modelo?', '<p>Apaga o arquivo baixado. Para usar de novo será preciso baixar outra vez.</p>', 'Remover')) { await window.api.cs.remove(remove); C.msgs = []; refresh(); } return; }
      if (a === 'diag') go('diag', { auto: true });
      else if (a === 'home') go('home');
      else if (a === 'models') { C.models = !C.models; draw('end'); }
      else if (a === 'cancel') window.api.cs.cancel();
      else if (a === 'stop') { if (C.testing) STOPS[C.testing.test]?.(); else window.api.cs.stop(); }
      else if (a === 'new') { C.msgs = []; C.error = ''; draw('top'); }
    });
    if (C.d) draw();
    if (!C.warned) {   // uma vez por abertura do app
      C.warned = true;
      confirmModal('Conteúdo gerado por IA', '<p>O que aparece nesta tela é escrito por uma inteligência artificial que roda no seu PC e <b>pode ter erros</b>: afirmações falsas ditas com segurança, interpretações erradas das medições e conselhos que não servem para o seu caso.</p><p>Não assumimos responsabilidade por erros causados pela análise ou pela fala da IA. Confira antes de mudar qualquer coisa no PC.</p><p class="s">Na conversa, o sublinhado laranja marca afirmações sobre o seu PC sem medição citada, e o vermelho marca números que não estão nos dados do app. O que não está marcado também pode estar errado.</p>', 'Entendi', true);
    }
    refresh().then(() => {   // pergunta vinda de um botão "Analisar com IA": conversa nova
      if (!params.ask || C.busy || root !== r) return;
      C.view = 'chat';
      if (!C.d.report) { C.q = params.ask; return draw(); }
      C.msgs = []; send(params.ask);
    });
  },
  destroy() { root = null; },
};
})();
