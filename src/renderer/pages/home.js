(() => {
// Início: painel com cartões (estado do PC e atalhos), uso ao vivo, e o resumo de ajustes, nota e atividade.
// Tudo vem de medições reais do app; sem dado, o cartão diz que não há.
const H = { d: null, gpu: null, cpuTemp: null, cpuPending: false, watching: false, net: [], last: null, speed: null, metric: 'cpu', gpuHist: [], profile: null, tab: 'diag', range: 7, mode: 'bars' };
let root, timer;
const CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
const OUT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>';
const GREYS = ['#0b0c0d', '#3d4042', '#77797b', '#b9bbbd', '#d5d7d9'];
const pct = (a, b) => (b ? Math.round(a / b * 100) : 0);
const day = at => new Date(at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
const findings = () => H.d?.report?.findings || [];

// pior estado de um grupo de medições do diagnóstico
function group(name, re) {
  if (!H.d?.report) return { name, dot: 'off', text: 'Faça o diagnóstico' };
  const l = findings().filter(f => re.test(f.id)), bad = l.find(f => f.sev === 'critical') || l.find(f => f.sev === 'warn');
  return { name, dot: bad ? (bad.sev === 'critical' ? 'bad' : 'warn') : l.length ? 'ok' : 'off', text: bad ? bad.title : l.length ? 'Tudo certo' : 'Não medido' };
}
const dotRow = (dot, text) => `<div class="ds-state ${dot}"><i></i>${esc(text)}</div>`;
const btn = (go, label, params = '') => `<button class="ds-btn" data-go="${go}" ${params}>${label}${CHEV}</button>`;
const meter = (id, value) => `<div class="ds-use"><span>Utilização</span><b id="${id}-t">${value == null ? '—' : value + '%'}</b></div><div class="ds-line"><i id="${id}" style="width:${value || 0}%"></i></div>`;
const toggle = (key, label, on) => `<div class="ds-opt"><span>${label}</span><button class="ds-switch${on ? ' on' : ''}" role="switch" aria-checked="${!!on}" aria-label="${label}" data-opt="${key}"></button></div>`;

function device(kind) {
  const sys = S.sys, g = H.gpu?.available ? H.gpu : null;
  const temp = kind === 'cpu' ? H.cpuTemp : g?.temp, use = kind === 'cpu' ? S.live?.cpu : g?.util;
  const hot = temp != null && temp >= (kind === 'cpu' ? 90 : 83);
  const waiting = kind === 'cpu' ? H.cpuPending : !H.gpu;
  return `<div class="ds-dev-top"><div><h3>${kind === 'cpu' ? 'Processador' : 'Placa de vídeo'}</h3><small>${esc((kind === 'cpu' ? sys?.cpu : sys?.gpu || g?.name) || 'lendo…')}</small>${temp == null ? dotRow('off', waiting ? 'Lendo a temperatura…' : 'Sem leitura de temperatura') : dotRow(hot ? 'warn' : 'ok', hot ? 'Quente' : 'Normal')}</div>
    ${Dash.arc(temp, 100, temp == null ? '—' : `${Math.round(temp)}°`, 'Celsius')}<span class="ds-chev">${CHEV}</span></div>${meter(`ds-${kind}`, use)}`;
}

function bento() {
  const sys = S.sys, ram = S.live ? pct(S.live.ramUsed, S.live.ramTotal) : null, disk = sys ? pct(sys.diskTotal - sys.diskFree, sys.diskTotal) : null;
  const rows = [group('Temperaturas', /^(hw\.(cpu|gpu)|disk\.temp)/), group('Discos', /^disk\.(free|health|wear|err)/), group('Estabilidade', /^stab\./), group('Drivers', /^drv\./), group('Windows', /^(win|sec)\./)];
  const applied = Object.keys(S.applied).length, cap = H.d?.caps?.at(-1), warns = (S.health || []).filter(c => c.status === 'warn').length;
  const feature = (i, title, sub, dot, status, button) => `<div class="ds-card ds-feature">${Dash.wave(i)}<h3>${title}</h3><small>${sub}</small>${dotRow(dot, status)}${button}</div>`;
  return `<section class="ds-bento">
    <div class="ds-card ds-welcome">${Dash.frame}<small>Bem-vindo de volta</small><h2>${esc(S.user || 'Alchemy')}</h2>
      <ul>${rows.map(r => `<li class="${r.dot}"><i></i><div><b>${r.name}</b><span>${esc(r.text)}</span></div></li>`).join('')}</ul>${btn('hardware', 'Meu PC')}</div>
    <div class="ds-card ds-dev ds-wide" data-go="hardware" id="ds-dev-cpu">${device('cpu')}</div>
    <div class="ds-card ds-small" data-go="hardware"><h3>RAM</h3><small>${S.live ? fmtBytes(S.live.ramTotal) : '…'}${sys?.ramSpeed ? ` · ${sys.ramSpeed} MHz` : ''}</small>${dotRow(ram > 85 ? 'warn' : 'ok', ram > 85 ? 'Cheia' : 'Normal')}<span class="ds-chev">${CHEV}</span>${meter('ds-ram', ram)}</div>
    <div class="ds-card ds-small" data-go="cleanup"><h3>Disco ${esc(sys?.diskLetter || 'C:')}</h3><small>${sys ? `${fmtBytes(sys.diskFree)} livres · ${esc(sys.diskType || '')}` : '…'}</small>${dotRow(disk > 90 ? 'warn' : 'ok', disk > 90 ? 'Quase cheio' : 'Normal')}<span class="ds-chev">${CHEV}</span>${meter('ds-disk', disk)}</div>
    <div class="ds-card ds-dev ds-wide" data-go="hardware" id="ds-dev-gpu">${device('gpu')}</div>
    <div class="ds-card ds-net ds-two" data-go="network" id="ds-netcard">${netCard()}</div>
    ${feature(1, 'Analisador de jogo', 'FPS, travadas e gargalo', cap ? 'ok' : 'off', cap ? `Última captura em ${day(cap.at)}` : 'Nenhuma captura ainda', btn('game', 'Analisar'))}
    ${feature(2, 'Otimização', 'Ajustes reversíveis do Windows', applied ? 'ok' : 'off', `${applied} ajuste(s) aplicado(s)`, `<button class="ds-btn" id="ds-opt">Otimizar${CHEV}</button>`)}
    <div class="ds-card ds-settings"><h3>Opções rápidas</h3><em>Jogos</em>
      ${toggle('gm', 'Modo Jogo automático', H.d?.gm?.settings.enabled)}${toggle('overlay', 'Overlay em jogo', H.d?.ov?.settings?.enabled)}
      <em>Analisador</em>${toggle('sound', 'Aviso sonoro na captura', H.d?.rec?.settings.sound)}${toggle('tray', 'Manter na bandeja ao fechar', H.d?.rec?.settings.keepInTray)}
      <button class="ds-btn wide" data-go="gamemode">Todas as opções${CHEV}</button></div>
    ${feature(3, 'Verificações rápidas', 'RAM, plano de energia, Modo de Jogo', !S.health ? 'off' : warns ? 'warn' : 'ok', !S.health ? 'Verificando…' : warns ? `${warns} alerta(s)` : 'Nenhum alerta', btn('diag', 'Diagnosticar', 'data-auto="1"'))}
    ${feature(4, 'Assistente IA', 'Roda no seu PC', 'ok', 'Pronto para perguntar', btn('consult', 'Perguntar'))}
  </section>`;
}

function netCard() {
  const s = H.speed, mb = b => (b == null ? '—' : b >= 1e6 / 8 ? `${(b * 8 / 1e6).toFixed(1).replace('.', ',')} Mbps` : `${Math.round(b * 8 / 1e3)} kbps`);
  return `<div class="ds-net-top"><div><h3>Rede</h3><small>Tráfego deste PC agora</small>${dotRow(s ? 'ok' : 'off', s ? 'Medindo' : 'Lendo…')}</div><div class="ds-rates"><span>↓ ${mb(s?.down)}</span><span>↑ ${mb(s?.up)}</span></div><span class="ds-chev">${CHEV}</span></div>${Dash.spark(H.net)}`;
}

// ---------- uso ao vivo (área) e anel de perfil ----------
const METRICS = { cpu: ['CPU', '%'], ram: ['Memória', '%'], gpu: ['Placa de vídeo', '%'], net: ['Rede', 'Mbps'] };
function usageCard() {
  const values = { cpu: S.hist.map(x => x.cpu), ram: S.hist.map(x => x.ram), gpu: H.gpuHist, net: H.net };
  const main = values[H.metric], ghost = { cpu: 'ram', ram: 'cpu', gpu: 'cpu' }[H.metric], max = H.metric === 'net' ? Math.max(1, Math.ceil(Math.max(0, ...main))) : 100;
  const unit = METRICS[H.metric][1], now = main.length ? main.at(-1) : null, avg = main.length ? Math.round(main.reduce((a, b) => a + b, 0) / main.length * 10) / 10 : null;
  return `<div class="ds-card-h"><h3>Uso do sistema</h3><span>${now == null ? 'lendo…' : `agora ${now} ${unit} · média ${avg} ${unit}`}</span></div>
    <div class="ds-pills">${Object.entries(METRICS).map(([k, [l]]) => `<button class="${k === H.metric ? 'on' : ''}" data-metric="${k}">${l}</button>`).join('')}</div>
    ${main.length > 1 ? Dash.area({ series: [{ values: main, main: true }, ...(ghost ? [{ values: values[ghost] }] : [])], max, unit, ...(H.metric === 'cpu' || H.metric === 'ram' ? { slots: 60, every: 2 } : { slots: 40, every: 3 }) }) : '<div class="ds-empty">Juntando as primeiras leituras…</div>'}
    <div class="ds-keys"><span><i class="main"></i>${METRICS[H.metric][0]}</span>${ghost ? `<span><i class="ghost"></i>${METRICS[ghost][0]} (ao fundo)</span>` : ''}</div>`;
}

function profileCard() {
  const names = Object.keys(S.profiles); if (!names.length) return '';
  if (!names.includes(H.profile)) H.profile = names.includes('Agressivo') ? 'Agressivo' : names[0];
  const ids = S.profiles[H.profile], done = ids.filter(id => S.applied[id]).length;
  return `<div class="ds-card-h"><h3>Perfil ${esc(H.profile)}</h3><button class="ds-round" data-profile-open title="Abrir o perfil nos Tweaks" aria-label="Abrir o perfil nos Tweaks">${OUT}</button></div>
    ${Dash.ring(pct(done, ids.length), done, `de ${ids.length} aplicados`)}
    <div class="ds-legend">${names.map(n => `<button class="${n === H.profile ? 'on' : ''}" data-profile="${esc(n)}"><i></i>${esc(n)}</button>`).join('')}</div>`;
}

// ---------- ajustes, nota, pendências e atividade ----------
function recordsCard() {
  const by = {}; S.tweaks.forEach(t => { if (S.applied[t.id]) by[t.cat] = (by[t.cat] || 0) + 1; });
  const list = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([label, value], i) => ({ label, value, hatch: i === 0, color: GREYS[(i - 1 + GREYS.length) % GREYS.length] }));
  return `<div class="ds-card-h"><h3>Meus ajustes <small>por categoria</small></h3><button class="ds-round" data-go="tweaks" title="Abrir os Tweaks" aria-label="Abrir os Tweaks">${OUT}</button></div>
    ${list.length ? `<div class="ds-rec"><ul>${[...list].reverse().map(x => `<li><b class="${x.hatch ? 'hatch' : ''}" style="${x.hatch ? '' : `background:${x.color};color:${x.color === GREYS[3] || x.color === GREYS[4] ? '#222' : '#fff'}`}">${x.value}</b><span>${esc(x.label)}</span></li>`).join('')}</ul>${Dash.donut(list)}</div>` : '<div class="ds-empty">Nenhum ajuste aplicado ainda.</div>'}`;
}

function scoreCard() {
  const h = H.d?.history || [], last = h.slice(-5), now = H.d?.report?.overall ?? last.at(-1)?.overall;
  const prev = h.at(-2)?.overall, change = now == null || prev == null ? '' : now === prev ? 'Igual ao diagnóstico anterior' : `${now > prev ? 'Subiu' : 'Caiu'} ${Math.abs(now - prev)} ponto(s) desde o anterior`;
  const steps = last.length ? last : [];
  return `<button class="ds-round" id="ds-export" title="Exportar o relatório" aria-label="Exportar o relatório">${OUT}</button><h3>${now == null ? 'Ainda sem nota' : `Seu PC está com<br>nota ${now} de 100`}</h3><p>${change}</p>
    <div class="ds-steps">${[...Array(5 - steps.length).fill(null), ...steps].map((x, i) => `<i class="${i === 4 ? 'now' : ''}" style="height:${x ? Math.max(14, x.overall * .62) : 10}%;opacity:${x ? .4 + i * .15 : .2}" title="${x ? `${day(x.at)}: nota ${x.overall}` : 'sem diagnóstico'}"></i>`).join('')}</div>`;
}

function pendingCard() {
  const n = s => findings().filter(f => f.sev === s).length, c = n('critical'), w = n('warn'), ok = n('ok');
  return `<div class="ds-card-h"><h3>Pendências <small>do diagnóstico</small></h3><button class="ds-round" data-go="consult" data-view="list" title="Ver as pendências" aria-label="Ver as pendências">${OUT}</button></div>
    ${H.d?.report ? `<div class="ds-time"><div style="flex:${Math.max(2, c)}"><small>Críticas</small><i></i><b>${c}</b></div><div class="mid" style="flex:${Math.max(4, w)}"><small>Atenção</small><i><em>${w} alerta(s)</em></i></div><div style="flex:${Math.max(3, Math.min(8, ok / 4))}"><small>Em ordem</small><i></i><b>${ok}</b></div></div>` : '<div class="ds-empty">Faça o diagnóstico para ver.</div>'}`;
}

const TABS = {
  diag: ['Diagnósticos', 'nota de 0 a 100', '', () => (H.d?.history || []).map(x => ({ value: x.overall, at: x.at, title: `Diagnóstico de ${day(x.at)}` })), 'diag'],
  cap: ['Capturas', 'FPS médio', ' FPS', () => (H.d?.caps || []).map(x => ({ value: x.fpsAvg, at: x.at, title: `${x.name || x.process}, ${day(x.at)}` })), 'game'],
  bench: ['Benchmarks', 'CPU em MB/s', ' MB/s', () => (H.d?.bench || []).map(x => ({ value: x.cpu, at: x.at, title: `${x.label}, ${day(x.at)}` })), 'bench'],
};
function activityCard() {
  const [name, what, unit, get, page] = TABS[H.tab], all = get().filter(p => Number.isFinite(p.value)), list = (H.range ? all.slice(-H.range) : all).map(p => ({ ...p, label: day(p.at) }));
  const ICON = { bars: '<path d="M7 20V9M12 20V4M17 20v-7"/>', line: '<path d="M4 17l5-6 4 3 7-8"/>' };
  return `<div class="ds-act-top"><div class="ds-pills soft">${Object.entries(TABS).map(([k, t]) => `<button class="${k === H.tab ? 'on' : ''}" data-tab="${k}">${t[0]}</button>`).join('')}</div>
      <div class="ds-modes">${Object.entries(ICON).map(([k, d]) => `<button class="${H.mode === k ? 'on' : ''}" data-mode="${k}" title="${k === 'bars' ? 'Barras' : 'Linha'}" aria-label="${k === 'bars' ? 'Barras' : 'Linha'}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg></button>`).join('')}</div></div>
    <h2>Minha atividade <small>${what}</small></h2>
    <div class="ds-act-box"><div class="ds-act-h"><button class="ds-link" data-go="${page}">‹ ${name} ›</button><div>${[[7, '7'], [14, '14'], [0, 'tudo']].map(([v, l]) => `<button class="${H.range === v ? 'on' : ''}" data-range="${v}">${l}</button>`).join('')}</div></div>
      ${list.length ? Dash.activity(list, { mode: H.mode, unit }) : `<div class="ds-empty tall">Ainda não há ${name.toLowerCase()}.</div>`}</div>
    <div class="ds-keys pill"><span><i class="best"></i>Seu maior valor</span><span><i class="dark"></i><i class="light"></i>Medições</span><span><i class="white"></i>Medição anterior</span></div>`;
}

const part = (id, html) => { const e = root && $(`#${id}`, root); if (e) e.innerHTML = html; };

function paint() {
  if (!root?.isConnected) return;
  root.innerHTML = `<div class="ds">
    <header class="ds-head"><div><h1>Painel do PC</h1><div class="ds-pills soft"><button class="ds-cta" data-go="checkup">Check-up completo</button><button data-go="diag" data-auto="1">Analisar PC</button><button id="ds-opt2">Otimizar agora</button><button data-go="tweaks">Explorar tweaks</button></div></div></header>
    ${bento()}
    <section class="ds-row-use"><div class="ds-soft ds-usage" id="ds-usage">${usageCard()}</div><div class="ds-soft ds-profile" id="ds-profile">${profileCard()}</div></section>
    <section class="ds-panel"><div class="ds-top3"><div class="ds-soft ds-records">${recordsCard()}</div><div class="ds-side"><div class="ds-score">${scoreCard()}</div><div class="ds-soft ds-pend">${pendingCard()}</div></div></div>
      <div class="ds-soft ds-activity" id="ds-activity">${activityCard()}</div></section>
    <span id="ds-ask" hidden></span>
  </div>`;
  Assistant.mount($('#ds-ask', root));
}

async function load() {
  const [last, history, caps, bench, gm, ov, rec] = await Promise.all([window.api.diag.last(), window.api.diag.history(), window.api.cap.list(), window.api.bench.history(), window.api.gm.get(), window.api.overlay.get(), window.api.rec.get()]);
  H.d = { report: last?.result || null, history, caps, bench, gm, ov, rec }; paint();
}

// placa de vídeo e rede: só enquanto o Início está na tela
async function poll() {
  const [g, b] = await Promise.all([window.api.dash.gpu(), window.api.dash.bytes()]);
  H.gpu = g.gpu; H.cpuTemp = g.cpuTemp; H.cpuPending = g.cpuPending;
  if (g.gpu?.available && g.gpu.util != null) H.gpuHist = [...H.gpuHist, g.gpu.util].slice(-40);
  if (b) {
    const s = H.last ? (b.at - H.last.at) / 1000 : 0, down = s ? (b.down - H.last.down) / s : -1, up = s ? (b.up - H.last.up) / s : -1;
    H.last = b;
    if (down >= 0 && up >= 0 && s < 30) { H.speed = { down, up }; H.net = [...H.net, Math.round((down + up) * 8 / 1e5) / 10].slice(-40); }   // contador reiniciado é ignorado
  }
  part('ds-dev-cpu', device('cpu')); part('ds-dev-gpu', device('gpu')); part('ds-netcard', netCard()); part('ds-usage', usageCard());
}

// sensores e leituras só enquanto o Início está na tela e a janela visível (nada rodando com o app minimizado)
function watch(on) {
  if (on === H.watching) return;
  H.watching = on; clearInterval(timer);
  if (!on) return void window.api.hw.sensorsStop();
  window.api.hw.sensorsStart(); H.last = null; poll(); timer = setInterval(poll, 3000);
}
const visibility = () => { if (root) watch(!document.hidden); };
document.addEventListener('visibilitychange', visibility);

function live() {
  const l = S.live; if (!root?.isConnected || !l) return;
  const set = (id, v) => { const bar = $(`#${id}`, root), t = $(`#${id}-t`, root); if (bar) bar.style.width = `${v}%`; if (t) t.textContent = `${v}%`; };
  set('ds-cpu', l.cpu); set('ds-ram', pct(l.ramUsed, l.ramTotal)); part('ds-usage', usageCard());
}

async function flip(key) {
  const d = H.d; if (!d) return;
  if (key === 'gm') d.gm.settings = await window.api.gm.set({ ...d.gm.settings, enabled: !d.gm.settings.enabled });
  else if (key === 'overlay') d.ov = await window.api.overlay.set({ enabled: !d.ov.settings.enabled });
  else d.rec = await window.api.rec.set(key === 'sound' ? { sound: !d.rec.settings.sound } : { keepInTray: !d.rec.settings.keepInTray });
  paint();
}

async function click(e) {
  const t = e.target.closest('button, [data-go]'); if (!t) return;
  const { go: page, auto, view, metric, profile, tab, range, mode, opt } = t.dataset;
  if (opt) return flip(opt);
  if (metric) { H.metric = metric; return part('ds-usage', usageCard()); }
  if (profile) { H.profile = profile; return part('ds-profile', profileCard()); }
  if (t.dataset.profileOpen != null) return go('tweaks', { profile: H.profile });
  if (tab || range != null || mode) { if (tab) H.tab = tab; if (range != null) H.range = +range; if (mode) H.mode = mode; return part('ds-activity', activityCard()); }
  if (t.id === 'ds-opt' || t.id === 'ds-opt2') return go('tweaks', { profile: 'Agressivo' });
  if (t.id === 'ds-export') { if (!H.d?.report) return toast('Faça o diagnóstico primeiro.'); const r = await window.api.diag.export(); if (r?.error) toast(r.error); return; }
  if (page) go(page, auto ? { auto: true } : view ? { view } : undefined);
}

Pages.home = {
  title: 'Início', icon: 'home',
  render(r) {
    const first = root !== r; root = r;
    if (first) { r.addEventListener('click', click); load(); watch(!document.hidden); }
    paint();
  },
  onLive: live,
  destroy() { watch(false); root = null; },
};
})();
