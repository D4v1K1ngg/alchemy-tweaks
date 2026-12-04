(() => {
const SEV = { critical: ['Crítico', 'r-alto'], warn: ['Alerta', 'r-exp'], info: ['Info', 'applied'], ok: ['OK', 'r-baixo'] };
const AREA_ICON = { perf: '⚡', disk: '💾', stab: '🛡', drv: '🖥', win: '🪟', proc: '📊', sec: '🔒', net: '🌐', hw: '🌡', mem: '🧠' };
const AREA_NAME = { perf: 'Desempenho', disk: 'Armazenamento', stab: 'Estabilidade', drv: 'Drivers e vídeo', win: 'Windows', proc: 'Processos', sec: 'Segurança', net: 'Rede', hw: 'Hardware', mem: 'Memória' };
const D = { res: null, prev: null, changes: null, hist: [], open: new Set(), running: false, done: {}, machine: null, area: 'all', error: null, areaRes: {}, stage: null, timer: null, backendDone: false, pendingRes: null };
let root;

const scoreColor = s => (s >= 85 ? 'var(--r-baixo)' : s >= 65 ? 'var(--r-mod)' : s >= 40 ? 'var(--r-exp)' : 'var(--r-alto)');
const grade = s => (s >= 90 ? 'Excelente' : s >= 75 ? 'Bom' : s >= 55 ? 'Atenção' : 'Crítico');
const tweakFixes = () => (D.res?.findings || []).filter(f => f.fix?.type === 'tweak' && f.sev !== 'ok').map(f => f.fix.id);

function fixButton(f) {
  const x = f.fix; if (!x) return '';
  if (x.type === 'tweak') return `<button class="btn small" data-fix="tweak:${esc(x.id)}">Ver correção (tweak #${esc(x.id)})</button><button class="btn small ghost" data-fix="lab:${esc(x.id)}" title="Mede antes e depois para provar o ganho">Aplicar e medir</button>`;
  if (x.type === 'nav') return `<button class="btn small" data-fix="nav:${esc(x.page)}${x.letter ? `:${esc(x.letter)}` : ''}">${x.page === 'space' ? 'Ver o que ocupa' : 'Abrir'}</button>`;
  if (x.type === 'open') return `<button class="btn small" data-fix="open:${esc(x.uri)}">Abrir configurações</button>`;
  return '';
}


// ganho esperado x esforco: critico vence alerta; com correcao automatica (tweak) vem antes de correcao manual
const rank = f => (f.sev === 'critical' ? 100 : f.sev === 'warn' ? 50 : 0) + (f.fix?.type === 'tweak' ? 20 : f.fix ? 10 : 0);
const ago = iso => { const m = Math.max(0, (Date.now() - new Date(iso)) / 60000); return m < 2 ? 'agora há pouco' : m < 60 ? `há ${Math.round(m)} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} dia(s)`; };
const topThree = r => r.findings.filter(f => f.sev === 'critical' || f.sev === 'warn').sort((a, b) => rank(b) - rank(a)).slice(0, 3);
function firstPanel(r) {
  const top = topThree(r);
  if (!top.length) return '';
  return `<div class="panel dg-first"><div class="panel-h"><h3>Faça isto primeiro</h3><span>os ${top.length} de maior ganho e menor esforço</span></div>${top.map((f, i) => `<div class="dg-fi" data-fid="${esc(f.id)}"><i>${i + 1}</i><div><b>${esc(f.title)}</b><span>${esc(f.fix?.type === 'manual' ? f.fix.text : f.impact || f.evidence)}</span></div>${fixButton(f)}</div>`).join('')}</div>`;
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
  if (r) { D.res = r.result; D.prev = r.prev; D.changes = r.changes; D.hist = r.history || D.hist; D.area = 'all'; D.open.clear(); }
  paint();
}

function idleHero() {
  return `<div class="panel dgs-idle">${orb('🩺', 'idle')}
    <h2>Descubra o que realmente limita o seu PC</h2>
    <p>Em cerca de 30 segundos o Alchemy Tweaks examina <b>10 áreas</b> — discos, memória, drivers, Windows, segurança, rede, temperatura e mais — e mostra o que fazer em cada ponto, em ordem de importância.</p>
    <button class="btn primary dgs-go" id="dg-first">Realizar diagnóstico</button>
    <div class="dgs-trust"><span>🔒 Somente leitura: nada é alterado</span><span>💻 Os dados ficam só no seu PC</span><span>⏱ Cerca de 30 s</span></div></div>`;
}

// uma linha por pendência; o resto (impacto, o que fazer, mais botões) só ao abrir
function row(f) {
  const x = f.fix, first = x && fixButton(f).match(/<button[\s\S]*?<\/button>/)?.[0];
  return `<details class="dg-row ${f.sev}" data-id="${esc(f.id)}" ${D.open.has(f.id) ? 'open' : ''}><summary><i></i><div><b>${esc(f.title)}</b><span>${esc(f.evidence)}</span></div><em>${esc(AREA_NAME[f.area])}</em>${f.sev !== 'ok' && first ? first.replace('btn small', 'btn small dg-act') : ''}</summary>
    <div class="dg-more"><p>${esc(f.evidence)}</p>${f.impact ? `<p><b>Impacto:</b> ${esc(f.impact)}</p>` : ''}${x?.type === 'manual' ? `<p><b>O que fazer:</b> ${esc(x.text)}</p>` : ''}<div class="btnrow">${x?.type === 'tweak' ? fixButton(f) : ''}${f.sev !== 'ok' ? aiButton(`Explique a pendência ${f.title} e o que eu devo fazer.`, 'Perguntar à IA') : ''}</div></div></details>`;
}
// seção recolhida: o título diz quantos itens há; abre só quando interessa
const fold = (id, title, note, body, extra = '') => `<details class="dg-fold" data-id="fold:${id}" ${D.open.has(`fold:${id}`) ? 'open' : ''}><summary><b>${title}</b><span>${note}</span>${extra}</summary><div>${body}</div></details>`;

function lower(r) {
  const sorted = [...r.findings].sort((a, b) => rank(b) - rank(a));
  if (D.area !== 'all') {
    const list = sorted.filter(f => f.area === D.area);
    return `<div class="panel dg-block"><div class="panel-h"><h3>${esc(AREA_NAME[D.area])}</h3><button class="btn ghost small" data-area="all">Ver tudo</button></div>${list.map(row).join('')}</div>`;
  }
  // o que já está em "Faça isto primeiro" não se repete logo abaixo
  const above = new Set(topThree(r).map(f => f.id)), badAll = sorted.filter(f => f.sev === 'critical' || f.sev === 'warn'), bad = badAll.filter(f => !above.has(f.id)), info = sorted.filter(f => f.sev === 'info'), ok = sorted.filter(f => f.sev === 'ok');
  const c = D.changes, rc = r.recommendation, p = r.processes;
  const changed = c && (c.resolved.length || c.added.length) ? `<p class="dg-changed">Desde a análise anterior: ${[c.resolved.length && `<b class="res">${c.resolved.length} resolvido(s)</b> (${c.resolved.map(x => esc(x.title)).join('; ')})`, c.added.length && `<b class="new">${c.added.length} novo(s)</b> (${c.added.map(x => esc(x.title)).join('; ')})`].filter(Boolean).join(' · ')}</p>` : '';
  const proc = (title, list, value) => `<div><h4>${title}</h4>${(list || []).map(x => `<div class="kvrow"><span>${esc(x.name)}${x.n > 1 ? ` <small>×${x.n}</small>` : ''}</span><b>${value(x)}</b></div>`).join('')}</div>`;
  return `${changed}
    ${bad.length || !badAll.length ? `<div class="panel dg-block"><div class="panel-h"><h3>${above.size ? 'Outros pontos de atenção' : 'Precisa de atenção'}</h3><span>${bad.length ? `${bad.length} item(ns)` : ''}</span></div>${bad.length ? bad.map(row).join('') : '<p class="muted-note">Nada pede atenção agora.</p>'}</div>` : ''}
    <div class="panel dg-block dg-folds">
      ${info.length ? fold('info', 'Vale saber', `${info.length} observação(ões)`, info.map(row).join('')) : ''}
      ${ok.length ? fold('ok', 'Está tudo certo', `${ok.length} verificação(ões)`, ok.map(row).join('')) : ''}
      ${rc ? fold('rec', 'Ajustes recomendados para este PC', `${rc.ids.length} ajuste(s)`, `<p class="s">${esc(rc.notes.join(' '))}</p><div class="grid2"><div><h4>Incluídos</h4><ul class="rec-l">${rc.include.map(i => `<li><b>#${esc(i.id)} ${esc(i.nome)}</b><span>${esc(i.why)}</span></li>`).join('')}</ul></div>
        <div><h4>Ficaram de fora para o seu hardware</h4><ul class="rec-l">${rc.exclude.length ? rc.exclude.map(i => `<li><b>#${esc(i.id)} ${esc(i.nome || '')}</b><span>${esc(i.why)}</span></li>`).join('') : '<li><span>Nenhum.</span></li>'}</ul></div></div>`, '<button class="btn small" id="dg-rec-go">Revisar nos Tweaks</button>') : ''}
      ${p ? fold('proc', 'O que mais consome agora', `${p.count} processos`, `<div class="grid2">${proc('Processador', p.cpu, x => `${x.pct}%`)}${proc('Memória', p.ram, x => (x.mb >= 1024 ? `${(x.mb / 1024).toFixed(1)} GB` : `${x.mb} MB`))}</div>`) : ''}
    </div>`;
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
  let flash = null;   // pedido por outra tela (ex.: uma citação da IA): abre a linha e mostra onde está
  if (D.focus) { const f = r.findings.find(x => x.id === D.focus); D.focus = null; if (f) { flash = f.id; D.area = 'all'; D.open.add(f.id); if (f.sev === 'info' || f.sev === 'ok') D.open.add(`fold:${f.sev}`); } }
  const delta = D.prev ? r.overall - D.prev.overall : null;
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
    ${firstPanel(r)}${lower(r)}`;

  if (flash) { const row = [...box.querySelectorAll('details.dg-row, .dg-fi')].find(d => (d.dataset.id || d.dataset.fid) === flash); if (row) { row.scrollIntoView({ block: 'center' }); row.classList.add('flash'); setTimeout(() => row.classList.remove('flash'), 2500); } }
  box.querySelectorAll('[data-area]').forEach(b => (b.onclick = () => { D.area = D.area === b.dataset.area ? 'all' : b.dataset.area; paint(); }));
  box.querySelectorAll('details[data-id]').forEach(d => (d.ontoggle = () => (d.open ? D.open.add(d.dataset.id) : D.open.delete(d.dataset.id))));
  $('#dg-rec-go', box)?.addEventListener('click', e => { e.preventDefault(); go('tweaks', { select: r.recommendation.ids }); });
  $('#dg-fixall', box)?.addEventListener('click', () => go('tweaks', { select: [...new Set(fixes)] }));
  box.querySelectorAll('[data-fix]').forEach(b => (b.onclick = e => {
    e.preventDefault();   // o botão dentro da linha não abre nem fecha a linha
    const [t, v] = [b.dataset.fix.slice(0, b.dataset.fix.indexOf(':')), b.dataset.fix.slice(b.dataset.fix.indexOf(':') + 1)];
    if (t === 'lab') go('lab', { pick: [v] }); else if (t === 'tweak') go('tweaks', { focus: v }); else if (t === 'nav') { const [page, letter] = v.split(':'); go(page, letter ? { letter } : undefined); } else window.api.openSettings(v).then(ok => ok || toast('Não foi possível abrir essa tela do Windows.'));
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
    root = r; if (params.focus) D.focus = params.focus;
    r.innerHTML = `<div class="nw"><div class="page-head"><h1>Diagnóstico do PC</h1><div id="dg-machine" class="sub-note dg-machine"></div>
      <button class="btn ghost small" id="dg-export" hidden>Exportar relatório</button><button class="btn" id="dg-checkup" title="Analisa o PC inteiro, mostra o plano e corrige o que você marcar">Corrigir para mim</button><button class="btn primary" id="dg-run" hidden>Analisar PC</button></div><div id="dg-body"></div></div>`;
    $('#dg-run', r).onclick = run; $('#dg-checkup', r).onclick = () => go('checkup');
    $('#dg-export', r).onclick = async () => { const x = await window.api.diag.export(); toast(x.error || (x.path ? 'Relatório salvo.' : 'Cancelado.')); };
    paint();
    if (!D.res && !D.running) window.api.diag.last().then(l => { if (l?.result && !D.res && !D.running) { Object.assign(D, { res: l.result, prev: l.prev, changes: l.changes, hist: l.history || [], area: 'all' }); paint(); } else if (!l) window.api.diag.history().then(h => { D.prev = h.at(-1) || null; D.hist = h; }); });
    if (params.auto && !D.running) run();
  },
  // exibe um resultado ja coletado (usado em testes visuais, sem rodar a analise de novo)
  showResult(res, changes = null, hist = []) { D.res = res; D.changes = changes; D.hist = hist; D.running = false; D.area = 'all'; D.open.add('fold:rec'); paint(); },
  destroy() { root = null; },
};
})();
