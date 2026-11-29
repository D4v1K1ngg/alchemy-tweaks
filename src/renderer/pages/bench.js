(() => {
const B = { hist: null, running: false, step: null, label: '' };
const STEPS = { cpu: 'CPU', mem: 'Memória', disk: 'Disco', latency: 'Timer', done: 'Concluído' };
let root;

const METRICS = [
  ['cpu', 'CPU · SHA-256 (1 núcleo)', h => h.cpu, 'MB/s'],
  ['mem', 'Memória · cópia', h => h.mem, 'GB/s'],
  ['write', 'Disco · escrita sequencial', h => h.write, 'MB/s'],
  ['read', 'Disco · leitura (cache do SO)', h => h.read, 'MB/s'],
  ['latAvg', 'Timer · atraso médio de 1 ms', h => h.latency.avg, 'ms'],
  ['latP99', 'Timer · p99', h => h.latency.p99, 'ms'],
];
const fmtDelta = d => d == null ? '' : `<span class="delta ${d > 1 ? 'up' : d < -1 ? 'down' : ''}">${d > 0 ? '+' : ''}${d}%</span>`;
const fmtDate = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function paint() {
  if (!root?.isConnected) return;
  const h = B.hist, last = h?.at(-1);
  $('#bn-run', root).disabled = B.running;
  $('#bn-state', root).innerHTML = B.running ? `<div class="running"><i style="background:var(--violet)"></i><div><b>Medindo: ${STEPS[B.step] || 'iniciando'}…</b><div class="s">Não use o PC durante o teste (≈ 12 s).</div></div></div>` : '';
  $('#bn-cards', root).innerHTML = last ? METRICS.map(([k, name, get, unit]) => `<div class="panel bn-card"><div class="k">${name}</div><div class="v">${get(last)}<small> ${unit}</small></div>${fmtDelta(last.delta?.[k])}</div>`).join('') : '<div class="muted-note">Rode a primeira medição para criar a baseline (antes de aplicar tweaks).</div>';
  $('#bn-hist', root).innerHTML = h?.length ? `<table class="tbl"><thead><tr><th>Medição</th><th>Data</th><th>Tweaks</th><th>CPU</th><th>RAM</th><th>Escrita</th><th>Timer (ms)</th></tr></thead><tbody>${[...h].reverse().map(x => `<tr><td><b>${esc(x.label)}</b>${x.base ? ' <span class="badge applied">baseline</span>' : ''}</td><td>${fmtDate(x.at)}</td><td>${x.applied}</td>
    <td>${x.cpu} ${fmtDelta(x.delta?.cpu)}</td><td>${x.mem} ${fmtDelta(x.delta?.mem)}</td><td>${x.write} ${fmtDelta(x.delta?.write)}</td><td>${x.latency.avg} ${fmtDelta(x.delta?.latAvg)}</td></tr>`).join('')}</tbody></table>` : '';
  $('#bn-clear', root).hidden = !h?.length;
  $('#bn-ai', root).innerHTML = h?.length && !B.running ? aiButton('Analise o meu último benchmark.') : '';
}

async function run() {
  B.running = true; B.step = 'cpu'; paint();
  const r = await window.api.bench.run({ label: $('#bn-label', root)?.value });
  B.running = false;
  if (r.error) toast(r.error); else { B.hist = r.history; toast('Benchmark concluído.'); if ($('#bn-label', root)) $('#bn-label', root).value = ''; }
  paint();
}

window.api.bench.onEvent(ev => { B.step = ev.step; if (root?.isConnected) paint(); });

Pages.bench = {
  title: 'Benchmark', icon: 'bench',
  async render(r) {
    root = r;
    r.innerHTML = `<div class="nw"><div class="page-head"><h1>Benchmark antes/depois</h1><span class="sub-note">Compare o PC antes e depois de aplicar tweaks</span></div>
      <div class="panel"><div class="bn-bar"><input id="bn-label" class="inp" placeholder="Nome da medição (ex: depois do perfil E-sport)" maxlength="40"><button class="btn primary" id="bn-run">Rodar benchmark</button><button class="btn ghost" id="bn-clear" hidden>Limpar histórico</button><span id="bn-ai"></span></div>
        <p class="s">A primeira medição vira a <b>baseline</b>; as seguintes mostram a variação (%) contra ela. São micro-testes sintéticos: use para ver tendência, não como nota absoluta. O timer mede a precisão real de <code>setTimeout(1)</code> — onde tweaks de timer aparecem.</p>
        <div id="bn-state"></div></div>
      <div id="bn-cards" class="bn-grid"></div><div class="panel" style="margin-top:14px;padding:6px 12px"><div id="bn-hist"></div></div></div>`;
    $('#bn-run', r).onclick = run;
    $('#bn-clear', r).onclick = async () => { if (await confirmModal('Limpar histórico?', '<p>Apaga todas as medições, inclusive a baseline.</p>', 'Limpar')) { B.hist = await window.api.bench.clear(); paint(); } };
    paint(); B.hist = await window.api.bench.history(); paint();
  },
  destroy() { root = null; },
};
})();
