// Analise detalhada de uma captura (funcoes puras, testadas): escolhe o processo do jogo, calcula percentis, quedas,
// distribuicao, travadinhas com o contexto da hora, junta os sensores e monta medias e o relatorio HTML.
const pmon = require('./presentmon');
const { IGNORE } = require('./overlay-core');

const r1 = x => (x == null ? null : Math.round(x * 10) / 10), r2 = x => (x == null ? null : Math.round(x * 100) / 100);
const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const pctl = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
const col = (r, ...n) => { for (const k of n) { const v = parseFloat(r[k.toLowerCase()]); if (Number.isFinite(v)) return v; } return null; };

// o jogo = o preferido, senao o processo com mais quadros (ignorando area de trabalho e afins); so a "tela" principal dele
function pickProcess(rows, prefer = null) {
  const count = (list, key) => { const m = new Map(); for (const r of list) { const k = r[key]; if (k != null) m.set(k, (m.get(k) || 0) + 1); } return [...m].sort((a, b) => b[1] - a[1]); };
  const apps = count(rows, 'application').filter(([a]) => !IGNORE.test(a));
  if (!apps.length && !rows.some(r => r.application)) return { process: null, rows };
  const app = (prefer && apps.find(([a]) => a.toLowerCase() === prefer.toLowerCase())?.[0]) || apps[0]?.[0];
  if (!app) return { process: null, rows: [] };
  const mine = rows.filter(r => r.application === app), chain = count(mine, 'swapchainaddress')[0]?.[0];
  return { process: app, rows: chain == null ? mine : mine.filter(r => r.swapchainaddress === chain) };
}

const HIST = [4, 5, 6, 6.94, 8.33, 10, 12.5, 16.67, 20, 25, 33.33, 50, 100];   // limites das faixas de frametime (ms)
const THRESHOLDS = [30, 60, 120, 144, 240];
const CURVE = [0.01, 0.05, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.95, 0.97, 0.98, 0.99, 0.995, 0.999];

