(() => {
const ST = { ok: ['r-baixo', 'Saudável'], warn: ['r-exp', 'Problema'], critical: ['r-alto', 'Crítico'], unknown: ['ev-none', 'Inconclusivo'] };
const ITEMS = [['dism', 'Imagem do Windows (DISM)', 'Confere se o repositório de componentes do Windows está íntegro.'], ['sfc', 'Arquivos protegidos (SFC)', 'Compara os arquivos do sistema com as cópias originais, sem corrigir nada.'], ['chkdsk', 'Sistema de arquivos (CHKDSK)', 'Varre o disco do Windows em busca de erros, com o PC em uso.']];
const W = { res: {}, running: null, mode: null, repairing: null, t0: 0, last: null, note: null };
let root, timer;

const anyBad = () => Object.values(W.res).some(r => r.status === 'warn' || r.status === 'critical');
const fmtSec = s => (s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`);

function paint() {
  if (!root?.isConnected) return;
  const busy = !!(W.running || W.repairing), elapsed = Math.round((Date.now() - W.t0) / 1000);
  $('#wh-list', root).innerHTML = ITEMS.map(([id, name, desc]) => {
    const r = W.res[id], run = W.running === id, queued = W.mode === 'full' && W.running && !r && !run;
    return `<div class="wh-item ${r ? r.status : ''}"><div class="wh-ic">${run ? '<i class="wh-spin"></i>' : r ? '' : '–'}</div><div class="wh-t"><b>${esc(name)}</b><span>${esc(r ? r.text : run ? `Verificando… ${fmtSec(elapsed)}` : queued ? 'Na fila…' : desc)}</span></div>${r ? `<span class="badge ${ST[r.status][0]}">${ST[r.status][1]}</span><small>${r.seconds}s</small>` : ''}</div>`;
  }).join('');
  $('#wh-quick', root).disabled = busy; $('#wh-full', root).disabled = busy; $('#wh-cancel', root).hidden = !busy;
  const bad = anyBad();
  $('#wh-repair', root).innerHTML = `<div class="grid2">
    <div class="panel inner"><h3>1 · Reparar a imagem do Windows</h3><p class="s">Executa <code>DISM /RestoreHealth</code>: baixa do Windows Update o que estiver corrompido. Leva de 5 a 30 min e precisa de internet.</p><div class="btnrow"><button class="btn small" id="wh-r-image" ${busy || !bad ? 'disabled' : ''}>Reparar imagem</button></div></div>
    <div class="panel inner"><h3>2 · Reparar arquivos protegidos</h3><p class="s">Executa <code>sfc /scannow</code> e substitui arquivos do sistema corrompidos. Faça depois do passo 1. Leva de 5 a 15 min.</p><div class="btnrow"><button class="btn small" id="wh-r-files" ${busy || !bad ? 'disabled' : ''}>Reparar arquivos</button></div></div></div>
    ${!bad ? '<p class="s" style="margin-top:8px">Os reparos só são liberados depois que uma verificação encontrar um problema.</p>' : ''}
    ${W.note ? `<div class="notice ${W.note.ok ? '' : 'err'}" style="margin-top:10px"><b>${esc(W.note.title)}:</b> ${esc(W.note.text)}${W.note.needIso ? '<div class="btnrow"><button class="btn small" id="wh-r-iso">Reparar usando uma ISO do Windows…</button></div><p class="s">Baixe a ISO oficial no site da Microsoft (mesma versão e idioma do seu Windows). O app monta a ISO, usa o install.wim como fonte e desmonta no fim.</p>' : ''}</div>` : ''}`;
  $('#wh-r-iso', root)?.addEventListener('click', repairIso); $('#wh-r-image', root)?.addEventListener('click', () => repair('image')); $('#wh-r-files', root)?.addEventListener('click', () => repair('files'));
}

async function verify(mode) {
  if (!S.admin) return toast('Execute como administrador para verificar a saúde do Windows.');
  W.res = {}; W.mode = mode; W.note = null; W.t0 = Date.now(); W.running = 'dism'; paint();
  Progress.open({ title: mode === 'full' ? 'Verificação completa do Windows' : 'Verificação rápida do Windows', total: mode === 'full' ? 3 : 1, unit: 'Etapas', onCancel: () => window.api.wh.cancel() });
  const r = await window.api.wh.verify({ mode });
  W.running = null; W.mode = null;
  if (r.error) Progress.finish({ ok: false, title: 'Não foi possível verificar', text: r.error });
  else if (r.cancelled) Progress.finish({ ok: false, title: 'Verificação cancelada', text: `${r.results.length} etapa(s) concluída(s) antes de cancelar.` });
  else { const bad = r.results.filter(x => x.status === 'warn' || x.status === 'critical'); Progress.finish({ ok: !bad.length, title: 'Verificação concluída', text: bad.length ? `${bad.length} etapa(s) com problema: veja os detalhes e os reparos.` : 'Nenhum problema encontrado.', rows: bad.map(x => ({ text: x.name, detail: x.text })) }); }
  paint();
}

async function repair(which, iso) {
  const names = { image: 'DISM /RestoreHealth', files: 'sfc /scannow', iso: 'DISM /RestoreHealth com a ISO' };
  if (!(await confirmModal('Iniciar reparo?', `<p>Vai executar <b>${names[which]}</b> no Windows${iso ? `, usando <code>${esc(iso)}</code> como fonte` : ''}.</p><p>É uma alteração no sistema: demora vários minutos, não pode ser desfeita por este app e o PC pode ficar mais lento durante o processo. O reparo só substitui arquivos do Windows que estiverem corrompidos.</p><p class="s">Não desligue o PC durante a operação. Tudo fica registrado nos logs.</p>`, 'Iniciar reparo'))) return;
  W.repairing = which; W.t0 = Date.now(); W.note = null; paint();
  Progress.open({ title: `Reparando: ${names[which]}`, unit: 'Etapas', onCancel: () => window.api.wh.cancel() });
  const r = await window.api.wh.repair({ which, iso });
  W.repairing = null;
  W.note = r.error ? { ok: false, title: 'Falha', text: r.error } : { ok: r.ok, title: names[which], text: `${r.text} (${fmtSec(r.seconds)}). ${r.ok ? 'Rode a verificação de novo para confirmar.' : ''}`, needIso: r.needIso };
  Progress.finish({ ok: !!r.ok, title: r.ok ? 'Reparo concluído' : r.cancelled ? 'Reparo cancelado' : 'O reparo não foi concluído', text: r.error || r.text, rows: r.ok ? [] : [{ text: names[which], detail: r.error || r.text }] });
  paint();
}

async function repairIso() { const f = await window.api.wh.pickIso(); if (f) repair('iso', f); }

window.api.wh.onEvent(ev => {
  if (ev.type === 'start') { W.running = ev.id; if (Progress.active()) Progress.set({ label: ev.label, sub: ev.total > 1 ? `Etapa ${ev.index + 1} de ${ev.total}` : '', total: ev.total, done: ev.index, pct: ev.pct ?? null, restartClock: true }); }
  if (ev.type === 'progress' && Progress.active()) Progress.set({ pct: ev.pct, label: ev.label, sub: ev.stagePct != null ? `Etapa atual: ${Math.floor(ev.stagePct)}%` : undefined });
  if (ev.type === 'done' && ev.status) { W.res[ev.id] = ev; Progress.log(ev.name, ev.status === 'ok' || ev.status === 'unknown', ev.status === 'ok' ? '' : ev.text); Progress.set({ done: Object.keys(W.res).length }); }
  if (root?.isConnected) paint();
});

Pages.winhealth = {
  title: 'Saúde do Windows', icon: 'heart',
  render(r) {
    root = r;
    r.innerHTML = `<div class="nw"><div class="page-head"><h1>Saúde do Windows</h1><span class="sub-note">Verificar não altera nada; o reparo é separado e pede confirmação</span>
        <button class="btn ghost small" id="wh-cancel" hidden>Cancelar</button><button class="btn small" id="wh-quick">Verificação rápida</button><button class="btn primary" id="wh-full">Verificação completa</button></div>
      <div class="panel"><div class="panel-h"><h3>Verificações</h3><span>rápida ≈ 30 s (só o DISM) · completa ≈ 10–30 min</span></div><div id="wh-list" class="wh-list"></div></div>
      <div class="panel" style="margin-top:14px"><div class="panel-h"><h3>Reparos</h3><span>use somente se uma verificação apontou problema</span></div><div id="wh-repair"></div></div></div>`;
    $('#wh-quick', r).onclick = () => verify('quick'); $('#wh-full', r).onclick = () => verify('full'); $('#wh-cancel', r).onclick = () => window.api.wh.cancel();
    paint(); timer = setInterval(() => (W.running || W.repairing) && paint(), 1000);
  },
  destroy() { clearInterval(timer); root = null; },
};
})();
