(() => {
const GRADE_COLOR = { 'A+': '#34d399', A: '#4ade80', B: '#a3e635', C: '#facc15', D: '#fb923c', F: '#f87171' };
const PHASE = { idle: ['Latência em repouso', '#38bdf8'], down: ['Carga de download', '#7c6cf0'], up: ['Carga de upload', '#e8b64c'] };
const FIX_TWEAKS = ['72', '74', '77', '78', '84'];   // mesmos tweaks de rede do original

// estado sobrevive a troca de pagina
const N = { quick: null, result: null, running: false, samples: [], phase: null, quickBusy: false };
let root;

const fmt = v => (v == null ? '—' : v.toFixed(1));
const mediaLabel = (a) => /native 802\.11|wireless|wi-?fi/i.test(a.media + a.desc) ? 'Wi‑Fi' : /802\.3/.test(a.media) ? 'Ethernet' : a.media || '—';

function drawGraph() {
  const c = $('#nw-graph', root); if (!c) return;
  const dpr = devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
  c.width = w * dpr; c.height = h * dpr;
  const g = c.getContext('2d'); g.scale(dpr, dpr); g.clearRect(0, 0, w, h);
  const s = N.samples; if (!s.length) { g.fillStyle = '#8b95ab'; g.font = '13px Segoe UI'; g.fillText('Execute o teste para ver a latência sob carga em tempo real.', 16, h / 2); return; }
  const max = Math.max(20, ...s.map(x => x.ms)) * 1.15, pad = 24;
  g.strokeStyle = '#ffffff10'; g.fillStyle = '#8b95ab'; g.font = '11px Segoe UI'; g.lineWidth = 1;
  for (let i = 0; i <= 4; i++) { const y = pad / 2 + (h - pad) * (1 - i / 4); g.beginPath(); g.moveTo(34, y); g.lineTo(w, y); g.stroke(); g.fillText(Math.round(max * i / 4) + 'ms', 0, y + 4); }
  const x = i => 38 + (w - 46) * (i / Math.max(1, N.total - 1)), y = v => pad / 2 + (h - pad) * (1 - v / max);
  let seg = [];
  const flush = () => {
    if (!seg.length) return; const col = PHASE[seg[0].phase][1];
    g.beginPath(); seg.forEach((p, k) => (k ? g.lineTo(x(p.i), y(p.ms)) : g.moveTo(x(p.i), y(p.ms))));
    g.strokeStyle = col; g.lineWidth = 2; g.lineJoin = 'round'; g.stroke();
    g.lineTo(x(seg.at(-1).i), h - pad / 2); g.lineTo(x(seg[0].i), h - pad / 2); g.fillStyle = col + '22'; g.fill(); seg = [];
  };
  s.forEach((p, i) => { p.i = i; if (seg.length && seg[0].phase !== p.phase) { const last = seg.at(-1); flush(); seg = [last]; } seg.push(p); });
  flush();
}

function paintQuick() {
  const box = $('#nw-quick', root); if (!box) return;
  const q = N.quick;
  if (N.quickBusy) { box.innerHTML = '<div class="muted-note">Medindo roteador, Cloudflare e Google…</div>'; return; }
  if (!q) { box.innerHTML = '<div class="muted-note">Clique em “Teste rápido” para medir ping, jitter e perda de pacotes.</div>'; return; }
  box.innerHTML = `<div class="ping-grid">${q.results.map(r => `<div class="ping"><div class="k">${esc(r.label)} <small>${esc(r.host)}</small></div>
      <div class="v">${r.ok ? fmt(r.avg) + '<small> ms</small>' : 'sem resposta'}</div>
      <div class="s">mín ${fmt(r.min)} · máx ${fmt(r.max)} · jitter ${fmt(r.jitter)} · perda ${r.loss}%</div></div>`).join('')}</div>`;
}

function paintAdapters() {
  const box = $('#nw-adapters', root); if (!box) return;
  const a = N.quick?.adapters;
  box.innerHTML = a?.length ? a.map(x => `<div class="adp"><div><b>${esc(x.name)}</b> <span class="chip">${esc(mediaLabel(x))}</span></div>
    <div class="s">${esc(x.desc)}</div><div class="s">${esc(x.speed || '')} · DNS ${esc((x.dns || []).join(', ') || '—')}</div></div>`).join('') +
    (N.quick.gateway ? `<div class="s" style="margin-top:6px">Gateway: ${esc(N.quick.gateway)}</div>` : '') : '<div class="muted-note">Sem dados ainda.</div>';
}

function paintResult() {
  const box = $('#nw-result', root); if (!box) return;
  const r = N.result;
  if (N.running) {
    const ph = PHASE[N.phase]; box.innerHTML = `<div class="running"><i style="background:${ph?.[1]}"></i><div><b>${ph ? ph[0] : 'Iniciando'}…</b><div class="s">Não use a rede durante o teste (≈ 20 s).</div></div><button class="btn small" id="nw-cancel">Cancelar</button></div>`;
    $('#nw-cancel', root).onclick = () => window.api.netCancel(); return;
  }
  if (!r) { box.innerHTML = ''; return; }
  if (r.error) { box.innerHTML = `<div class="notice err">${esc(r.error)}</div>`; return; }
  if (r.cancelled) { box.innerHTML = '<div class="notice">Teste cancelado.</div>'; return; }
  const a = r.analysis, col = GRADE_COLOR[r.grade];
  const list = (t, arr) => arr?.length ? `<h4>${t}</h4><ul>${arr.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '';
  box.innerHTML = `<div class="grade-row">
      <div class="grade" style="--c:${col}"><b>${r.grade}</b><span>${esc(r.description)}</span></div>
      <div class="metrics">
        <div><span>Repouso</span><b>${fmt(r.idle.avg)} ms</b><small>jitter ${fmt(r.idle.jitter)}</small></div>
        <div><span>Sob download</span><b>${fmt(r.down.avg)} ms</b><small>+${fmt(r.downloadBloat)} · ${r.mbps.down} Mbps</small></div>
        <div><span>Sob upload</span><b>${fmt(r.up.avg)} ms</b><small>+${fmt(r.uploadBloat)} · ${r.mbps.up} Mbps</small></div>
      </div></div>
    <div class="diag"><p class="lead">${esc(a.summary)}</p>${list('Diagnóstico', a.causes)}${list('O que verificar', a.check)}${list('Solução recomendada', a.fix)}${list('Benefícios esperados', a.gain)}
      ${a.note ? `<p class="s">${esc(a.note)}</p>` : ''}
      <div class="btnrow">${aiButton('Analise o resultado do teste de internet que acabei de fazer.')}</div>
      ${a.canFixLocal ? `<button class="btn primary" id="nw-fix">Aplicar correção local de rede (${FIX_TWEAKS.length} tweaks)</button>` : ''}</div>`;
  $('#nw-fix', root)?.addEventListener('click', () => { go('tweaks', { select: FIX_TWEAKS }); });
}

async function runQuick() {
  N.quickBusy = true; paintQuick(); $('#nw-quick-btn', root).disabled = true;
  try { N.quick = await window.api.netQuick(); } catch (e) { toast('Falha no teste rápido: ' + e.message); }
  N.quickBusy = false; if (root?.isConnected) { paintQuick(); paintAdapters(); $('#nw-quick-btn', root).disabled = false; }
}

async function runBloat() {
  if (N.running) return;
  N.running = true; N.result = null; N.samples = []; N.total = 125; N.phase = 'idle';
  paintResult(); drawGraph(); $('#nw-bloat-btn', root).disabled = true;
  N.result = await window.api.netBloat();
  N.running = false;
  if (root?.isConnected) { paintResult(); $('#nw-bloat-btn', root).disabled = false; drawGraph(); }
}

window.api.onNetEvent(ev => {
  if (ev.type === 'phase') N.phase = ev.phase;
  if (ev.type === 'sample') { N.samples.push({ phase: ev.phase, ms: ev.ms }); N.total = Math.max(N.total || 0, N.samples.length + 5); }
  if (root?.isConnected) { if (ev.type === 'phase') paintResult(); drawGraph(); }
});

Pages.network = {
  title: 'Rede', icon: 'net',
  render(r) {
    root = r;
    r.innerHTML = `<div class="nw">
      <div class="page-head"><h1>Rede</h1><span class="sub-note">Diagnóstico somente leitura — nada é alterado no sistema</span></div>
      <div class="grid2">
        <div class="panel"><div class="panel-h"><h3>Teste rápido</h3><button class="btn small" id="nw-quick-btn">Medir agora</button></div><div id="nw-quick"></div></div>
        <div class="panel"><div class="panel-h"><h3>Conexão</h3></div><div id="nw-adapters"></div></div>
      </div>
      <div class="panel" style="margin-top:14px">
        <div class="panel-h"><div><h3>Bufferbloat</h3><div class="s">Mede quanto a latência sobe quando a linha está saturada (download e upload).</div></div>
          <button class="btn primary" id="nw-bloat-btn">Iniciar teste</button></div>
        <canvas id="nw-graph" class="graph"></canvas>
        <div class="legend">${Object.values(PHASE).map(([n, c]) => `<span><i style="background:${c}"></i>${n}</span>`).join('')}</div>
        <div id="nw-result"></div>
      </div>
      <button class="link" id="nw-adv" style="margin-top:10px">Avançado: MTU da rede, firewall e prioridade por jogo ›</button></div>`;
    $('#nw-adv', r).onclick = () => go('advanced');
    $('#nw-quick-btn', r).onclick = runQuick; $('#nw-bloat-btn', r).onclick = runBloat;
    $('#nw-bloat-btn', r).disabled = N.running;
    paintQuick(); paintAdapters(); paintResult(); drawGraph();
    if (!N.quick && !N.quickBusy) runQuick();
  },
  destroy() { root = null; },
};
})();