function analyze(allRows, { refreshHz = null, sensors = [], prefer = null } = {}) {
  const picked = pickProcess(allRows, prefer);
  const rows = picked.rows.filter(r => { const v = col(r, 'MsBetweenPresents', 'FrameTime'); return v != null && v > 0 && v < 5000; });
  const base = pmon.analyze(rows, { refreshHz });
  if (!base.ok) return { ...base, process: picked.process };
  const ft = rows.map(r => col(r, 'MsBetweenPresents', 'FrameTime')), sorted = [...ft].sort((a, b) => a - b), n = ft.length, total = ft.reduce((a, b) => a + b, 0);
  const lowFps = p => r1(1000 / mean(sorted.slice(n - Math.max(1, Math.ceil(n * p)))));
  const avg = total / n, std = Math.sqrt(ft.reduce((a, v) => a + (v - avg) ** 2, 0) / n);
  const variation = mean(ft.slice(1).map((v, i) => Math.abs(v - ft[i])));
  // linha do tempo: ate ~1500 pontos, guardando o pior quadro de cada fatia (os picos nunca somem)
  const step = Math.max(1, Math.ceil(n / 1500)), timeline = [], times = []; let t = 0;
  for (let i = 0; i < n; i++) { times.push(t / 1000); t += ft[i]; }
  for (let i = 0; i < n; i += step) { let w = i; for (let j = i + 1; j < Math.min(n, i + step); j++) if (ft[j] > ft[w]) w = j; timeline.push([r2(times[w]), r2(ft[w])]); }
  const hist = HIST.concat(Infinity).map((hi, i) => ({ lo: i ? HIST[i - 1] : 0, hi: Number.isFinite(hi) ? hi : null, pct: 0 }));
  for (const v of ft) { let i = HIST.findIndex(h => v <= h); if (i < 0) i = HIST.length; hist[i].pct += 1; }
  hist.forEach(h => (h.pct = r2(h.pct / n * 100)));
  const below = THRESHOLDS.map(fps => { const ms = ft.reduce((a, v) => a + (v > 1000 / fps + 1e-9 ? v : 0), 0); return { fps, seconds: r1(ms / 1000), pct: r1(ms / total * 100) }; });
  // travadinhas: quadros muito acima da mediana, com o que CPU, GPU e sensores mostravam naquele instante
  const med = base.ftP50, limit = Math.max(med * 2.5, med + 8), near = s => (sensors.length ? sensors.reduce((b, x) => (Math.abs(x.t - s) < Math.abs(b.t - s) ? x : b)) : null);
  const events = [];
  for (let i = 0; i < n; i++) if (ft[i] > limit) {
    const s = near(times[i]);
    events.push({ t: r2(times[i]), ft: r1(ft[i]), cpuBusy: r1(col(rows[i], 'MsCPUBusy', 'CPUBusy')), gpuBusy: r1(col(rows[i], 'MsGPUBusy', 'GPUBusy')), gpu: s?.gpu ?? null, temp: s?.temp ?? null, limit: s?.limit ?? null, cpu: s?.cpu ?? null, cpumax: s?.cpumax ?? null });
  }
  const worstEvents = [...events].sort((a, b) => b.ft - a.ft).slice(0, 60).sort((a, b) => a.t - b.t);
  const stat = k => { const v = sensors.map(s => s[k]).filter(x => typeof x === 'number'); return v.length ? { avg: r1(mean(v)), max: r1(Math.max(...v)) } : null; };
  const limits = sensors.map(s => s.limit).filter(l => l && l !== 'Nenhum');
  return {
    ...base, process: picked.process,
    fps02Low: lowFps(0.002), fpsMin: r1(1000 / sorted[n - 1]), fpsMax: r1(1000 / sorted[0]), fpsP95: r1(1000 / pctl(sorted, 0.95)), fpsP99: r1(1000 / pctl(sorted, 0.99)),
    ftP95: r2(pctl(sorted, 0.95)), ftStd: r2(std), ftVar: r2(variation),
    timeline, hist, below, curve: CURVE.map(p => [r1(p * 100), r2(pctl(sorted, p))]), events: worstEvents, eventCount: events.length,
    sensors, sensorSummary: sensors.length ? { gpu: stat('gpu'), temp: stat('temp'), clock: stat('clock'), power: stat('power'), cpu: stat('cpu'), cpumax: stat('cpumax'), ram: stat('ram'),
      limited: limits.length ? { pct: r1(limits.length / sensors.length * 100), main: [...new Set(limits)].join(', ') } : null } : null,
  };
}

// media de varias rodadas (reduz o ruido): media simples das metricas de cada rodada
const AVG_KEYS = ['fpsAvg', 'fps1Low', 'fps02Low', 'fps01Low', 'fpsMin', 'fpsMax', 'fpsP95', 'fpsP99', 'ftAvg', 'ftP50', 'ftP95', 'ftP99', 'ftP999', 'ftMax', 'ftStd', 'ftVar', 'cpuBusy', 'gpuBusy', 'stutterPct'];
function average(list) {
  const out = {};
  for (const k of AVG_KEYS) { const v = list.map(r => r[k]).filter(x => typeof x === 'number'); out[k] = v.length ? r2(mean(v)) : null; }
  const spread = list.map(r => r.fpsAvg);
  out.spreadPct = out.fpsAvg ? r1((Math.max(...spread) - Math.min(...spread)) / out.fpsAvg * 100) : null;
  out.frames = list.reduce((a, r) => a + r.frames, 0); out.seconds = r1(list.reduce((a, r) => a + r.seconds, 0)); out.stutters = list.reduce((a, r) => a + r.stutters, 0);
  out.curve = list[0].curve?.map(([p], i) => [p, r2(mean(list.map(r => r.curve[i][1])))]);
  return out;
}

