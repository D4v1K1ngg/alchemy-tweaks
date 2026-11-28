const box = document.getElementById('box'), rows = document.getElementById('rows'), note = document.getElementById('note');
let nodes = {}, scale = 1, sent = '';

const heat = (v, warm, hot) => (v == null ? '' : v >= hot ? 'hot' : v >= warm ? 'warm' : '');
const has = v => v != null && !Number.isNaN(v);
const val = (v, unit, round = true) => (has(v) ? `${round ? Math.round(v) : v}${unit}` : 'n/d');
const gb = (used, total, div) => (has(used) ? `${(used / div).toFixed(1)} / ${Math.round(total / div)} GB` : 'n/d');
const dur = s => `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ''}${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
// cada item devolve [texto, classe de alerta]
const FORMAT = {
  fps: d => [d.fps ? String(d.fps.fps) : '—'], low1: d => [d.fps ? String(d.fps.low1) : '—'], low01: d => [d.fps ? String(d.fps.low01) : '—'], avg: d => [d.fps ? String(d.fps.avg) : '—'],
  minmax: d => [d.fps ? `${d.fps.min} / ${d.fps.max}` : '—'], ft: d => [d.fps ? `${d.fps.ft.toFixed(1)} ms` : '—'],
  gpu: d => [val(d.gpu?.util, '%')], temp: d => [val(d.gpu?.temp, ' °C'), heat(d.gpu?.temp, 75, 85)], gclock: d => [val(d.gpu?.clock, ' MHz')], mclock: d => [val(d.gpu?.memClock, ' MHz')], fan: d => [val(d.gpu?.fan, '%')],
  power: d => [val(d.gpu?.power, ' W')], powerpct: d => { const g = d.gpu, p = g && has(g.power) && g.powerLimit ? g.power / g.powerLimit * 100 : null; return [val(p, '%'), heat(p, 95, 101)]; },
  memutil: d => [val(d.gpu?.memUtil, '%')], enc: d => [val(d.gpu?.encoder, '%')], limit: d => [d.gpu?.limit || 'n/d', d.gpu?.limit === 'Temperatura' || d.gpu?.limit === 'Hardware' ? 'hot' : ''],
  cpu: d => [`${d.cpu}%`, heat(d.cpu, 80, 95)], cpumax: d => [`${d.cpumax}%`, heat(d.cpumax, 85, 97)],
  ram: d => [gb(d.ramUsed, d.ramTotal, 2 ** 30), heat(d.ramUsed / d.ramTotal * 100, 80, 92)], vram: d => [gb(d.gpu?.vramUsed, d.gpu?.vramTotal, 1024), heat(d.gpu?.vramUsed / d.gpu?.vramTotal * 100, 85, 96)],
  clock: d => [new Date(d.now).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })], session: d => [d.fps ? dur(d.fps.seconds) : '—'],
};

function report() {
  const r = box.getBoundingClientRect(), k = `${Math.ceil(r.width)}x${Math.ceil(r.height)}`;
  if (k !== sent) { sent = k; window.overlay.size(r.width, r.height); }
}

window.overlay.onStyle(s => {
  scale = s.scale; box.className = `${s.layout}${s.outline ? ' outline' : ''}${s.warn ? ' warn' : ''}`;
  box.style.transform = `scale(${scale})`; box.style.fontFamily = `"${s.fontName}", "Segoe UI", sans-serif`;
  const n = parseInt(s.colors.bg.slice(1), 16);
  box.style.background = `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${s.opacity})`;
  box.style.border = `1px solid rgba(255, 255, 255, ${s.opacity * 0.14})`;
  Object.entries(s.colors).forEach(([k, v]) => document.documentElement.style.setProperty(`--${k}`, v));
  nodes = {}; rows.replaceChildren();
  for (const [key, group, label] of s.items) {
    if (!s.metrics[key]) continue;
    if (key === 'graph') {
      rows.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 170 36" preserveAspectRatio="none"><polyline fill="none" stroke="var(--graph)" stroke-width="1.5" points=""/></svg>');
      nodes.graph = rows.lastElementChild.firstElementChild; continue;
    }
    const el = document.createElement('div'); el.className = `it ${group}${key === 'fps' ? ' big' : ''}`;
    const l = document.createElement('span'), v = document.createElement('b'); l.textContent = label; v.textContent = '—'; el.append(l, v); rows.append(el); nodes[key] = v;
  }
  sent = ''; report();
});

window.overlay.onData(d => {
  for (const [key, node] of Object.entries(nodes)) {
    if (key === 'graph') {
      const s = d.fps?.series || [], hi = Math.max(20, ...s) * 1.1;
      node.setAttribute('points', s.map((v, i) => `${(i / Math.max(1, s.length - 1) * 170).toFixed(1)},${(35 - v / hi * 33).toFixed(1)}`).join(' '));
      continue;
    }
    const [text, cls = ''] = FORMAT[key](d);
    if (node.textContent !== text) node.textContent = text;
    if (node.className !== cls) node.className = cls;
  }
  box.classList.toggle('waiting', !d.fps && !!d.fpsNote);
  note.textContent = d.fps ? d.fps.app : d.fpsNote || '';
  note.hidden = !note.textContent;
  report();
});
