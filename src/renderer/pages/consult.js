// Consultor: a conversa com a IA é o centro da tela; as pendências do diagnóstico ficam numa segunda visão.
// Com um modelo instalado há conversa; só com o assistente, a busca mostra as medições relacionadas (sem texto gerado).
(() => {
const C = { d: null, msgs: [], chats: { pc: [], free: [] }, mode: 'pc', key: null, q: '', busy: false, error: '', hits: null, pct: 0, at: null, view: 'chat', focus: null, models: false };
let root;
const SEV = { critical: ['r-alto', 'Crítico', 'Críticas'], warn: ['r-exp', 'Atenção', 'Pedem atenção'], info: ['applied', 'Informação', 'Vale saber'], ok: ['r-baixo', 'Ok', 'Está bem'] };
const SPARK = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2l2.2 6.3L20.5 10.5l-6.3 2.2L12 19l-2.2-6.3L3.500 10.500l6.300-2.200zM19 15l.9 2.6 2.600.9-2.600.9L19 22l-.9-2.6-2.600-.9 2.600-.9z"/></svg>';
const IDEAS = [
  ['diag', 'Analise meu PC', 'Um resumo do que mais importa', 'Analise meu PC e me diga o que eu poderia fazer para melhorar o desempenho dele.'],
  ['adv', 'O que é mais urgente?', 'Por onde começar e por quê', 'Qual é o mais urgente e por quê?'],
  ['hw', 'Meu PC está esquentando?', 'Temperaturas medidas', 'Meu PC está esquentando? Veja o processador e a placa de vídeo.'],
  ['fps', 'Minha última captura', 'FPS, travadas e gargalo', 'Como foi minha última captura de jogo?'],
];
const FREE_IDEAS = [
  ['hw', 'O que é XMP?', 'Memória na velocidade certa', 'O que é XMP e para que serve?'],
  ['clean', 'HD ou SSD?', 'Vale a pena trocar', 'Vale a pena trocar um HD por um SSD?'],
  ['adv', 'Gabinete mais fresco', 'Fluxo de ar', 'Como melhorar o fluxo de ar do gabinete?'],
  ['fps', 'O que é V-Sync?', 'Quando ligar', 'O que é V-Sync e quando devo ligar?'],
];
const free = () => C.mode === 'free';
const agreed = () => { try { return localStorage.getItem('cs-free') === '1'; } catch { return false; } };
const gb = n => (n >= 1e9 ? `${(n / 1e9).toFixed(1).replace('.', ',')} GB` : `${Math.round(n / 1e6)} MB`);
const items = () => C.d.report.items;
const pending = () => items().filter(i => i.sev !== 'ok');
const have = () => C.d.chat.models.filter(m => m.installed);
const fixLabel = f => ({ nav: 'Abrir a tela', tweak: 'Ver ajuste', open: 'Abrir no Windows' })[f?.type];
const answer = m => mdLite(m.content, new Set(m.free ? [] : [...items().map(i => i.tag), ...(m.sources || []).map(s => s.tag)]));
const stamp = m => `${m.risky ? '<div class="cs-risk">Atenção: esta resposta fala em mexer em proteção, registro ou voltagem. Não siga sem confirmar em uma fonte confiável.</div>' : ''}<div class="cs-stamp${m.free ? ' free' : ''}">${m.free ? 'Conhecimento geral da IA · não conferido' : 'Com base nos dados do app'}</div>`;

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
  const ideas = free() ? FREE_IDEAS : IDEAS;
  return `<div class="cs-hero"><div class="cs-orb">${SPARK}</div>
    <h2>Diagnostique seu PC com <em>inteligência artificial</em></h2>
    <p>${chat ? (free() ? 'Tire dúvidas gerais sobre PC, Windows e jogos. Aqui a IA usa o que aprendeu, sem ler o seu computador: pode errar.' : 'A IA lê as medições, capturas e ajustes do seu computador e explica o que vale a pena fazer.') : C.d.chat.models.some(m => m.fits) ? 'Seu PC consegue rodar a IA: instale um modelo abaixo para conversar sobre as medições.' : 'Faça uma pergunta e veja o que o diagnóstico mediu sobre o assunto.'}</p>
    <div class="cs-pills"><span>Roda no seu PC</span><span>${free() ? 'Respostas não conferidas' : 'Baseada nos dados do app'}</span><span>Não altera nada sozinha</span></div>
    ${chat ? `<div class="cs-ideas">${ideas.map(([ic, t, s, q]) => `<button class="cs-idea" data-say="${esc(q)}">${icon(ic)}<span><b>${t}</b><small>${s}</small></span></button>`).join('')}</div>` : ''}</div>`;
}

function composer(ph, label) {
  const list = have();
  return `<div class="cs-bar">${C.error ? `<div class="notice err">${esc(C.error)}</div>` : ''}
    <form class="cs-form" id="cs-form"><input id="cs-q" maxlength="500" autocomplete="off" placeholder="${ph}" value="${esc(C.q)}" aria-label="Pergunta" ${C.busy ? 'disabled' : ''}>
      ${C.busy && list.length ? '<button type="button" class="btn" data-a="stop">Parar</button>' : `<button class="btn primary" ${C.busy ? 'disabled' : ''}>${label}</button>`}</form>
    ${list.length ? `<div class="cs-meta"><div class="cs-seg small" role="group" aria-label="Modo da conversa"><button data-mode="pc" class="${free() ? '' : 'active'}" ${C.busy ? 'disabled' : ''}>Meu PC</button><button data-mode="free" class="${free() ? 'active' : ''}" ${C.busy ? 'disabled' : ''}>Conversa livre</button></div><span>A IA pode errar.</span>
      ${list.length > 1 ? `<select id="cs-model" class="select" aria-label="Modelo" ${C.busy ? 'disabled' : ''}>${list.map(m => `<option value="${m.key}" ${m.key === C.key ? 'selected' : ''}>${esc(m.name)}${m.experimental ? ' · experimental' : ''}</option>`).join('')}</select>` : `<span>${esc(list[0].name)}${list[0].experimental ? ' · experimental' : ''}</span>`}
      ${C.msgs.length && !C.busy ? '<button class="link" data-a="new">Nova conversa</button>' : ''}<button class="link" data-a="models">Modelos</button></div>` : ''}</div>`;
}

function chatView() {
  const list = have();
  if (list.length) {
    if (!list.some(m => m.key === C.key)) C.key = (list.find(m => !m.experimental) || list[0]).key;
    const talk = C.msgs.map(m => m.role === 'user' ? `<div class="cs-msg user">${esc(m.content)}</div>` : `<div class="cs-reply"><div class="cs-avatar">${SPARK}</div><div class="cs-ans"><div class="cs-msg assistant${m.free ? ' free' : ''}">${m.content ? answer(m) : '<span class="cs-dots" aria-label="Preparando a resposta"><i></i><i></i><i></i></span>'}</div>${m.done ? stamp(m) : ''}</div></div>`).join('');
    const manage = C.models ? `<div class="cs-card"><b>Modelos instalados</b><div class="btnrow">${list.map(m => `<button class="btn small" data-remove="${m.key}">Remover ${esc(m.name)}</button>`).join('')}</div></div>${installBox()}` : C.d.chat.installing ? installBox() : '';
    return `${C.msgs.length ? `<div class="cs-chat">${talk}</div>` : hero(true)}${manage}${composer(free() ? 'Pergunte sobre PC, Windows ou jogos…' : 'Pergunte sobre o seu PC…', 'Enviar')}`;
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
  if (C.d.report?.at !== C.at) { C.at = C.d.report?.at; C.chats = { pc: [], free: C.chats.free }; C.msgs = C.chats[C.mode]; C.hits = null; C.focus = null; }   // diagnostico novo, conversa nova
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
  const reply = { role: 'assistant', content: '', free: free() }, history = [...C.msgs, { role: 'user', content: q }];
  C.msgs = [...history, reply]; C.busy = true; draw('end');
  const r = await window.api.cs.ask({ key: C.key, free: free(), messages: history.map(({ role, content }) => ({ role, content })) }); C.busy = false;
  if (!C.msgs.includes(reply)) return draw();
  if (r.error || !r.text) { C.msgs = C.msgs.slice(0, -2); C.q = q; C.error = r.error || ''; } else Object.assign(reply, { content: r.text + (r.stopped ? '\n\n(interrompido)' : ''), sources: r.sources, risky: r.risky, done: true });
  C.chats[C.mode] = C.msgs;
  draw(C.msgs.length > 2 ? 'end' : undefined);
}

window.api.cs.onToken(t => {
  const m = C.msgs.at(-1); if (!C.busy || m?.role !== 'assistant') return;
  m.content += t;
  const box = root?.isConnected && [...root.querySelectorAll('.cs-msg.assistant')].at(-1), page = pageEl(); if (!box || !page) return;
  const follow = page.scrollHeight - page.scrollTop - page.clientHeight < 80;   // so acompanha quem esta no fim
  box.innerHTML = answer(m); if (follow) page.scrollTop = page.scrollHeight;
});
window.api.cs.onProgress(p => { C.pct = Math.floor(p.done / p.total * 100); const t = root && $('#cs-pct', root), i = root && $('#cs-prog', root); if (t) t.textContent = `${C.pct}%`; if (i) i.style.width = `${C.pct}%`; });

Pages.consult = {
  title: 'Consultor', icon: 'diag', state: C,
  render(r) {
    root = r;
    r.innerHTML = '<div class="cs-wrap" id="cs-body"><div class="muted-note">Lendo o diagnóstico…</div></div>';
    r.addEventListener('submit', e => { e.preventDefault(); send($('#cs-q', r).value); });
    r.addEventListener('input', e => { if (e.target.id === 'cs-q') C.q = e.target.value; });
    r.addEventListener('change', e => { if (e.target.id === 'cs-model') { C.key = e.target.value; C.msgs = []; C.chats = { pc: [], free: [] }; draw(); } });
    r.addEventListener('click', async e => {
      const b = e.target.closest('button'); if (!b) return;
      const { a, fix, install, remove, say, view, cite, explain, mode } = b.dataset;
      if (mode) {
        if (mode === C.mode) return;
        if (mode === 'free' && !agreed()) {
          if (!(await confirmModal('Ativar a Conversa livre?', '<p>Neste modo a IA responde com o que aprendeu, <b>sem ler o seu PC e sem conferir nada</b>. Ela pode inventar com muita confiança e não conhece novidades recentes.</p><p>Não siga instruções que mexam em proteções, registro ou voltagem sem confirmar em uma fonte confiável.</p>', 'Entendi, ativar'))) return;
          try { localStorage.setItem('cs-free', '1'); } catch {}
        }
        C.chats[C.mode] = C.msgs; C.mode = mode; C.msgs = C.chats[mode]; C.error = ''; return draw('top');
      }
      if (say) return send(say);
      if (view) { C.view = view; C.focus = null; return draw('top'); }
      if (cite && !/^[PB]/.test(cite)) { const src = C.msgs.flatMap(m => m.sources || []).find(x => x.tag === cite); if (src) go(src.go[0], src.go[1] ? { focus: src.go[1] } : undefined); return; }
      if (cite) { C.view = 'list'; C.focus = cite; draw('top'); return $(`.cs-item[data-tag="${cite}"]`, r)?.scrollIntoView({ block: 'center' }); }
      if (explain) { const i = items().find(x => x.tag === explain); C.chats[C.mode] = C.msgs; C.mode = 'pc'; C.msgs = C.chats.pc; return send(`Explique a pendência ${i.tag} (${i.title}) e o que eu devo fazer.`); }
      if (fix) { const f = items().find(i => i.tag === fix).fix; return f.type === 'nav' ? go(f.page) : f.type === 'tweak' ? go('tweaks', { focus: f.id }) : window.api.openSettings(f.uri); }
      if (install) { C.error = ''; C.pct = 0; C.d.chat.installing = install; draw(); const res = await window.api.cs.install(install); C.error = res.error || ''; return refresh(); }
      if (remove) { if (await confirmModal('Remover modelo?', '<p>Apaga o arquivo baixado. Para usar de novo será preciso baixar outra vez.</p>', 'Remover')) { await window.api.cs.remove(remove); C.msgs = []; C.chats = { pc: [], free: [] }; refresh(); } return; }
      if (a === 'diag') go('diag', { auto: true });
      else if (a === 'home') go('home');
      else if (a === 'models') { C.models = !C.models; draw('end'); }
      else if (a === 'cancel') window.api.cs.cancel();
      else if (a === 'stop') window.api.cs.stop();
      else if (a === 'new') { C.msgs = []; C.chats[C.mode] = C.msgs; C.error = ''; draw('top'); }
    });
    if (C.d) draw();
    refresh();
  },
  destroy() { root = null; },
};
})();
