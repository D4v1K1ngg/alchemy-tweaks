// Graficos em SVG para a analise de capturas: linha com cursor e dica, zoom arrastando, e barras horizontais.
// Um eixo por grafico; cores categoricas fixas (paleta validada para os dois temas).
const Charts = (() => {
  const PALETTE = { light: ['#2a78d6', '#eb6834', '#1baf7a', '#eda100'], dark: ['#3987e5', '#d95926', '#199e70', '#c98500'] };
  const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const color = i => PALETTE[Theme.current() === 'light' ? 'light' : 'dark'][i % 4];
  const nice = v => { const p = 10 ** Math.floor(Math.log10(v || 1)); return [1, 2, 2.5, 5, 10].map(m => m * p).find(x => x >= v); };
  const fmt = v => (Math.abs(v) >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('pt-BR');

  // series: [{ name, points: [[x, y]], color? }]; opts: { height, unit, xUnit, zoom, yZero, range }
  function line(box, series, opts = {}) {
    const H = opts.height || 180, L = 46, R = 10, T = 8, B = 20;
    let range = opts.range || null;
    const draw = () => {
      const W = Math.max(300, box.clientWidth || 700), pts = series.map(s => (range ? s.points.filter(p => p[0] >= range[0] && p[0] <= range[1]) : s.points));
      const all = pts.flat(); if (all.length < 2) { box.innerHTML = '<div class="muted-note">Sem dados suficientes.</div>'; return; }
      const x0 = range ? range[0] : Math.min(...all.map(p => p[0])), x1 = range ? range[1] : Math.max(...all.map(p => p[0]));
      let lo = opts.yZero === false ? Math.min(...all.map(p => p[1])) : 0, hi = Math.max(...all.map(p => p[1]));
      if (opts.yZero === false) { const pad = (hi - lo) * 0.1 || 1; lo = Math.max(0, Math.floor(lo - pad)); hi += pad; }
      const step = nice((hi - lo) / 4 || 1), top = lo + step * Math.max(1, Math.ceil((hi - lo) / step));
      const X = v => L + (v - x0) / (x1 - x0 || 1) * (W - L - R), Y = v => T + (1 - (v - lo) / (top - lo)) * (H - T - B);
      let grid = ''; for (let v = lo; v <= top + 1e-9; v += step) grid += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${css('--line')}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${fmt(v)}</text>`;
      let xt = ''; for (let i = 0; i <= 5; i++) { const v = x0 + (x1 - x0) * i / 5; xt += `<text x="${X(v)}" y="${H - 5}" text-anchor="${i === 0 ? 'start' : i === 5 ? 'end' : 'middle'}">${fmt(v)}${opts.xUnit || ''}</text>`; }
      box.innerHTML = `${series.length > 1 ? `<div class="legend">${series.map((s, i) => `<span><i style="background:${s.color || color(i)}"></i>${esc(s.name)}</span>`).join('')}</div>` : ''}
        <div class="ch-wrap"><svg class="ch" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${grid}${xt}${pts.map((p, i) => `<polyline fill="none" stroke="${series[i].color || (series.length > 1 ? color(i) : css('--ink'))}" stroke-width="${p.length > 600 ? 1.2 : 2}" stroke-linejoin="round" points="${p.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ')}"/>`).join('')}
        <line class="ch-cur" y1="${T}" y2="${H - B}" stroke="${css('--muted')}" visibility="hidden"/><rect class="ch-sel" y="${T}" height="${H - T - B}" width="0" fill="${color(0)}" opacity=".18"/></svg><div class="ch-tip" hidden></div></div>
        ${opts.zoom ? `<div class="ch-hint">Arraste sobre o gráfico para ampliar um trecho.${range ? ' <button class="link ch-reset">Ver tudo</button>' : ''}</div>` : ''}`;
      const svg = box.querySelector('svg'), cur = svg.querySelector('.ch-cur'), sel = svg.querySelector('.ch-sel'), tip = box.querySelector('.ch-tip');
      const xAt = e => { const r = svg.getBoundingClientRect(), px = Math.min(W - R, Math.max(L, (e.clientX - r.left) * W / r.width)); return [px, x0 + (px - L) / (W - L - R) * (x1 - x0)]; };
      let drag = null;
      svg.onmousemove = e => {
        const [px, v] = xAt(e); cur.setAttribute('x1', px); cur.setAttribute('x2', px); cur.setAttribute('visibility', 'visible');
        const rows = pts.map((p, i) => { if (!p.length) return ''; let best = p[0]; for (const q of p) if (Math.abs(q[0] - v) < Math.abs(best[0] - v)) best = q; return `<div><i style="background:${series[i].color || color(i)}"></i>${series.length > 1 ? `${esc(series[i].name)}: ` : ''}<b>${fmt(best[1])}${opts.unit || ''}</b></div>`; }).join('');
        tip.innerHTML = `<small>${fmt(v)}${opts.xUnit || ''}</small>${rows}`; tip.hidden = false; tip.style.left = `${Math.min(px + 10, W - 170)}px`;
        if (drag != null) { sel.setAttribute('x', Math.min(drag[0], px)); sel.setAttribute('width', Math.abs(px - drag[0])); }
      };
      svg.onmouseleave = () => { tip.hidden = true; cur.setAttribute('visibility', 'hidden'); };
      if (opts.zoom) {
        svg.onmousedown = e => { drag = xAt(e); e.preventDefault(); };
        svg.onmouseup = e => { if (!drag) return; const end = xAt(e); const a = Math.min(drag[1], end[1]), b = Math.max(drag[1], end[1]); const wide = Math.abs(end[0] - drag[0]) > 8; drag = null; sel.setAttribute('width', 0); if (wide) { range = [a, b]; draw(); opts.onZoom?.(range); } };
        box.querySelector('.ch-reset')?.addEventListener('click', () => { range = null; draw(); opts.onZoom?.(null); });
      }
    };
    draw();
  }

  // barras horizontais: itens [{ label, value (0-100), text }]
  const bars = (box, items) => { const hi = Math.max(1, ...items.map(i => i.value)); box.innerHTML = items.map(i => `<div class="ch-bar"><span>${esc(i.label)}</span><div><i style="width:${(i.value / hi * 100).toFixed(1)}%;background:${color(0)}"></i></div><b>${esc(i.text)}</b></div>`).join(''); };

  // o primeiro grafico dentro de `box` como PNG (data URL), com o fundo do tema
  function png(box, title) {
    const svg = box.querySelector('svg'); if (!svg) return Promise.resolve(null);
    const w = +svg.getAttribute('width'), h = +svg.getAttribute('height'), clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.insertAdjacentHTML('afterbegin', `<style>text{font:11px Segoe UI,sans-serif;fill:${css('--muted')}}</style>`);
    return new Promise(res => {
      const img = new Image();
      img.onload = () => { const c = document.createElement('canvas'); c.width = w * 2; c.height = (h + 26) * 2; const g = c.getContext('2d'); g.scale(2, 2); g.fillStyle = css('--panel') || '#fff'; g.fillRect(0, 0, w, h + 26); g.fillStyle = css('--text') || '#111'; g.font = '600 13px Segoe UI'; g.fillText(title, 10, 17); g.drawImage(img, 0, 26); res(c.toDataURL('image/png')); };
      img.onerror = () => res(null);
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
    });
  }
  return { line, bars, png, color };
})();
