(() => {
// Check-up completo: analisar → conferir o plano → corrigir → comparar. Nada muda sem o clique em "Corrigir".
const C = { stage: 'idle', st: null, mode: 'quick', steps: [], note: '', plan: null, sel: new Set(), restore: true, result: null, error: '', open: new Set(['safe']), ai: {}, writing: null };
let root;
const SECTIONS = [
  ['safe', 'Recomendado', 'Baixo risco, ganho comprovado e dá para desfazer: já vem marcado.'],
  ['tweaks', 'Ajustes que você decide', 'Podem mudar o jeito de usar o PC ou pedem cuidado.'],
  ['clean', 'Limpeza', 'Apagar não tem volta. Só entram arquivos parados há mais de um dia.'],
  ['startup', 'Inicialização do Windows', 'Dá para religar depois. Deixe ligado o que for antivírus, driver ou o que você usa sempre.'],
  ['bloat', 'Apps que vieram com o Windows', 'Remover não tem volta pelo Alchemy.'],
  ['apps', 'Atualizações de programas', 'Feitas pelo winget; não dá para voltar à versão anterior por aqui.'],
  ['repair', 'Reparo do Windows', 'Demorado; não feche o app.'],
];
const UNDO = { previous: ['r-baixo', 'volta ao que era'], default: ['r-mod', 'reverte ao padrão'], none: ['r-alto', 'sem volta'] };
const SEV = { critical: ['r-alto', 'Crítico'], warn: ['r-exp', 'Atenção'], info: ['applied', 'Vale saber'] };
const VERDICT = { same: ['', 'praticamente igual'], better: ['up', 'melhorou'], worse: ['down', 'piorou'] };
const FIX = { open: 'Abrir no Windows', nav: 'Abrir a tela' };
const num = v => Number(v).toLocaleString('pt-BR');

// texto da IA: um de cada vez; o plano e o resultado ficam ao lado dos números escritos pelo app
const aiId = (what, key) => (what === 'item' ? `item:${key}` : what);
const aiText = a => `${a.text ? mdLite(a.text, new Set(), false) : '<span class="cs-dots" aria-label="Escrevendo"><i></i><i></i><i></i></span>'}${a.risky ? '<div class="cs-risk">Atenção: este texto fala em mexer em proteção, registro ou voltagem. Não siga sem confirmar em fonte confiável.</div>' : ''}${a.error ? `<div class="notice err">${esc(a.error)}</div>` : ''}`;
function aiCard(what) {
  const a = C.ai[what], model = C.st?.model;
  if (!model) return `<div class="panel cu-ai"><div class="panel-h"><h3>Relatório da IA</h3></div><p class="s">Instale um modelo na tela IA para receber o relatório em linguagem simples. O check-up funciona normalmente sem ele.</p><div class="btnrow"><button class="btn small" data-a="ia">Abrir a tela IA</button></div></div>`;
  return `<div class="panel cu-ai"><div class="panel-h"><h3>Relatório da IA</h3><span>${esc(model.name)}${model.experimental ? ' · experimental' : ''} · roda no seu PC</span></div>
    <div id="cu-ai-${what}">${a ? aiText(a) : ''}</div>
    <p class="s">A IA pode errar: os números e a lista desta tela são os do app.</p>
    <div class="btnrow">${C.writing === what ? '<button class="btn small" data-a="ai-stop">Parar</button>' : `<button class="btn small${a?.text ? ' ghost' : ' primary'}" data-ai-write="${what}">${a?.text ? 'Escrever de novo' : 'Escrever relatório'}</button>`}${a?.text && !C.writing ? '<button class="btn small" data-a="chat">Conversar sobre isto</button>' : ''}</div></div>`;
}
async function write(what, key) {
  if (C.writing) return toast('A IA está escrevendo. Aguarde ou clique em Parar.');
  const id = aiId(what, key), a = C.ai[id] = { text: '' };
  C.writing = id; paint();
  const r = await window.api.cu.ai({ what, key });
  C.writing = null;
  Object.assign(a, r.error ? { error: r.error } : { text: r.text || a.text, risky: r.risky });
  paint();
}

const manualList = list => (list.length ? `<div class="panel cu-manual"><div class="panel-h"><h3>Só com você</h3><span>o app não faz isto sozinho</span></div>${list.map((m, i) => `<div class="cu-m"><span class="badge ${SEV[m.sev][0]}">${SEV[m.sev][1]}</span><div><b>${esc(m.title)}</b><p>${esc(m.why)}</p>${m.how ? `<p class="s">${esc(m.how)}</p>` : ''}</div>${m.action ? `<button class="btn small" data-manual="${i}">${FIX[m.action.type]}</button>` : ''}</div>`).join('')}</div>` : '');

function idle() {
  const s = C.st, last = s?.last;
  const mode = (k, title, time, text) => `<button class="panel cu-mode${C.mode === k ? ' on' : ''}" data-mode="${k}"><b>${title}</b><em>${time}</em><span>${text}</span></button>`;
  return `${C.error ? `<div class="notice err">${esc(C.error)}</div>` : ''}
    <div class="cu-modes">${mode('quick', 'Rápida', 'alguns minutos', 'Diagnóstico, inicialização, apps, arquivos temporários, atualizações, jogos e uma medição de desempenho.')}
      ${mode('full', 'Profunda', 'pode passar de 30 min', 'Tudo da rápida, mais a verificação completa dos arquivos do Windows e do disco e o teste de internet sob carga (usa franquia).')}</div>
    <button class="btn primary big cu-go" data-a="scan">Analisar o PC</button>
    <p class="s cu-center">A análise não altera nada. Depois você vê o plano e escolhe o que corrigir.</p>
    ${s && !s.admin ? '<div class="notice">Sem administrador dá para analisar, mas não corrigir.</div>' : ''}
    ${s?.plan ? `<div class="notice">Há um plano pronto desta sessão. <button class="link" data-a="plan">Ver o plano</button></div>` : ''}
    ${last ? `<div class="panel"><div class="panel-h"><h3>Último check-up</h3><span>${fmtWhen(last.at)}</span></div>
      <p>${last.results.filter(r => r.ok).length} item(ns) concluído(s)${last.results.some(r => !r.ok) ? `, ${last.results.filter(r => !r.ok).length} com falha` : ''}${last.compare ? ` · nota ${last.compare.score[0]} → ${last.compare.score[1]}` : ''}${last.freed ? ` · ${fmtBytes(last.freed)} liberados` : ''}</p>
      <div class="btnrow"><button class="btn small" data-a="result">Ver o resultado</button>${s.undoable ? `<button class="btn small" data-a="undo">Desfazer o que tem volta (${s.undoable})</button>` : ''}</div></div>` : ''}`;
}

function progress(title) {
  const done = C.steps.filter(s => s.state === 'done' || s.state === 'fail').length;
  return `<div class="panel"><div class="panel-h"><h3>${title}</h3><span>${done} de ${C.steps.length}</span></div>
    <div class="bar"><i style="width:${C.steps.length ? done / C.steps.length * 100 : 0}%;background:var(--gold)"></i></div>
    ${C.note ? `<p class="s">${esc(C.note)}</p>` : ''}
    <ul class="cu-steps">${C.steps.map(s => `<li class="${s.state || ''}"><i></i><span>${esc(s.label)}${s.pct != null && s.state === 'run' ? ` · ${Math.round(s.pct)}%` : ''}${s.msg ? `<small>${esc(s.msg)}</small>` : ''}</span></li>`).join('')}</ul>
    ${C.stage !== 'undoing' ? '<div class="btnrow"><button class="btn small" data-a="cancel">Parar</button></div>' : ''}</div>`;
}

function planView() {
  const p = C.plan, n = C.sel.size, irreversible = p.items.filter(i => C.sel.has(i.key) && i.undo === 'none').length;
  const section = ([id, title, hint]) => {
    const list = p.items.filter(i => i.section === id); if (!list.length) return '';
    const marked = list.filter(i => C.sel.has(i.key)).length, open = C.open.has(id);
    return `<div class="panel cu-sec"><button class="cu-sec-h" data-open="${id}" aria-expanded="${open}"><div><h3>${title}</h3><span>${hint}</span></div><b>${marked}/${list.length}</b><i>${open ? '▴' : '▾'}</i></button>
      ${open ? list.map(i => `<label class="cu-item"><input type="checkbox" data-key="${esc(i.key)}" ${C.sel.has(i.key) ? 'checked' : ''}><div><b>${esc(i.title)}</b><p>${esc(i.why)}</p></div><span class="cu-tags">${i.risk ? `<span class="badge">${esc(i.risk.toLowerCase())}</span>` : ''}<span class="badge ${UNDO[i.undo][0]}">${UNDO[i.undo][1]}</span>${C.st?.model ? `<button class="link" data-why="${esc(i.key)}">Por que isso?</button>` : ''}</span></label>${C.ai[`item:${i.key}`] ? `<div class="cu-why" id="cu-ai-item:${esc(i.key)}">${aiText(C.ai[`item:${i.key}`])}</div>` : ''}`).join('') : ''}</div>`;
  };
  return `<div class="cu-sum"><div><small>Nota atual</small><b>${p.score}</b></div><div><small>Pode ser corrigido aqui</small><b>${p.items.length}</b></div><div><small>Depende de você</small><b>${p.manual.length}</b></div></div>
    ${p.failed.length ? `<div class="notice">Não consegui verificar: ${p.failed.map(f => `${esc(f.label)} (${esc(f.error)})`).join('; ')}.</div>` : ''}
    ${aiCard('plan')}
    ${p.items.length ? SECTIONS.map(section).join('') : '<div class="panel"><h3>Nada para corrigir por aqui</h3><p>Não encontrei ajustes, limpeza ou atualizações que valham a pena agora.</p></div>'}
    ${manualList(p.manual)}
    ${p.items.length ? `<div class="cu-bar"><label class="check"><input type="checkbox" id="cu-restore" ${C.restore ? 'checked' : ''}> Criar ponto de restauração</label><span>${n} marcado(s)${irreversible ? ` · ${irreversible} sem volta` : ''}</span><button class="btn ghost" data-a="back">Voltar</button><button class="btn primary" data-a="fix" ${n && C.st?.admin ? '' : 'disabled'}>Corrigir ${n} item(ns)</button></div>` : '<div class="btnrow"><button class="btn" data-a="back">Voltar</button></div>'}`;
}

function resultView() {
  const r = C.result, c = r.compare, ok = r.results.filter(x => x.ok), bad = r.results.filter(x => !x.ok);
  const pair = (label, [a, b]) => `<div><small>${label}</small><b>${a} → ${b}</b></div>`;
  const list = (title, l, cls) => (l.length ? `<h4>${title}</h4><ul class="cu-res ${cls}">${l.map(x => `<li>${esc(x.title)}${x.msg ? ` <small>${esc(x.msg)}</small>` : ''}</li>`).join('')}</ul>` : '');
  return `${r.stopped ? '<div class="notice">O check-up foi interrompido: o que não aparece abaixo não foi feito.</div>' : ''}${r.notes.map(n => `<div class="notice">${esc(n)}</div>`).join('')}
    ${r.at === C.st?.last?.at ? aiCard('result') : ''}
    ${c ? `<div class="cu-sum">${pair('Nota', c.score)}${pair('Críticos', c.critical)}${pair('Alertas', c.warn)}<div><small>Espaço liberado</small><b>${r.freed ? fmtBytes(r.freed) : '—'}</b></div></div>` : ''}
    <div class="panel"><div class="panel-h"><h3>O que foi feito</h3><span>${fmtWhen(r.at)}</span></div>${list(`Concluído (${ok.length})`, ok, 'ok')}${list(`Falhou (${bad.length})`, bad, 'bad')}
      ${c ? `${list(`Pendências resolvidas (${c.resolved.length})`, c.resolved, 'ok')}${list(`Pendências novas (${c.added.length})`, c.added, 'bad')}` : ''}
      <p class="s">Alguns ajustes e reparos só valem depois de reiniciar o PC.</p></div>
    ${c?.bench.length ? `<div class="panel"><div class="panel-h"><h3>Desempenho antes e depois</h3><span>micro-testes</span></div><table class="tbl"><thead><tr><th>Medida</th><th>Antes</th><th>Depois</th><th>Leitura</th></tr></thead><tbody>${c.bench.map(b => `<tr><td>${b.label}</td><td>${num(b.before)} ${b.unit}</td><td>${num(b.after)} ${b.unit}</td><td><span class="delta ${VERDICT[b.verdict][0]}">${VERDICT[b.verdict][1]}${b.verdict === 'same' ? '' : ` (${Math.abs(b.pct)}%)`}</span></td></tr>`).join('')}</tbody></table><p class="s">Diferenças abaixo de 3% contam como iguais. Uma medição só não prova o efeito de um ajuste: ela varia com o que está aberto.</p></div>` : ''}
    ${manualList(r.manual || [])}
    <div class="btnrow"><button class="btn primary" data-a="back">Concluir</button>${C.st?.undoable ? `<button class="btn" data-a="undo">Desfazer o que tem volta (${C.st.undoable})</button>` : ''}</div>`;
}

function paint() {
  if (!root?.isConnected) return;
  const body = $('#cu-body', root);
  body.innerHTML = C.stage === 'scanning' ? progress('Analisando o PC') : C.stage === 'running' ? progress('Corrigindo') : C.stage === 'undoing' ? progress('Desfazendo')
    : C.stage === 'plan' && C.plan ? planView() : C.stage === 'result' && C.result ? resultView() : idle();
}
const to = stage => { C.stage = stage; paint(); const page = root?.isConnected && root; if (page) page.scrollTop = 0; };
async function refresh() { C.st = await window.api.cu.state(); paint(); }
const busy = () => ['scanning', 'running', 'undoing'].includes(C.stage);

async function scan() {
  C.error = ''; C.steps = []; C.note = ''; C.plan = null; to('scanning');
  const r = await window.api.cu.scan(C.mode);
  C.st = await window.api.cu.state(); railScore();
  if (r.error || r.cancelled) { C.error = r.error || 'Análise interrompida.'; return to('idle'); }
  showPlan(r, true);
}
function showPlan(p, fresh) {
  C.plan = p; C.sel = new Set(p.items.filter(i => i.checked).map(i => i.key)); C.open = new Set(['safe']);
  if (fresh) C.ai = {};
  to('plan');
  if (fresh && C.st?.model && !C.writing) write('plan');   // análise nova: o relatório já começa a ser escrito
}

async function fix() {
  const chosen = C.plan.items.filter(i => C.sel.has(i.key)); if (!chosen.length) return;
  const gone = chosen.filter(i => i.undo === 'none');
  const html = `<p>${chosen.length} item(ns) serão executados${C.restore ? ', depois de criar um ponto de restauração' : ''}.</p>${gone.length ? `<p><b>Sem volta:</b></p><ul>${gone.map(i => `<li>${esc(i.title)}</li>`).join('')}</ul>` : ''}`;
  if (!(await confirmModal('Corrigir agora?', html, 'Corrigir'))) return;
  C.steps = []; C.note = ''; to('running');
  const r = await window.api.cu.run({ keys: chosen.map(i => i.key), restorePoint: C.restore });
  if (r.applied) S.applied = r.applied;
  C.st = await window.api.cu.state(); railScore();
  if (r.error) { toast(r.error); return to('plan'); }
  C.result = r; C.plan = null; C.ai = {}; to('result');
  if (C.st?.model && !C.writing) write('result');
}

async function undo() {
  if (!(await confirmModal('Desfazer o check-up?', '<p>Reverte os ajustes e religa os programas de inicialização do último check-up. Limpeza, apps removidos, atualizações e reparos não voltam.</p>', 'Desfazer'))) return;
  C.steps = []; C.note = ''; to('undoing');
  const r = await window.api.cu.undo();
  if (r.applied) S.applied = r.applied;
  C.st = await window.api.cu.state();
  toast(r.error || (r.fail ? `${r.ok} desfeito(s), ${r.fail} com falha. Tente de novo ou veja os Logs.` : `${r.ok} item(ns) desfeito(s). Reinicie o PC se algum ajuste pedir.`));
  to('idle');
}

window.api.cu.onEvent(ev => {
  if (ev.type === 'token') {   // o texto chega aos poucos: atualiza só a caixa dele
    const id = aiId(ev.what, ev.key), a = C.ai[id]; if (!a || C.writing !== id) return;
    a.text += ev.t; const box = root?.isConnected && document.getElementById(`cu-ai-${id}`); if (box) box.innerHTML = aiText(a);
    return;
  }
  if (!busy()) return;
  if (ev.type === 'steps') C.steps = ev.steps;
  else if (ev.type === 'stage') C.note = ev.label;
  else if (ev.type === 'diag') C.note = 'Diagnóstico em andamento…';
  else { const s = C.steps.find(x => x.id === (ev.key || ev.id)); if (!s) return; if (ev.type === 'sub') s.pct = ev.pct; else { s.state = ev.state; s.msg = ev.error || ev.msg || ''; C.note = ''; } }
  paint();
});

function click(e) {
  const t = e.target.closest('button'); if (!t) return;
  const { a, mode, open, manual, why, aiWrite } = t.dataset;
  if (why) { e.preventDefault(); return write('item', why); }
  if (aiWrite) return write(aiWrite);
  if (a === 'ai-stop') return window.api.cu.aiStop();
  if (a === 'ia') return go('consult');
  if (a === 'chat') return go('consult', { ask: 'Explique o meu último check-up: o que eu devo fazer primeiro?' });
  if (mode) { C.mode = mode; return paint(); }
  if (open) { C.open.has(open) ? C.open.delete(open) : C.open.add(open); return paint(); }
  if (manual != null) { const m = (C.stage === 'plan' ? C.plan : C.result).manual[+manual], f = m.action; return f.type === 'nav' ? go(f.page, f.letter ? { letter: f.letter } : undefined) : window.api.openSettings(f.uri); }
  if (a === 'scan') scan(); else if (a === 'fix') fix(); else if (a === 'undo') undo(); else if (a === 'back') { C.error = ''; to('idle'); refresh(); }
  else if (a === 'plan') showPlan(C.st.plan); else if (a === 'result') { C.result = C.st.last; to('result'); }
  else if (a === 'cancel') { window.api.cu.cancel(); C.note = 'Parando depois da etapa atual…'; paint(); }
}

Pages.checkup = {
  title: 'Corrigir para mim', icon: 'diag', state: C,
  render(r) {
    root = r;
    r.innerHTML = '<div class="nw cu"><div class="page-head"><h1>Corrigir para mim</h1><span class="sub-note">Analisa o PC inteiro, mostra o plano e corrige o que você marcar</span></div><div id="cu-body"></div></div>';
    r.addEventListener('click', click);
    r.addEventListener('change', e => {
      if (e.target.id === 'cu-restore') C.restore = e.target.checked;
      else if (e.target.dataset.key) { e.target.checked ? C.sel.add(e.target.dataset.key) : C.sel.delete(e.target.dataset.key); paint(); }
    });
    paint(); refresh();
  },
  destroy() { root = null; },
};
})();
