// Desenhos da tela inicial (SVG puro): área suave, anel, rosca em fatias arredondadas, barras com linha e fundos.
const Dash = (() => {
  const f = n => Math.round(n * 10) / 10;
  // curva suave que não passa do mínimo nem do máximo dos vizinhos (não inventa picos)
  function smooth(p) {
    if (p.length < 2) return '';
    let d = `M${f(p[0][0])},${f(p[0][1])}`;
    for (let i = 0; i < p.length - 1; i++) {
      const [x0, y0] = p[i], [x1, y1] = p[i + 1], h = (x1 - x0) / 2.5;
      d += ` C${f(x0 + h)},${f(y0)} ${f(x1 - h)},${f(y1)} ${f(x1)},${f(y1)}`;
    }
    return d;
  }

  // series: [{ values: [], main }]; escala única de 0 a max; passo fixo para o gráfico "andar" da direita para a esquerda
  function area({ series, max, slots = 60, every = 2, w = 640, h = 190, unit = '%' }) {
    const L = 36, B = 18, T = 8, X = (i, n) => L + (slots - n + i) / (slots - 1) * (w - L - 6), Y = v => T + (1 - Math.min(v, max) / max) * (h - T - B);
    const grid = [0, .25, .5, .75, 1].map(k => `<line x1="${L}" x2="${w}" y1="${Y(max * k)}" y2="${Y(max * k)}" class="ds-grid"/><text x="${L - 8}" y="${Y(max * k) + 3}" text-anchor="end">${f(max * k)}${k === 1 ? ` ${unit}` : ''}</text>`).join('');
    const xl = [0, .25, .5, .75, 1].map(k => `<text x="${L + k * (w - L - 6)}" y="${h - 3}" text-anchor="${k === 0 ? 'start' : k === 1 ? 'end' : 'middle'}">${k === 1 ? 'agora' : `−${Math.round((1 - k) * slots * every)} s`}</text>`).join('');
    const paths = [...series].sort((a, b) => !!a.main - !!b.main).map(s => {
      const p = s.values.map((v, i) => [X(i, s.values.length), Y(v)]); if (p.length < 2) return '';
      const line = smooth(p), cls = s.main ? 'ds-main' : 'ds-ghost';
      return `<path class="${cls}-fill" d="${line} L${f(p.at(-1)[0])},${h - B} L${f(p[0][0])},${h - B} Z"/>${s.main ? `<path class="ds-main-line" d="${line}"/>` : ''}`;
    }).join('');
    return `<svg class="ds-area" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><defs><linearGradient id="dsFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8a24" stop-opacity=".38"/><stop offset="1" stop-color="#ff8a24" stop-opacity="0"/></linearGradient></defs>${grid}${xl}${paths}</svg>`;
  }

  // anel grosso com marcas por dentro
  function ring(pct, center, label) {
    const R = 86, C = 2 * Math.PI * R, v = Math.max(0, Math.min(100, pct));
    const ticks = [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<line x1="110" y1="${a % 90 ? 44 : 41}" x2="110" y2="${a % 90 ? 47 : 50}" transform="rotate(${a} 110 110)"/>`).join('');
    return `<svg class="ds-ring" viewBox="0 0 220 220" role="img" aria-label="${center} ${label}"><circle cx="110" cy="110" r="${R}" class="ds-ring-track"/>
      ${v ? `<circle cx="110" cy="110" r="${R}" class="ds-ring-value" stroke-dasharray="${f(C * v / 100)} ${f(C)}" transform="rotate(-90 110 110)"/>` : ''}<g class="ds-ticks">${ticks}</g>
      <text x="110" y="116" class="ds-ring-n">${center}</text><text x="110" y="140" class="ds-ring-l">${label}</text></svg>`;
  }

  // rosca em fatias separadas, de cantos arredondados; a maior vai hachurada em laranja
  function donut(items) {
    const total = items.reduce((a, x) => a + x.value, 0); if (!total) return '';
    const C = 80, R = 66, r = 44, pt = (rad, a) => `${f(C + rad * Math.cos(a))},${f(C + rad * Math.sin(a))}`;
    const gap = .13, room = Math.PI * 2 - gap * items.length; let a = -Math.PI / 2, bubble = '';
    const parts = items.map(it => {
      const span = Math.max(.06, room * it.value / total), a0 = a + gap / 2, a1 = a0 + Math.min(span, Math.PI * 2 - .001), big = a1 - a0 > Math.PI ? 1 : 0; a = a1 + gap / 2;
      if (it.hatch) { const m = (a0 + a1) / 2, x = C + 62 * Math.cos(m), y = C + 62 * Math.sin(m); bubble = `<g class="ds-bubble"><rect x="${f(x - 13)}" y="${f(y - 9)}" width="26" height="18" rx="9"/><text x="${f(x)}" y="${f(y + 3.5)}">${it.value}</text></g>`; }
      const paint = it.hatch ? 'url(#dsHatch)' : it.color;
      return `<path d="M${pt(R, a0)} A${R} ${R} 0 ${big} 1 ${pt(R, a1)} L${pt(r, a1)} A${r} ${r} 0 ${big} 0 ${pt(r, a0)} Z" fill="${paint}" stroke="${it.hatch ? '#ffa928' : it.color}" stroke-width="${it.hatch ? 1.5 : 6}" stroke-linejoin="round"><title>${esc(it.label)}: ${it.value}</title></path>`;
    }).join('');
    return `<svg class="ds-donut" viewBox="0 0 160 160">${hatchDef}${parts}${bubble}</svg>`;
  }
  const hatchDef = '<defs><pattern id="dsHatch" width="4.5" height="4.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4.5" height="4.5" fill="#ffa92855"/><rect width="1.6" height="4.5" fill="#ffa928"/></pattern></defs>';

  // barras altas arredondadas com a linha suave por cima; atrás de cada uma, o valor anterior
  function activity(points, { mode = 'bars', unit = '' } = {}) {
    const W = 640, H = 230, T = 30, B = 24, n = points.length, max = Math.max(...points.map(p => p.value)) * 1.08 || 1;
    const slot = W / Math.max(n, 7), bw = Math.min(40, slot * .56), off = (W - slot * n) / 2;
    const X = i => off + slot * (i + .5), Y = v => T + (1 - v / max) * (H - T - B), base = H - B, bestAt = points.reduce((b, p, i) => (p.value > points[b].value ? i : b), 0);
    const bar = (i, v, cls) => { const h = Math.max(bw * .6, base - Y(v)); return `<rect class="${cls}" x="${f(X(i) - bw / 2)}" y="${f(base - h)}" width="${f(bw)}" height="${f(h)}" rx="${f(Math.min(14, bw / 2))}"/>`; };
    const bars = mode === 'bars' ? points.map((p, i) => `${i ? bar(i, points[i - 1].value, 'ds-bar-ghost') : ''}${bar(i, p.value, i === bestAt ? 'ds-bar-best' : `ds-bar-${(i % 4) + 1}`).replace('/>', `><title>${esc(p.title)}: ${p.value}${unit}</title></rect>`)}`).join('') : '';
    const pts = points.map((p, i) => [X(i), Y(p.value)]);
    const dots = pts.map(([x, y], i) => `<circle cx="${f(x)}" cy="${f(y)}" r="${i === bestAt ? 4.5 : 2.5}" class="ds-dot${i === bestAt ? ' best' : ''}"><title>${esc(points[i].title)}: ${points[i].value}${unit}</title></circle>`).join('');
    const labels = points.map((p, i) => (n <= 10 || i % Math.ceil(n / 10) === 0 || i === n - 1 ? `<text x="${f(X(i))}" y="${H - 6}" class="${i === bestAt ? 'on' : ''}">${esc(p.label)}</text>` : '')).join('');
    const [bx, by] = pts[bestAt], bubble = `<g class="ds-bubble"><rect x="${f(bx - 24)}" y="${f(by + 12)}" width="48" height="20" rx="10"/><text x="${f(bx)}" y="${f(by + 26)}">${points[bestAt].value}</text></g>`;
    return `<svg class="ds-act" viewBox="0 0 ${W} ${H}">${hatchDef}${bars}<path class="ds-act-line" d="${smooth(pts)}"/>${dots}${bubble}${labels}</svg>`;
  }

  // arco de 270° dos cartões (temperatura)
  function arc(value, max, text, sub) {
    const R = 28, C = 2 * Math.PI * R, k = value == null ? 0 : Math.max(0, Math.min(1, value / max));
    return `<svg class="ds-arc" viewBox="0 0 72 72"><circle cx="36" cy="36" r="${R}" class="ds-arc-track" stroke-dasharray="${f(C * .75)} ${f(C)}" transform="rotate(135 36 36)"/>
      ${k ? `<circle cx="36" cy="36" r="${R}" class="ds-arc-value" stroke-dasharray="${f(C * .75 * k)} ${f(C)}" transform="rotate(135 36 36)"/>` : ''}<text x="36" y="37" class="n">${text}</text><text x="36" y="49" class="s">${sub}</text></svg>`;
  }

  function spark(values) {
    const W = 260, H = 54, max = Math.max(...values, .5), step = W / 39;
    const p = values.map((v, i) => [(40 - values.length + i) * step, H - 3 - v / max * (H - 8)]);
    if (p.length < 2) return `<svg class="ds-spark" viewBox="0 0 ${W} ${H}"></svg>`;
    const d = p.map((q, i) => `${i ? 'L' : 'M'}${f(q[0])},${f(q[1])}`).join(' ');
    return `<svg class="ds-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none"><defs><linearGradient id="dsNet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a874e8" stop-opacity=".55"/><stop offset="1" stop-color="#a874e8" stop-opacity="0"/></linearGradient></defs><path d="${d} L${W},${H} L${f(p[0][0])},${H} Z" fill="url(#dsNet)"/><path d="${d}" class="ds-spark-line"/></svg>`;
  }

  // fundos decorativos dos cartões
  const frame = `<svg class="ds-art" viewBox="0 0 200 200" aria-hidden="true">${Array.from({ length: 22 }, (_, i) => `<rect x="${35 + i * 2.2}" y="${35 + i * 2.2}" width="${130 - i * 4.4}" height="${130 - i * 4.4}" transform="rotate(${i * 7} 100 100)"/>`).join('')}</svg>`;
  const wave = seed => { let c = ''; for (let y = 0; y < 16; y++) for (let x = 0; x < 34; x++) { const px = x * 6 + y * 2.4, py = 40 + y * 5 + Math.sin(x / (3.5 + seed % 3) + y / 4 + seed) * (6 + y); c += `<circle cx="${f(px)}" cy="${f(py)}" r="${f(.35 + x / 60)}" opacity="${f(.12 + x / 48)}"/>`; } return `<svg class="ds-wave" viewBox="0 0 240 150" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">${c}</svg>`; };

  return { smooth, area, ring, donut, activity, arc, spark, frame, wave };
})();