// relatorio HTML autocontido
function report(r) {
  const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const line = (pts, label) => {
    if (!pts || pts.length < 2) return '';
    const w = 900, h = 200, maxX = pts[pts.length - 1][0] || 1, maxY = Math.max(...pts.map(p => p[1])) * 1.1 || 1;
    return `<h3>${label}</h3><svg viewBox="0 0 ${w} ${h + 18}" width="100%"><polyline fill="none" stroke="#2a78d6" stroke-width="1.5" points="${pts.map(([x, y]) => `${(x / maxX * w).toFixed(1)},${(h - y / maxY * h).toFixed(1)}`).join(' ')}"/><text x="0" y="12" font-size="12" fill="#666">máx ${Math.round(maxY / 1.1 * 10) / 10}</text><text x="${w}" y="${h + 14}" font-size="12" fill="#666" text-anchor="end">${Math.round(maxX)}</text></svg>`;
  };
  const rows = [['FPS médio', r.fpsAvg], ['1% low', r.fps1Low], ['0,2% low', r.fps02Low], ['0,1% low', r.fps01Low], ['FPS mínimo', r.fpsMin], ['FPS máximo', r.fpsMax], ['Frametime P95 (ms)', r.ftP95], ['Frametime P99 (ms)', r.ftP99], ['Frametime P99,9 (ms)', r.ftP999], ['Desvio padrão (ms)', r.ftStd], ['Variação entre quadros (ms)', r.ftVar], ['Quadros', r.frames], ['Duração (s)', r.seconds], ['Travadinhas', r.eventCount ?? r.stutters]];
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>${e(r.name)}</title><style>body{font:14px/1.5 "Segoe UI",sans-serif;max-width:960px;margin:32px auto;padding:0 16px;color:#1c2130}table{border-collapse:collapse;margin:12px 0}td,th{border:1px solid #ddd;padding:5px 12px;text-align:left}</style>
<h1>${e(r.name)}</h1><p>${e(r.process)} · ${e(new Date(r.at).toLocaleString('pt-BR'))}${r.note ? ` · ${e(r.note)}` : ''}</p><p><b>${e(r.title)}</b></p>
<table>${rows.map(([k, v]) => `<tr><th>${k}</th><td>${v ?? '—'}</td></tr>`).join('')}</table>${line(r.timeline, 'Frametime (ms) ao longo do tempo (s)')}${line(r.curve, 'Frametime (ms) por percentil')}
${r.events?.length ? `<h3>Travadinhas</h3><table><tr><th>Instante (s)</th><th>Quadro (ms)</th><th>CPU (ms)</th><th>GPU (ms)</th><th>GPU %</th><th>Temp.</th></tr>${r.events.map(v => `<tr><td>${v.t}</td><td>${v.ft}</td><td>${v.cpuBusy ?? '—'}</td><td>${v.gpuBusy ?? '—'}</td><td>${v.gpu ?? '—'}</td><td>${v.temp ?? '—'}</td></tr>`).join('')}</table>` : ''}
<p style="color:#888">Gerado pelo Alchemy Tweaks com dados do PresentMon.</p></html>`;
}

const DURATION_MAX = 600, HOTKEYS = ['Control+Shift+P', 'Control+Shift+F11', 'Alt+F9', 'Control+Alt+P'];
const DEFAULTS = { hotkey: HOTKEYS[0], duration: 60, delay: 3, rounds: 1, sound: true, keepInTray: false };
function sanitize(s = {}) {
  const int = (v, a, b, d) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, Math.round(+v))) : d);
  const dur = int(s.duration, 0, DURATION_MAX, DEFAULTS.duration);   // 0 = ate apertar o atalho de novo
  return { hotkey: HOTKEYS.includes(s.hotkey) ? s.hotkey : DEFAULTS.hotkey, duration: dur && dur < 5 ? 5 : dur, delay: int(s.delay, 0, 30, DEFAULTS.delay), rounds: int(s.rounds, 1, 5, 1), sound: s.sound !== false, keepInTray: !!s.keepInTray };
}

module.exports = { pickProcess, analyze, average, report, sanitize, HOTKEYS, DEFAULTS, DURATION_MAX, HIST, THRESHOLDS };
