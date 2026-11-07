(() => {
const P = { mode: 'home', snap: null, selApps: new Set(), selTw: new Set(), gm: true, plan: null, profile: null, off: new Set(), done: new Set(), pend: null, drv: null, bk: null, bkDone: new Set(), report: null, before: null, busy: false };
let root;
const RISK = { 'BAIXO': 'r-baixo', 'MODERADO': 'r-mod', 'ALTO RISCO': 'r-alto', 'EXPERIMENTAL': 'r-exp' };
const sw = on => `<span class="switch${on ? ' on' : ''}" role="switch"></span>`;

function paint() {
  if (!root?.isConnected) return;
  const box = $('#st-body', root);
  if (P.mode === 'home') box.innerHTML = (P.pend ? `<div class="panel st-resume"><h3>Plano em andamento</h3><p class="s">Um plano foi interrompido (reinício ou falha): faltam ${remaining(P.pend)} item(ns). Itens já feitos não se repetem.</p><div class="btnrow"><button class="btn primary" id="st-resume">Continuar o plano</button><button class="btn ghost" id="st-discard">Descartar</button></div></div>` : '') + `<div class="st-two" style="${P.pend ? 'margin-top:14px' : ''}">
    <div class="panel st-card"><h2>Antes de formatar</h2><p>Salva num arquivo <b>.alchemy</b> o que você usa hoje: tweaks aplicados, apps instalados (winget) e a configuração do Modo Jogo. Guarde o arquivo no pendrive ou na nuvem.</p>
      <div class="btnrow"><button class="btn primary" id="st-export">Criar meu perfil…</button><button class="btn" id="st-backup">Checklist de backup</button></div></div>
    <div class="panel st-card"><h2>Depois de formatar</h2><p>Abra o arquivo <b>.alchemy</b>. O app monta um plano — nada é aplicado até você revisar e confirmar — e já tira o que não faz sentido para o hardware do PC novo.</p>
      <button class="btn" id="st-import">Abrir um perfil…</button></div></div>
    <p class="s" style="margin-top:12px">O perfil não leva senhas, chaves nem arquivos pessoais. Ativação do Windows, contas (Steam, navegador) e drivers de vídeo continuam por sua conta.</p>`;
  else if (P.mode === 'backup') {
    const b = P.bk, gb = n => n >= 2 ** 30 ? (n / 2 ** 30).toFixed(1) + ' GB' : Math.max(1, Math.round(n / 2 ** 20)) + ' MB', groups = [...new Set((b?.items || []).map(i => i.group))];
    const row = i => `<div class="st-row${P.bkDone.has(i.id) ? ' applied' : ''}" data-bk="${esc(i.id)}">${sw(P.bkDone.has(i.id))}<span><b>${esc(i.label)}</b> <em>${i.bytes != null ? `${i.partial ? '≥ ' : ''}${gb(i.bytes)} · ${i.files} arquivo(s)` : ''}${i.note ? (i.bytes != null ? ' — ' : '') + esc(i.note) : ''}</em></span>${i.path ? `<button class="btn small st-open" data-path="${esc(i.path)}">Abrir local</button>` : ''}</div>`;
    box.innerHTML = !b ? '<div class="muted-note" style="padding:24px">Medindo suas pastas… (cerca de 15 segundos; nada é copiado ou alterado)</div>' : `
      <div class="panel"><div class="panel-h"><h3>Checklist de backup</h3><span>${P.bkDone.size} de ${b.items.length + b.extra.length} confirmados</span></div><p class="s">Marque o que você já copiou para um disco externo ou para a nuvem. O app só <b>mede e avisa</b>: não copia, não move e não exporta nada. Os tamanhos ajudam a escolher o pendrive.</p></div>
      ${groups.map(g => `<div class="panel" style="margin-top:12px"><div class="panel-h"><h3>${esc(g)}</h3></div>${b.items.filter(i => i.group === g).map(row).join('')}</div>`).join('')}
      <div class="panel" style="margin-top:12px"><div class="panel-h"><h3>Sistema</h3></div>${b.extra.map(row).join('')}</div>
      <div class="panel" style="margin-top:12px"><div class="panel-h"><h3>Discos</h3><span>dados em outros discos continuam lá se você formatar só o C:</span></div>${b.drives.map(d => `<div class="st-row st-static"><span><b>${esc(d.letter)}</b>${d.sys ? ' <span class="badge r-mod">sistema — será apagado</span>' : ''} <em>${gb(d.size - d.free)} usados de ${gb(d.size)} · ${gb(d.free)} livres</em></span></div>`).join('')}</div>
      <div class="btnrow" style="margin-top:12px"><button class="btn ghost" id="st-back">Voltar</button></div>`;
  }
  else if (P.mode === 'export') box.innerHTML = !P.snap ? '<div class="muted-note" style="padding:24px">Lendo seus apps e tweaks… (o winget pode levar alguns segundos)</div>' : `
    <div class="panel"><div class="panel-h"><h3>Tweaks aplicados pelo Alchemy (${P.snap.tweaks.length})</h3><span>${P.snap.tweaks.map(id => `#${id}`).join(' ') || 'nenhum'}</span></div></div>
    <div class="panel" style="margin-top:12px"><div class="panel-h"><h3>Modo Jogo</h3><span>${P.snap.gamemode.games.length} jogo(s) seus · ${P.snap.gamemode.reduce.length} apps de segundo plano</span></div>
      <div class="st-row" data-k="gm">${sw(P.gm)}<b>Incluir a configuração do Modo Jogo</b></div></div>
    <div class="panel" style="margin-top:12px"><div class="panel-h"><h3>Apps instalados (${P.selApps.size} de ${P.snap.apps.length} marcados)</h3><span><button class="btn ghost small" id="st-all">Todos</button> <button class="btn ghost small" id="st-none">Nenhum</button></span></div>
      ${P.snap.appsError ? `<div class="notice err">${esc(P.snap.appsError)}</div>` : ''}<div class="st-list">${P.snap.apps.map(id => `<div class="st-row" data-app="${esc(id)}">${sw(P.selApps.has(id))}<span>${esc(id)}</span></div>`).join('')}</div></div>
    <div class="btnrow" style="margin-top:12px"><button class="btn primary" id="st-save">Salvar perfil…</button><button class="btn ghost" id="st-back">Voltar</button></div>`;
  else {
    const pl = P.plan, from = pl.from;
    box.innerHTML = `<div class="panel"><div class="panel-h"><h3>Plano de configuração</h3><span>${from ? esc([from.model, from.cpu, from.gpu].filter(Boolean).join(' · ')) : ''}</span></div>
      ${pl.notes.map(n => `<p class="s">${esc(n)}</p>`).join('')}<p class="s">Revise: desmarque o que não quiser. Nada foi aplicado ainda.</p></div>
      ${pl.steps.map(st => `<div class="panel" style="margin-top:12px"><div class="panel-h"><h3>${esc(st.label)}</h3><span>${st.items.filter(i => !P.off.has(st.id + ':' + i.id) && !P.done.has(st.id + ':' + i.id)).length} a fazer · ${st.items.filter(i => P.done.has(st.id + ':' + i.id)).length} feito(s)</span></div>
        <div class="st-list">${st.items.map(i => { const k = st.id + ':' + i.id, dn = P.done.has(k), on = !P.off.has(k) && !dn;
          return `<div class="st-row${dn ? ' applied' : i.state ? ' ' + i.state : ''}" data-k="${esc(k)}">${sw(on)}<span><b>${esc(i.nome)}</b>${i.risk ? ` <span class="badge ${RISK[i.risk] || ''}">${esc(i.risk)}</span>` : ''}${dn ? '<em> — feito</em>' : i.why ? `<em> — ${esc(i.why)}</em>` : ''}</span></div>`; }).join('')}</div></div>`).join('')}
      ${P.drv?.length ? `<div class="panel" style="margin-top:12px"><div class="panel-h"><h3>Drivers (links oficiais)</h3><span>o app não baixa nem instala drivers</span></div>${P.drv.map(d => `<div class="st-row st-link" data-url="${esc(d.url)}"><span><b>${esc(d.nome)}</b><em> — ${esc(d.why)}</em></span><button class="btn small">Abrir página oficial</button></div>`).join('')}</div>` : ''}
      ${reportHtml()}
      <div class="btnrow" style="margin-top:12px"><button class="btn primary" id="st-apply" ${P.busy || !S.admin ? 'disabled' : ''}>Aplicar plano</button><button class="btn ghost" id="st-back">Voltar</button>${S.admin ? '' : '<span class="s">Precisa de administrador.</span>'}</div>`;
  }
  const on = (id, f) => { const b = $(id, root); if (b) b.onclick = f; };
  on('#st-backup', startBackup); on('#st-pm', () => go('game')); on('#st-resume', resume); on('#st-discard', discard); on('#st-export', startExport); on('#st-import', openProfile); on('#st-back', () => { P.mode = 'home'; paint(); }); on('#st-save', save); on('#st-apply', apply);
  on('#st-all', () => { P.selApps = new Set(P.snap.apps); paint(); }); on('#st-none', () => { P.selApps.clear(); paint(); });
  root.querySelectorAll('.st-open').forEach(b => (b.onclick = e => { e.stopPropagation(); window.api.setup.openPath(b.dataset.path); }));
  root.querySelectorAll('[data-bk]').forEach(r => (r.onclick = () => { P.bkDone.has(r.dataset.bk) ? P.bkDone.delete(r.dataset.bk) : P.bkDone.add(r.dataset.bk); const y = $('#page')?.scrollTop; paint(); if (y != null) $('#page').scrollTop = y; }));
  root.querySelectorAll('.st-link').forEach(r => (r.onclick = () => window.api.setup.openLink(r.dataset.url)));
  root.querySelectorAll('.st-row:not(.st-link):not(.st-static):not([data-bk])').forEach(r => (r.onclick = () => {
    if (r.dataset.app) P.selApps.has(r.dataset.app) ? P.selApps.delete(r.dataset.app) : P.selApps.add(r.dataset.app);
    else if (r.dataset.k === 'gm') P.gm = !P.gm;
    else P.off.has(r.dataset.k) ? P.off.delete(r.dataset.k) : P.off.add(r.dataset.k);
    const y = $('#page')?.scrollTop; paint(); if (y != null) $('#page').scrollTop = y;
  }));
}

async function startBackup() { P.mode = 'backup'; P.bk = null; paint(); P.bk = await window.api.setup.backup(); paint(); }
async function startExport() { P.mode = 'export'; P.snap = null; paint(); P.snap = await window.api.setup.snapshot(); P.selApps = new Set(P.snap.apps); P.gm = true; paint(); }

async function save() {
  const r = await window.api.setup.save({ tweaks: P.snap.tweaks, apps: [...P.selApps], gamemode: P.gm ? P.snap.gamemode : null, machine: P.snap.machine });
  if (r.canceled) return; toast(`Perfil salvo: ${r.tweaks} tweaks, ${r.apps} apps`); P.mode = 'home'; paint();
}

async function openProfile() {
  const r = await window.api.setup.open();
  if (r.canceled) return; if (!r.ok) return toast(r.error);
  Object.assign(P, { profile: r.profile, plan: r.plan, done: new Set(), off: new Set(r.plan.steps.flatMap(s => s.items.filter(i => i.on === false).map(i => s.id + ':' + i.id))), mode: 'plan' }); paint();
  window.api.setup.drivers().then(d => { P.drv = d; paint(); });
}

const snapshot = () => ({ profile: P.profile, plan: P.plan, off: [...P.off], done: [...P.done] });
const remaining = p => p.plan.steps.reduce((n, s) => n + s.items.filter(i => !p.off.includes(s.id + ':' + i.id) && !p.done.includes(s.id + ':' + i.id)).length, 0);
const savePending = () => window.api.setup.pendingSave({ ...snapshot(), before: P.before });
const brief = r => ({ overall: r.overall, areas: r.areas.map(a => ({ name: a.name, score: a.score })) });
const dlt = n => (n > 0 ? `<b class="up">+${n}</b>` : n < 0 ? `<b class="down">${n}</b>` : '<span>=</span>');
function reportHtml() {
  const r = P.report; if (!r) return '';
  const b = r.before, a = r.after, ch = r.changes;
  return `<div class="panel" style="margin-top:12px"><div class="panel-h"><h3>Relatório: antes e depois</h3><span>nota geral ${b.overall} → ${a.overall} (${dlt(a.overall - b.overall)})</span></div>
    <table class="tbl"><thead><tr><th>Área</th><th>Antes</th><th>Depois</th><th></th></tr></thead><tbody>${a.areas.map(x => { const o = b.areas.find(y => y.name === x.name)?.score; return `<tr><td>${esc(x.name)}</td><td>${o ?? '—'}</td><td>${x.score}</td><td>${o == null ? '' : dlt(x.score - o)}</td></tr>`; }).join('')}</tbody></table>
    ${ch?.resolved?.length ? `<p class="s"><b>Resolvido:</b> ${ch.resolved.map(x => esc(x.title)).join(' · ')}</p>` : ''}${ch?.added?.length ? `<p class="s"><b>Novo alerta:</b> ${ch.added.map(x => esc(x.title)).join(' · ')}</p>` : ''}
    <p class="s">${r.pm ? `Sua última captura de FPS: <b>${esc(r.pm.process)}</b> — ${r.pm.fpsAvg} FPS, 1% low ${r.pm.fps1Low}. ` : ''}Para o antes e depois em jogo, capture de novo o mesmo cenário no Analisador de jogo e compare com a anterior.</p>
    <div class="btnrow"><button class="btn small" id="st-pm">Abrir o Analisador de jogo</button></div></div>`;
}
const markDone = k => { P.done.add(k); savePending(); };
async function resume() { P.before = P.pend.before || null; Object.assign(P, { profile: P.pend.profile, plan: P.pend.plan, off: new Set(P.pend.off), done: new Set(P.pend.done), mode: 'plan' }); paint(); window.api.setup.drivers().then(d => { P.drv = d; paint(); }); }
async function discard() { if (!(await confirmModal('Descartar o plano?', '<p>O plano em andamento será esquecido. O que já foi aplicado continua aplicado.</p>', 'Descartar'))) return; await window.api.setup.pendingClear(); P.pend = null; paint(); }

async function apply() {
  const pick = id => P.plan.steps.find(s => s.id === id)?.items.filter(i => !P.off.has(id + ':' + i.id) && !P.done.has(id + ':' + i.id)).map(i => i.id) || [];
  const tw = pick('tweaks'), ap = pick('apps'), restore = pick('restore').length > 0, gmOn = pick('gamemode').length > 0;
  if (!(await confirmModal('Aplicar o plano?', `<p>Vai ${restore ? 'criar um ponto de restauração, ' : ''}aplicar <b>${tw.length}</b> tweak(s), instalar <b>${ap.length}</b> app(s)${gmOn ? ' e restaurar o Modo Jogo' : ''}. Os tweaks podem ser revertidos depois.</p><p class="s">Apps já instalados são ignorados. Se algo falhar, o plano continua e mostra o resumo no fim.</p>`, 'Aplicar'))) return;
  P.busy = true; P.report = null; paint();
  Progress.open({ title: 'Configurando este PC', total: 1, unit: 'Etapas' }); Progress.set({ label: 'Medindo o estado atual do PC (diagnóstico)…', pct: null });
  if (!P.before) { const d = await window.api.diag.run(); if (!d.error) P.before = brief(d.result); }
  await savePending();
  const fails = [], total = tw.length + ap.length + (gmOn ? 1 : 0); let done = 0;
  Progress.set({ total, done: 0, pct: 0, restartClock: true });
  const step = (label, sub) => Progress.set({ label, sub, done });
  const tick = (ok, text, detail, key) => { if (ok && key) markDone(key); done++; Progress.log(text, ok, detail); if (!ok) fails.push({ text, detail }); Progress.set({ done }); };
  P.live = p => { if (p.phase === 'begin') step(`Tweak: ${p.name}`, `${done + 1} de ${total}`); else if (p.phase === 'done') { S.applied = p.applied; tick(p.ok, `#${p.id} ${p.name}`, p.error, 'tweaks:' + p.id); } };
  P.tick = tick;
  if (tw.length) { const r = await window.api.run({ ids: tw, action: 'apply', restorePoint: restore }); if (r.error) { fails.push({ text: 'Tweaks', detail: r.error }); done += tw.length; } }
  if (ap.length) {
    step('Instalando apps pelo winget…', `${ap.length} app(s)`);
    const r = await window.api.setup.apps({ ids: ap }); if (r.error) { fails.push({ text: 'Apps', detail: r.error }); done += ap.length; }
  }
  if (gmOn) { step('Restaurando o Modo Jogo…'); try { await window.api.setup.gamemode(P.profile.gamemode); tick(true, 'Modo Jogo', '', 'gamemode:gamemode'); } catch (e) { tick(false, 'Modo Jogo', e.message); } }
  if (restore) markDone('restore:restore');
  P.busy = false; P.live = P.tick = null;
  await window.api.setup.pendingTaskOff();
  if (P.before && !fails.length) { Progress.set({ label: 'Medindo de novo para o relatório…', pct: null }); const d = await window.api.diag.run(); if (!d.error) { const pm = (await window.api.pm.history()).at(-1) || null; P.report = { before: P.before, after: brief(d.result), changes: d.changes, pm }; P.before = null; } }
  if (!remaining(snapshot())) await window.api.setup.pendingClear(); else await savePending(); P.pend = null;
  Progress.finish({ ok: !fails.length, title: 'Plano concluído', text: `${total - fails.length} de ${total} etapas ok${fails.length ? ` · ${fails.length} com falha` : ''}`, rows: fails });
  paint();
}

window.api.onProgress(p => P.live?.(p));
window.api.setup.onEvent(ev => {
  if (!P.tick) return;
  if (ev.type === 'start') Progress.set({ label: `Instalando ${ev.id}…` });
  if (ev.type === 'done') P.tick(ev.ok, ev.id, ev.ok ? (ev.already ? 'já instalado' : '') : `código ${ev.code}`, 'apps:' + ev.id);
});

Pages.setup = {
  title: 'Configurar PC', icon: 'setup', state: P,
  render(r) {
    root = r; P.mode = P.mode === 'plan' && P.plan ? 'plan' : 'home';
    window.api.setup.pendingGet().then(p => { P.pend = p; if (P.mode === 'home') paint(); });
    r.innerHTML = `<div class="nw"><div class="page-head"><h1>Configurar este PC</h1><span class="sub-note">Leve a sua configuração para um PC recém-formatado</span></div><div id="st-body"></div></div>`;
    paint();
  },
  destroy() { root = null; },
};
})();
