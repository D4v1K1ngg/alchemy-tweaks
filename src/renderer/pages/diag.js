(() => {
const SEV = { critical: ['Crítico', 'r-alto'], warn: ['Alerta', 'r-exp'], info: ['Info', 'applied'], ok: ['OK', 'r-baixo'] };
const AREA_ICON = { perf: '⚡', disk: '💾', stab: '🛡', drv: '🖥', win: '🪟', proc: '📊', sec: '🔒', net: '🌐', hw: '🌡', mem: '🧠' };
const AREA_NAME = { perf: 'Desempenho', disk: 'Armazenamento', stab: 'Estabilidade', drv: 'Drivers e vídeo', win: 'Windows', proc: 'Processos', sec: 'Segurança', net: 'Rede', hw: 'Hardware', mem: 'Memória' };
const D = { res: null, prev: null, changes: null, hist: [], showRec: false, q: '', open: new Set(), closed: new Set(), running: false, done: {}, machine: null, filter: 'issues', area: 'all', error: null, areaRes: {}, stage: null, timer: null, backendDone: false, pendingRes: null };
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

// etapas na ordem em que sao mostradas; cada uma lista o que de fato e verificado
const STAGES = [
  ['perf', 'Desempenho', 'Como o Windows está configurado para render', ['Plano de energia ativo', 'Modo de Jogo do Windows', 'Agendamento de GPU (HAGS)', 'Limites e boost do processador', 'Suspensão de USB e economia do PCIe']],
  ['mem', 'Memória', 'Velocidade, canais e pressão sobre a RAM', ['Velocidade e perfil EXPO/XMP', 'Dual channel', 'Uso de memória comprometida', 'Falhas de página e compressão', 'Arquivo de paginação']],
  ['disk', 'Armazenamento', 'Saúde, desgaste e espaço dos discos', ['Saúde SMART dos discos', 'Temperatura e desgaste do SSD', 'Erros de leitura e gravação', 'TRIM do SSD', 'Espaço livre em cada unidade']],
  ['stab', 'Estabilidade', 'O que travou ou reiniciou o PC', ['Telas azuis recentes', 'Desligamentos inesperados', 'Aplicativos que travam', 'Serviços que falham repetidamente']],
  ['drv', 'Drivers e vídeo', 'Placa de vídeo, chipset e dispositivos', ['Driver da placa de vídeo', 'Driver de chipset', 'Dispositivos com erro ou desativados', 'Drivers sem assinatura', 'Taxa de atualização do monitor']],
  ['win', 'Windows', 'Atualizações, imagem do sistema e inicialização', ['Versão e suporte do Windows', 'Atualizações pendentes', 'Integridade da imagem do sistema', 'Programas que iniciam com o PC', 'Serviços e tarefas de terceiros']],
  ['proc', 'Processos', 'Quem consome CPU e memória agora', ['Uso de CPU por processo', 'Uso de memória por programa']],
  ['sec', 'Segurança', 'Proteções ativas no sistema', ['Antivírus', 'Firewall', 'Controle de Conta de Usuário (UAC)', 'TPM e Secure Boot']],
  ['net', 'Rede', 'Resolução de nomes e qualidade da conexão', ['Tempo de resposta do DNS', 'Qualidade do sinal Wi-Fi']],
  ['hw', 'Hardware', 'Temperatura, energia e barramento', ['Temperatura de CPU e GPU', 'Ventoinhas e limitação por calor', 'Link PCIe da placa de vídeo', 'Resizable BAR', 'Precisão do timer do sistema']],
];
const MIN_SCAN = 1300, MIN_RES = 850;   // tempo minimo de cada etapa na tela (ms); com a analise ja pronta, as etapas restantes passam mais rapido

function sevCount(fs) { const c = { critical: 0, warn: 0, info: 0, ok: 0 }; (fs || []).forEach(f => c[f.sev]++); return c; }
function resultChip(fs) {
  const c = sevCount(fs), n = fs.length, bad = c.critical + c.warn;
  if (c.critical) return ['crit', `${n} verificações · ${c.critical} crítico${c.critical > 1 ? 's' : ''}${c.warn ? ` · ${c.warn} alerta${c.warn > 1 ? 's' : ''}` : ''}`];
  if (bad) return ['warn', `${n} verificações · ${c.warn} alerta${c.warn > 1 ? 's' : ''}`];
  if (c.info) return ['info', `${n} verificações · tudo certo, ${c.info} observação${c.info > 1 ? 'ões' : ''}`];
  return ['ok', `${n} verificações · tudo certo`];
}
const mmss = ms => { const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const orb = (icon, cls = '') => `<div class="dgs-orb ${cls}"><span class="r r1"></span><span class="r r2"></span><span class="r r3"></span><span class="sweep"></span><div class="ico">${icon}</div></div>`;

function stageSkeleton() {
  return `<div class="panel dgs"><div class="dgs-head"><span class="dgs-badge"><i></i>Análise em andamento · somente leitura</span><span class="dgs-time" id="dgs-time">00:00</span></div>
    <div class="dgs-main"><div id="dgs-hero"></div></div>
    <div class="dgs-steps" id="dgs-steps">${STAGES.map(([id, name]) => `<div class="dgs-pill" data-id="${id}" title="${name}"><span>${AREA_ICON[id]}</span><em>${name}</em></div>`).join('')}</div>
    <div class="dgs-bar"><i id="dgs-bar"></i></div></div>`;
}

// chamada a cada 100 ms: avanca a etapa em destaque, atualiza os itens lidos, o resultado da etapa e o progresso
function stageTick() {
  const S = D.stage; if (!S) return;
  const now = Date.now(), n = STAGES.length, box = root?.isConnected && $('#dgs-hero', root);
  const fast = D.backendDone, minScan = fast ? 450 : MIN_SCAN, minRes = fast ? 300 : MIN_RES;
  if (S.i < n) {
    const [id, name, desc, lines] = STAGES[S.i];
    if (S.phase === 'scan') {
      if ((D.areaRes[id] || D.backendDone) && now - S.ti >= minScan) { S.phase = 'res'; S.tr = now; S.res = resultChip(D.areaRes[id] || []); }
    } else if (now - S.tr >= minRes) { S.i++; S.phase = 'scan'; S.ti = now; S.res = null; S.shown = -1; }
  }
  if (S.i >= n && !S.fin) { if (D.pendingRes) { S.fin = now; } }
  if (S.fin && now - S.fin > 1400) return stageEnd();
  if (!box) return;
  // quadro em destaque
  if (S.i < n) {
    const [id, name, desc, lines] = STAGES[S.i];
    if (S.hero !== S.i) {
      S.hero = S.i;
      box.innerHTML = `<div class="dgs-hero enter">${orb(AREA_ICON[id], id)}<div class="dgs-info"><small>Etapa ${S.i + 1} de ${n}</small><h2>${esc(name)}</h2><p>${esc(desc)}</p><ul class="dgs-tick">${lines.map(l => `<li><i></i>${esc(l)}</li>`).join('')}</ul><div class="dgs-chip" hidden></div></div></div>`;
    }
    const lis = box.querySelectorAll('.dgs-tick li'), reading = Math.min(lis.length, Math.floor((now - S.ti) / 320));
    lis.forEach((li, k) => { li.className = S.phase === 'res' || k < reading ? 'done' : k === reading ? 'now' : ''; });
    const chip = box.querySelector('.dgs-chip');
    if (S.phase === 'res' && chip.hidden) { chip.hidden = false; chip.className = `dgs-chip pop ${S.res[0]}`; chip.textContent = S.res[1]; box.querySelector('.dgs-orb').classList.add('done', S.res[0]); }
  } else if (S.fin && S.hero !== 'fin') {
    S.hero = 'fin'; box.innerHTML = `<div class="dgs-hero enter fin">${orb('✓', 'finish done ok')}<div class="dgs-info"><small>Análise concluída</small><h2>Montando o seu relatório…</h2><p>${n} etapas verificadas em ${mmss(now - S.start)}.</p></div></div>`;
  }
  root.querySelectorAll('.dgs-pill').forEach((p, k) => { p.className = `dgs-pill ${k < S.i || S.fin ? 'done' : k === S.i ? 'cur' : ''}`; });
  const pct = S.fin ? 100 : ((S.i + (S.phase === 'res' ? 1 : Math.min(0.9, (now - S.ti) / 2500))) / n) * 100;
  const bar = $('#dgs-bar', root); if (bar) bar.style.width = pct + '%';
  const t = $('#dgs-time', root); if (t) t.textContent = mmss(now - S.start);
}

function stageEnd() {
  clearInterval(D.timer); D.timer = null; const r = D.pendingRes; D.pendingRes = null; D.running = false; D.stage = null;
  if (r) { D.res = r.result; D.prev = r.prev; D.changes = r.changes; D.hist = r.history || D.hist; D.filter = 'issues'; D.area = 'all'; D.q = ''; }
  paint();
}

function idleHero() {
  return `<div class="panel dgs-idle">${orb('🩺', 'idle')}
    <h2>Descubra o que realmente limita o seu PC</h2>
    <p>Em cerca de 30 segundos o Alchemy Tweaks examina <b>10 áreas</b> — discos, memória, drivers, Windows, segurança, rede, temperatura e mais — e mostra o que fazer em cada ponto, em ordem de importância.</p>
    <button class="btn primary dgs-go" id="dg-first">Realizar diagnóstico</button>
    <div class="dgs-trust"><span>🔒 Somente leitura: nada é alterado</span><span>💻 Os dados ficam só no seu PC</span><span>⏱ Cerca de 30 s</span></div></div>`;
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
  $('#dg-run', root).hidden = !r || D.running; $('#dg-run', root).textContent = 'Analisar novamente';
  $('#dg-export', root).hidden = !r || D.running;
  const m = D.machine || r?.machine;
  $('#dg-machine', root).innerHTML = m ? [m.type, `CPU ${m.cpuVendor}`, `GPU ${m.gpuVendor}`].map(c => `<span class="chip">${esc(c)}</span>`).join('') : 'Análise somente leitura: nada é alterado no sistema';

  if (D.error) { box.innerHTML = `<div class="notice err">${esc(D.error)}</div>`; return; }
  if (D.running) {
    if (!box.querySelector('.dgs')) { box.innerHTML = stageSkeleton(); if (D.stage) D.stage.hero = null; }
    stageTick(); return;
  }
  if (!r) { box.innerHTML = idleHero(); $('#dg-first', root).onclick = run; return; }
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
  Object.assign(D, { running: true, error: null, areaRes: {}, backendDone: false, pendingRes: null, stage: { i: 0, phase: 'scan', start: Date.now(), ti: Date.now(), hero: null } });
  paint(); clearInterval(D.timer); D.timer = setInterval(stageTick, 100);
  const r = await window.api.diag.run();
  D.backendDone = true;
  if (r.error) { clearInterval(D.timer); D.timer = null; D.running = false; D.stage = null; D.error = r.error; paint(); }
  else D.pendingRes = r;
}

window.api.diag.onEvent(ev => { if (ev.type === 'area') D.areaRes[ev.area] = ev.findings || []; if (ev.type === 'machine') { D.machine = ev.machine; const m = ev.machine, c = root?.isConnected && $('#dg-machine', root); if (c) c.innerHTML = [m.type, `CPU ${m.cpuVendor}`, `GPU ${m.gpuVendor}`].map(x => `<span class="chip">${esc(x)}</span>`).join(''); } });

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
