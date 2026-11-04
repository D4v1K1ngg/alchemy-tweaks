(() => {
const H = { adv: null, advInfo: null, gpu: null, cpu: null, statics: null, stress: null, stressRun: false, stressSamples: [], lat: null, latRun: false, latPct: 0, timer: null };
let root;

const tempColor = t => (t == null ? 'var(--muted)' : t >= 85 ? 'var(--r-alto)' : t >= 75 ? 'var(--r-exp)' : t >= 65 ? 'var(--r-mod)' : 'var(--r-baixo)');
const VERD = { ok: ['r-baixo', 'OK'], info: ['applied', 'Atenção leve'], warn: ['r-exp', 'Alerta'], unknown: ['ev-none', 'Inconclusivo'] };
const kv = (k, v) => `<div class="kvrow"><span>${k}</span><b>${v}</b></div>`;

function stressChart() {
  const s = H.stressSamples; if (s.length < 2) return '';
  const w = 560, h = 120, pad = 6, mhz = s.map(x => x.mhz), lo = Math.min(...mhz) * 0.97, hi = Math.max(...mhz) * 1.03, tmax = Math.max(s.at(-1).t, 10);
  const X = t => pad + (t / tmax) * (w - 2 * pad), Y = v => h - pad - ((v - lo) / Math.max(1, hi - lo)) * (h - 2 * pad);
  return `<svg class="stress-chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polyline fill="none" stroke="var(--violet)" stroke-width="2" points="${s.map(x => `${X(x.t).toFixed(1)},${Y(x.mhz).toFixed(1)}`).join(' ')}"/></svg>
    <div class="legend"><span>${Math.round(lo / 0.97)}–${Math.round(hi / 1.03)} MHz (clock efetivo)</span><span>${s.at(-1).t.toFixed(0)} s</span></div>`;
}

function advPanel() {
  const a = H.adv;
  if (!a || a.pending) return '<div class="panel inner"><h3>Sensores avançados</h3><div class="muted-note">Iniciando os sensores…</div></div>';
  if (!a.available) return `<div class="panel inner"><h3>Sensores avançados</h3><p class="s">${esc(a.reason || 'Indisponível.')}</p>
    <p class="s">Adiciona a temperatura da CPU, ventoinhas, temperaturas da placa-mãe e leitura de GPUs AMD/Intel. Opcional: instala o LibreHardwareMonitor (código aberto) em <code>vendor/lhm</code> e ele carrega um driver de kernel para ler a CPU.</p></div>`;
  const rows = [...(a.fans || []).map(f => kv(esc(f.name), `${f.rpm} RPM`)), ...(a.board || []).map(b => kv(esc(b.name), `<span style="color:${tempColor(b.temp)}">${b.temp} °C</span>`)),
    ...(a.gpus || []).map(g => kv(esc(g.name), `${g.temp != null ? g.temp + ' °C' : '—'}${g.fanRpm != null ? ` · ${g.fanRpm} RPM` : ''}`))];
  return `<div class="panel inner"><h3>Sensores avançados <span class="badge r-baixo" style="margin-left:6px">ativos${H.advInfo ? ' · ' + esc(H.advInfo.version) : ''}</span></h3>${rows.join('') || '<p class="s">Nenhum sensor de ventoinha ou placa-mãe exposto por este hardware.</p>'}</div>`;
}

function paint() {
  if (!root?.isConnected) return;
  const g = H.gpu, c = H.cpu, st = H.statics;
  $('#hw-gpu', root).innerHTML = !g ? '<div class="muted-note">Lendo a GPU…</div>' : !g.available ? `<div class="muted-note">${esc(g.reason)}</div>` : `
    <div class="hw-top">${ring(Math.min(100, g.temp ?? 0), { size: 108, stroke: 9, color: tempColor(g.temp), label: g.temp != null ? g.temp + '°' : '—', sub: 'temperatura' })}
      <div class="hw-grid">${kv('Placa', esc(g.name))}${kv('Uso', (g.util ?? '—') + '%')}${kv('Clock', `${g.clock ?? '—'} / ${g.clockMax ?? '—'} MHz`)}${kv('Potência', `${g.power ?? '—'} / ${g.powerLimit ?? '—'} W`)}${kv('Memória de vídeo', `${g.vramUsed ?? '—'} / ${g.vramTotal ?? '—'} MB`)}${kv('Ventoinha', g.fan != null ? g.fan + '%' : 'n/d')}</div></div>
    <div class="btnrow">${g.reasons.length ? g.reasons.map(r => `<span class="badge ${/thermal|hw|brake/.test(r.id) ? 'r-alto' : r.id === 'idle' ? 'ev-none' : 'r-mod'}">${esc(r.label)}</span>`).join('') : '<span class="badge r-baixo">Sem limitação ativa</span>'}</div>`;
  $('#hw-cpu', root).innerHTML = !c ? '<div class="muted-note">Lendo a CPU…</div>' : `
    <div class="hw-top">${ring(Math.min(100, c.util ?? 0), { size: 108, stroke: 9, color: 'var(--violet)', label: (c.util ?? 0) + '%', sub: 'uso' })}
      <div class="hw-grid">${kv('Clock efetivo', c.mhz ? `${c.mhz} MHz` : '—')}${kv('Clock nominal', c.base ? `${c.base} MHz` : '—')}${kv('Desempenho', c.perf != null ? `${c.perf}% do nominal` : '—')}${c.temp != null ? kv('Temperatura', `<span style="color:${tempColor(c.temp)}">${c.temp} °C</span>${c.hottestCore != null ? ` <small>(núcleo mais quente ${c.hottestCore} °C)</small>` : ''}`) : ''}${c.power != null ? kv('Potência', `${c.power} W`) : ''}${kv('Threads', c.cores)}</div></div>
    <p class="s">${esc(c.tempNote)}${c.tempZone != null ? ` <b>${c.tempZone} °C</b>` : ''}</p>`;
  const t = st?.timer, b = st?.battery;
  $('#hw-misc', root).innerHTML = `${advPanel()}
    <div class="panel inner"><h3>Resolução do timer do Windows</h3>${!t ? '<div class="muted-note">Lendo…</div>' : `${kv('Atual', `${t.current} ms`)}${kv('Mais fina possível', `${t.finest} ms`)}${kv('Padrão do sistema', `${t.coarse} ms`)}
      <p class="s">Jogos e players pedem uma resolução mais fina enquanto rodam. ${t.current >= 10 ? 'Agora está no padrão (15,6 ms): nenhum programa está pedindo mais precisão.' : `Algum programa já pediu ${t.current} ms: é normal e não precisa de ajuste.`}</p>`}</div>
    ${b?.present ? `<div class="panel inner"><h3>Bateria</h3>${b.error ? `<p class="s">${esc(b.error)}</p>` : `${kv('Desgaste', `<span style="color:${b.wearPct >= 40 ? 'var(--r-alto)' : b.wearPct >= 25 ? 'var(--r-mod)' : 'var(--r-baixo)'}">${b.wearPct}%</span>`)}${kv('Capacidade', `${b.full} / ${b.design} mWh`)}${kv('Ciclos', b.cycles ?? 'n/d')}${kv('Química', esc(b.chemistry || 'n/d'))}
      <p class="s">${b.wearPct >= 40 ? 'Desgaste alto: a autonomia já caiu bastante; considere trocar a bateria.' : b.wearPct >= 25 ? 'Desgaste moderado.' : 'Bateria em bom estado.'}</p>`}</div>` : ''}`;

  const sr = H.stress, lr = H.lat;
  $('#hw-tests', root).innerHTML = `<div class="grid2">
    <div class="panel inner"><h3>Estresse térmico da CPU</h3><p class="s">Coloca todos os núcleos em 100% por 25 s e acompanha o clock. Se ele cair, a CPU está limitando por temperatura ou potência.</p>
      ${H.stressRun ? `${stressChart()}<div class="btnrow"><button class="btn small" id="hw-cancel">Cancelar</button><span class="s">Testando… ${H.stressSamples.at(-1)?.t?.toFixed(0) ?? 0} s</span></div>` : `<div class="btnrow"><button class="btn small" id="hw-stress" ${H.latRun ? 'disabled' : ''}>Iniciar (25 s)</button></div>`}
      ${sr && !H.stressRun ? (sr.error ? `<div class="notice err">${esc(sr.error)}</div>` : sr.cancelled ? '<div class="notice">Cancelado.</div>' : `${stressChart()}<div class="notice"><span class="badge ${VERD[sr.verdict][0]}">${VERD[sr.verdict][1]}</span> ${esc(sr.text)}</div>`) : ''}</div>
    <div class="panel inner"><h3>Latência do sistema</h3><p class="s">Fica 10 s medindo pausas no processador: drivers e programas que “roubam” o núcleo causam travadas e áudio picotando.</p>
      ${H.latRun ? `<div class="mem-bar"><i class="b1" style="width:${H.latPct}%"></i></div><div class="btnrow"><button class="btn small" id="hw-cancel">Cancelar</button></div>` : `<div class="btnrow"><button class="btn small" id="hw-lat" ${H.stressRun ? 'disabled' : ''}>Iniciar (10 s)</button></div>`}
      ${lr && !H.latRun ? (lr.error ? `<div class="notice err">${esc(lr.error)}</div>` : lr.cancelled ? '<div class="notice">Cancelado.</div>' : `<div class="notice"><span class="badge ${VERD[lr.verdict][0]}">${VERD[lr.verdict][1]}</span> ${esc(lr.text)}</div>${kv('Maior pausa', `${(lr.maxUs / 1000).toFixed(2)} ms`)}${kv('Pausas > 0,5 ms', `${lr.buckets.us500} (${lr.perSec500}/s)`)}${kv('Pausas > 1 ms', lr.buckets.ms1)}`) : ''}</div></div>`;
  $('#hw-stress', root)?.addEventListener('click', startStress); $('#hw-lat', root)?.addEventListener('click', startLat);
  root.querySelectorAll('#hw-cancel').forEach(b => (b.onclick = () => window.api.hw.cancel()));
}

async function startStress() {
  if (!(await confirmModal('Teste térmico da CPU?', '<p>Todos os núcleos ficarão em 100% por cerca de 25 segundos. As ventoinhas vão acelerar e o PC pode ficar lento durante o teste.</p><p class="s">Feche jogos e programas pesados antes. Você pode cancelar a qualquer momento.</p>', 'Iniciar'))) return;
  H.stressRun = true; H.stressSamples = []; H.stress = null; paint();
  H.stress = await window.api.hw.stress({ seconds: 25 }); H.stressRun = false; paint();
}
async function startLat() {
  H.latRun = true; H.latPct = 0; H.lat = null; paint();
  H.lat = await window.api.hw.latency({ seconds: 10 }); H.latRun = false; paint();
}

window.api.hw.onEvent(ev => { if (ev.type === 'sample') H.stressSamples.push(ev); if (ev.type === 'progress') H.latPct = ev.pct; if (root?.isConnected) paint(); });

let timerId;
async function poll() {
  const snap = await window.api.hw.snapshot(); if (!root?.isConnected) return;
  H.gpu = snap.gpu; H.cpu = snap.cpu; H.adv = snap.adv; H.advInfo = snap.advInfo; if (!H.stressRun && !H.latRun) paint(); else { /* durante testes o painel de testes controla o repaint */ }
}

Pages.hardware = {
  title: 'Hardware', icon: 'hw',
  render(r) {
    root = r;
    r.innerHTML = `<div class="nw"><div class="page-head"><h1>Hardware</h1><span class="sub-note">Leituras ao vivo (atualiza a cada 3 s) e testes sob demanda</span></div>
      <div class="grid2"><div class="panel"><div class="panel-h"><h3>Placa de vídeo</h3></div><div id="hw-gpu"></div></div><div class="panel"><div class="panel-h"><h3>Processador</h3></div><div id="hw-cpu"></div></div></div>
      <div class="grid2" id="hw-misc" style="margin-top:14px"></div>
      <div class="panel" style="margin-top:14px"><div class="panel-h"><h3>Testes</h3><span>geram carga temporária; nada é alterado no sistema</span></div><div id="hw-tests"></div></div></div>`;
    window.api.hw.sensorsStart(); paint(); poll(); timerId = setInterval(poll, 3000);
    if (!H.statics) window.api.hw.statics().then(s => { H.statics = s; paint(); }); else paint();
  },
  destroy() { clearInterval(timerId); window.api.hw.sensorsStop(); root = null; },
};
})();
