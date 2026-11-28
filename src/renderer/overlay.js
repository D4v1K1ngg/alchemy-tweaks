const q = id => document.getElementById(id);
const set = (id, v, cls = '') => { const e = q(id); if (e.textContent !== v) e.textContent = v; if (e.className !== cls) e.className = cls; };
const heat = (v, warm, hot) => (v >= hot ? 'hot' : v >= warm ? 'warm' : '');

window.overlay.onStyle(({ scale, opacity, metrics: m }) => {
  q('box').style.transform = `scale(${scale})`; q('box').style.background = `rgba(10, 12, 18, ${opacity})`;
  q('head').hidden = !(m.fps || m.low1); q('fps').style.visibility = m.fps ? '' : 'hidden'; q('low').style.visibility = m.low1 ? '' : 'hidden';
  q('graph').style.display = m.graph ? '' : 'none';
  document.querySelectorAll('.row').forEach(r => (r.hidden = !m[r.dataset.m]));
});

window.overlay.onData(d => {
  const f = d.fps;
  set('fpsv', f ? String(f.fps) : '—'); set('lowv', f ? String(f.low1) : '—');
  const s = f?.series || [], hi = Math.max(20, ...s) * 1.1;
  q('line').setAttribute('points', s.map((v, i) => `${(i / Math.max(1, s.length - 1) * 170).toFixed(1)},${(35 - v / hi * 33).toFixed(1)}`).join(' '));
  set('cpu', `${d.cpu}%`, heat(d.cpu, 80, 95));
  set('ram', `${(d.ramUsed / 2 ** 30).toFixed(1)} / ${Math.round(d.ramTotal / 2 ** 30)} GB`, heat(d.ramUsed / d.ramTotal * 100, 80, 92));
  const g = d.gpu;
  set('gpu', g?.util != null ? `${g.util}%` : 'n/d');
  set('temp', g?.temp != null ? `${Math.round(g.temp)} °C` : 'n/d', heat(g?.temp || 0, 75, 85));
  set('power', g?.power != null ? `${Math.round(g.power)} W` : 'n/d');
  set('vram', g?.vramUsed != null ? `${(g.vramUsed / 1024).toFixed(1)} / ${Math.round(g.vramTotal / 1024)} GB` : 'n/d');
  set('note', f ? f.app : d.fpsNote || '');
});
