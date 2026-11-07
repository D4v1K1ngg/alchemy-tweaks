(() => {
const SEV = { critical: ['Crítico', 'r-alto'], warn: ['Alerta', 'r-exp'], info: ['Info', 'applied'], ok: ['OK', 'r-baixo'] };
const AREA_ICON = { perf: '⚡', disk: '💾', stab: '🛡', drv: '🖥', win: '🪟', proc: '📊', sec: '🔒', net: '🌐', hw: '🌡', mem: '🧠' };
const AREA_NAME = { perf: 'Desempenho', disk: 'Armazenamento', stab: 'Estabilidade', drv: 'Drivers e vídeo', win: 'Windows', proc: 'Processos', sec: 'Segurança', net: 'Rede', hw: 'Hardware', mem: 'Memória' };
const D = { res: null, prev: null, changes: null, hist: [], showRec: false, q: '', open: new Set(), closed: new Set(), running: false, done: {}, machine: null, filter: 'issues', area: 'all', error: null };
let root;

const scoreColor = s => (s >= 85 ? 'var(--r-baixo)' : s >= 65 ? 'var(--r-mod)' : s >= 40 ? 'var(--r-exp)' : 'var(--r-alto)');
const grade = s => (s >= 90 ? 'Excelente' : s >= 75 ? 'Bom' : s >= 55 ? 'Atenção' : 'Crítico');
const tweakFixes = () => (D.res?.findings || []).filter(f => f.fix?.type === 'tweak' && f.sev !== 'ok').map(f => f.fix.id);

function fixButton(f) {
  const x = f.fix; if (!x) return '';
  if (x.type === 'tweak') return `<button class="btn small" data-fix="tweak:${esc(x.id)}">Ver correção (tweak #${esc(x.id)})</button><button class="btn small ghost" data-fix="lab:${esc(x.id)}" title="Mede antes e depois para provar o ganho">Aplicar e medir</button>`;
  if (x.type === 'nav') return `<button class="btn small" data-fix="nav:${esc(x.page)}">Abrir</button>`;
  if (x.type === 'open') return `<button class="btn small" data-fix="open:${esc(x.uri)}">Abrir configurações</button>`;
  return '';
}


// ganho esperado x esforco: critico vence alerta; com correcao automatica (tweak) vem antes de correcao manual
const rank = f => (f.sev === 'critical' ? 100 : f.sev === 'warn' ? 50 : 0) + (f.fix?.type === 'tweak' ? 20 : f.fix ? 10 : 0);
const isOpen = f => (D.open.has(f.id) ? true : D.closed.has(f.id) ? false : f.sev === 'critical' || f.sev === 'warn');
const ago = iso => { const m = Math.max(0, (Date.now() - new Date(iso)) / 60000); return m < 2 ? 'agora há pouco' : m < 60 ? `há ${Math.round(m)} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} dia(s)`; };
function firstPanel(r) {
  const top = r.findings.filter(f => f.sev === 'critical' || f.sev === 'warn').sort((a, b) => rank(b) - rank(a)).slice(0, 3);
  if (!top.length) return '';
  return `<div class="panel dg-first"><div class="panel-h"><h3>Faça isto primeiro</h3><span>os ${top.length} de maior ganho e menor esforço</span></div>${top.map((f, i) => `<div class="dg-fi"><i>${i + 1}</i><div><b>${esc(f.title)}</b><span>${esc(f.fix?.type === 'manual' ? f.fix.text : f.impact || f.evidence)}</span></div>${fixButton(f)}</div>`).join('')}</div>`;
}

function spark(h) {
  if (!h || h.length < 2) return '';
  const w = 140, ht = 36, xs = h.map((e, i) => (i / (h.length - 1)) * (w - 6) + 3), ys = h.map(e => ht - 4 - (e.overall / 100) * (ht - 8));
  return `<svg class="spark" width="${w}" height="${ht}" viewBox="0 0 ${w} ${ht}"><polyline fill="none" stroke="var(--gold)" stroke-width="2" points="${xs.map((x, i) => `${x.toFixed(1)},${ys[i].toFixed(1)}`).join(' ')}"/>${xs.map((x, i) => `<circle cx="${x.toFixed(1)}" cy="${ys[i].toFixed(1)}" r="2.5" fill="var(--gold)"/>`).join('')}</svg>`;
}

function changesPanel(r) {
  const c = D.changes, h = D.hist;
  if (!c && (!h || h.length < 2)) return '';
  const li = (a, cls) => a.map(x => `<li class="${cls}">${esc(x.title)}</li>`).join('');
  return `<div class="panel dg-changes"><div class="panel-h"><h3>Desde a análise anterior</h3>${spark(h)}</div>
    ${c && (c.resolved.length || c.added.length) ? `<ul>${li(c.resolved, 'res')}${li(c.added, 'new')}</ul>` : '<div class="muted-note">Nenhuma mudança nos pontos de atenção.</div>'}</div>`;
}

function recPanel(r) {
  const rc = r.recommendation; if (!rc) return '';
  return `<div class="panel dg-rec"><div class="panel-h"><div><h3>Tweaks recomendados para este PC</h3><div class="s">${esc(rc.notes.join(' '))}</div></div>
      <button class="btn primary small" id="dg-rec-go">Revisar ${rc.ids.length} tweaks recomendados</button></div>
    <button class="link" id="dg-rec-toggle">${D.showRec ? 'ocultar detalhes' : `ver por que cada tweak entrou ou ficou de fora (${rc.exclude.length} removidos)`}</button>
    ${D.showRec ? `<div class="grid2" style="margin-top:10px"><div><h4>Incluídos</h4><ul class="rec-l">${rc.include.map(i => `<li><b>#${esc(i.id)} ${esc(i.nome)}</b><span>${esc(i.why)}</span></li>`).join('')}</ul></div>
      <div><h4>Ficaram de fora para o seu hardware</h4><ul class="rec-l">${rc.exclude.length ? rc.exclude.map(i => `<li><b>#${esc(i.id)} ${esc(i.nome || '')}</b><span>${esc(i.why)}</span></li>`).join('') : '<li><span>Nenhum.</span></li>'}</ul></div></div>` : ''}</div>`;
}

function paint() {
  if (!root?.isConnected) return;
  const r = D.res, box = $('#dg-body', root);
  $('#dg-run', root).hidden = !r && !D.running; $('#dg-run', root).disabled = D.running; $('#dg-run', root).textContent = D.running ? 'Analisando…' : r ? 'Analisar novamente' : 'Analisar PC';
  $('#dg-export', root).hidden = !r;
  const m = D.machine || r?.machine;
  $('#dg-machine', root).innerHTML = m ? [m.type, `CPU ${m.cpuVendor}`, `GPU ${m.gpuVendor}`].map(c => `<span class="chip">${esc(c)}</span>`).join('') : 'Análise somente leitura: nada é alterado no sistema';

  if (D.error) { box.innerHTML = `<div class="notice err">${esc(D.error)}</div>`; return; }
  if (D.running) {
    box.innerHTML = `<div class="panel"><div class="panel-h"><h3>Analisando o PC…</h3><span>somente leitura · ~30 s</span></div><div class="dg-bar"><i style="width:${Object.keys(D.done).length / Object.keys(AREA_NAME).length * 100}%"></i></div><div class="dg-steps">${Object.keys(AREA_NAME).map(a => `<div class="dg-step ${D.done[a] ? 'done' : ''}"><i></i>${AREA_ICON[a]} ${AREA_NAME[a]}</div>`).join('')}</div></div>`;
    return;
  }
  if (!r) {
    box.innerHTML = `<div class="panel dg-empty"><h2>Descubra o que realmente está limitando seu PC</h2>
      <p>O diagnóstico lê disco (saúde e espaço), eventos de travamento, drivers, taxa de atualização do monitor, Windows, processos, segurança e rede — sem alterar nada — e mostra o que fazer em cada achado.</p>
      <button class="btn primary big" id="dg-first">Analisar PC</button></div>`;
    $('#dg-first', root).onclick = run; return;
  }
  const delta = D.prev ? r.overall - D.prev.overall : null;
  const qq = D.q.trim().toLowerCase(), cnt = { issues: r.findings.filter(f => f.sev !== 'ok').length, all: r.findings.length, ok: r.findings.filter(f => f.sev === 'ok').length };
  const items = r.findings.filter(f => (D.filter === 'issues' ? f.sev !== 'ok' : D.filter === 'ok' ? f.sev === 'ok' : true) && (D.area === 'all' || f.area === D.area) && (!qq || `${f.title} ${f.evidence}`.toLowerCase().includes(qq))).sort((a, b) => rank(b) - rank(a));
  const nIssues = r.findings.filter(f => f.sev === 'warn' || f.sev === 'critical').length;
  const fixes = tweakFixes();
  box.innerHTML = `
    <div class="dg-top">
      <div class="panel dg-score">${ring(r.overall, { size: 150, stroke: 12, color: scoreColor(r.overall), label: String(r.overall), sub: grade(r.overall) })}
        <div><h3>Nota geral</h3><p class="s">${nIssues ? `${nIssues} ponto(s) pedem atenção.` : 'Nenhum ponto crítico encontrado.'}</p>
          ${delta != null && delta !== 0 ? `<span class="badge ${delta > 0 ? 'r-baixo' : 'r-alto'}">${delta > 0 ? '+' : ''}${delta} desde a análise anterior</span>` : ''}
          <p class="s" style="margin-top:8px" title="${esc(new Date(r.at).toLocaleString('pt-BR'))}">Analisado ${ago(r.at)}${Date.now() - new Date(r.at) > 7 * 864e5 ? ' — <b>está desatualizado</b>, reanalise' : ''}</p>
          ${fixes.length ? `<button class="btn primary small" id="dg-fixall">Revisar correções (${fixes.length})</button>` : ''}</div></div>
      <div class="dg-areas">${r.areas.map(a => `<button class="dg-area ${D.area === a.id ? 'active' : ''}" data-area="${a.id}"><div class="dg-ico">${AREA_ICON[a.id]}</div><div><b>${esc(a.name)}</b><span>${a.counts.critical ? `${a.counts.critical} crítico · ` : ''}${a.counts.warn ? `${a.counts.warn} alerta(s)` : a.counts.info ? `${a.counts.info} info` : 'tudo certo'}</span></div><i style="color:${scoreColor(a.score)}">${a.score}</i></button>`).join('')}</div>
    </div>
    ${firstPanel(r)}${changesPanel(r)}${recPanel(r)}
    <div class="chips" style="margin-top:14px">${[['issues', 'Pontos de atenção'], ['all', 'Tudo'], ['ok', 'Tudo certo']].map(([k, l]) => `<button class="fchip ${D.filter === k ? 'active' : ''}" data-f="${k}">${l} <small>${cnt[k]}</small></button>`).join('')}<input id="dg-q" class="inp dg-search" type="search" placeholder="Buscar nos achados…" value="${esc(D.q)}">${D.area !== 'all' ? `<button class="fchip active" data-area="all">${AREA_NAME[D.area]} ✕</button>` : ''}</div>
    <div class="dg-list">${items.length ? items.map(f => `<div class="dg-f ${f.sev}${isOpen(f) ? ' open' : ''}" data-id="${esc(f.id)}"><div class="dg-fh" data-tog="${esc(f.id)}"><span class="badge ${SEV[f.sev][1]}">${SEV[f.sev][0]}</span><b>${esc(f.title)}</b><span class="cat">${esc(AREA_NAME[f.area])}</span><em class="chev">▾</em></div>
        <div class="dg-fb"><p>${esc(f.evidence)}</p>${f.impact ? `<p class="imp"><b>Impacto:</b> ${esc(f.impact)}</p>` : ''}${f.fix?.type === 'manual' ? `<p class="how"><b>O que fazer:</b> ${esc(f.fix.text)}</p>` : ''}<div class="btnrow">${fixButton(f)}</div></div></div>`).join('') : '<div class="empty">Nada neste filtro.</div>'}</div>
    ${r.processes ? `<div class="grid2" style="margin-top:14px"><div class="panel"><div class="panel-h"><h3>Mais CPU agora</h3><span>${r.processes.count} processos</span></div>${(r.processes.cpu || []).map(p => `<div class="kvrow"><span>${esc(p.name)}</span><b>${p.pct}%</b></div>`).join('')}</div>
      <div class="panel"><div class="panel-h"><h3>Mais memória</h3></div>${(r.processes.ram || []).map(p => `<div class="kvrow"><span>${esc(p.name)}${p.n > 1 ? ` <small>×${p.n}</small>` : ''}</span><b>${p.mb >= 1024 ? (p.mb / 1024).toFixed(1) + ' GB' : p.mb + ' MB'}</b></div>`).join('')}</div></div>` : ''}`;

  box.querySelectorAll('[data-area]').forEach(b => (b.onclick = () => { D.area = D.area === b.dataset.area ? 'all' : b.dataset.area; paint(); }));
  $('#dg-q', box)?.addEventListener('input', e => { D.q = e.target.value; const p = e.target.selectionStart; paint(); const i = $('#dg-q', root); i.focus(); i.setSelectionRange(p, p); });
  box.querySelectorAll('[data-tog]').forEach(h => (h.onclick = () => { const f = r.findings.find(x => x.id === h.dataset.tog), o = !isOpen(f); D.open.delete(f.id); D.closed.delete(f.id); (o ? D.open : D.closed).add(f.id); h.parentElement.classList.toggle('open', o); }));
  box.querySelectorAll('[data-f]').forEach(b => (b.onclick = () => { D.filter = b.dataset.f; paint(); }));
  $('#dg-rec-go', box)?.addEventListener('click', () => go('tweaks', { select: r.recommendation.ids }));
  $('#dg-rec-toggle', box)?.addEventListener('click', () => { D.showRec = !D.showRec; paint(); });
  $('#dg-fixall', box)?.addEventListener('click', () => go('tweaks', { select: [...new Set(fixes)] }));
  box.querySelectorAll('[data-fix]').forEach(b => (b.onclick = () => {
    const [t, v] = [b.dataset.fix.slice(0, b.dataset.fix.indexOf(':')), b.dataset.fix.slice(b.dataset.fix.indexOf(':') + 1)];
    if (t === 'lab') go('lab', { pick: [v] }); else if (t === 'tweak') go('tweaks', { focus: v }); else if (t === 'nav') go(v); else window.api.openSettings(v).then(ok => ok || toast('Não foi possível abrir essa tela do Windows.'));
  }));
}

async function run() {
  if (D.running) return;
  D.running = true; D.done = {}; D.error = null; paint();
  const r = await window.api.diag.run();
  D.running = false;
  if (r.error) D.error = r.error; else { D.res = r.result; D.prev = r.prev; D.changes = r.changes; D.hist = r.history || D.hist; D.filter = 'issues'; D.area = 'all'; }
  paint();
}

window.api.diag.onEvent(ev => { if (ev.type === 'area') D.done[ev.area] = true; if (ev.type === 'machine') D.machine = ev.machine; if (root?.isConnected && D.running) paint(); });

Pages.diag = {
  title: 'Diagnóstico', icon: 'diag',
  render(r, params = {}) {
    root = r;
    r.innerHTML = `<div class="nw"><div class="page-head"><h1>Diagnóstico do PC</h1><div id="dg-machine" class="sub-note dg-machine"></div>
      <button class="btn ghost small" id="dg-export" hidden>Exportar relatório</button><button class="btn primary" id="dg-run" hidden>Analisar PC</button></div><div id="dg-body"></div></div>`;
    $('#dg-run', r).onclick = run;
    $('#dg-export', r).onclick = async () => { const x = await window.api.diag.export(); toast(x.error || (x.path ? 'Relatório salvo.' : 'Cancelado.')); };
    paint();
    if (!D.res && !D.running) window.api.diag.last().then(l => { if (l?.result && !D.res && !D.running) { Object.assign(D, { res: l.result, prev: l.prev, changes: l.changes, hist: l.history || [], filter: 'issues', area: 'all' }); paint(); } else if (!l) window.api.diag.history().then(h => { D.prev = h.at(-1) || null; D.hist = h; }); });
    if (params.auto && !D.running) run();
  },
  // exibe um resultado ja coletado (usado em testes visuais, sem rodar a analise de novo)
  showResult(res, changes = null, hist = []) { D.res = res; D.changes = changes; D.hist = hist; D.running = false; D.filter = 'issues'; D.area = 'all'; D.showRec = true; paint(); },
  destroy() { root = null; },
};
})();
