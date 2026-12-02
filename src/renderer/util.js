const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Estado compartilhado entre as paginas
const S = { name: '', tweaks: [], profiles: {}, applied: {}, admin: true, sys: null, live: null, logs: [], hist: [], user: '', host: '' };
const Pages = {};           // nome -> { title, icon, render(root, params), destroy?() }
let go = () => {};          // definido pelo app.js

const ICONS = {
  update: '<path d="M20 12a8 8 0 1 1-2.400-5.700M20 4v4h-4M12 8v8M8.500 12.500 12 16l3.500-3.500"/>',
  spark: '<path d="M11 4l1.8 5.2L18 11l-5.2 1.8L11 18l-1.8-5.2L4 11l5.2-1.8zM18.500 15.500l.7 1.8 1.800.7-1.800.7-.7 1.8-.7-1.8-1.800-.7 1.800-.7z"/>',
  home: '<path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"/>',
  tweaks: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  net: '<path d="M3 9a14 14 0 0 1 18 0M6 12.5a9 9 0 0 1 12 0M9 16a4.5 4.5 0 0 1 6 0"/><circle cx="12" cy="19" r=".8"/>',
  usb: '<path d="M12 3v14M12 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 9l4-2v3M12 12l-4-2V7"/><rect x="14.5" y="3" width="3" height="3"/><circle cx="8" cy="6" r="1.2"/>',
  adv: '<path d="M12 3l2.1 4.3 4.7.7-3.4 3.3.8 4.7L12 13.8 7.8 16l.8-4.7L5.200 8l4.700-.7z"/>',
  bench: '<path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/>',
  docs: '<path d="M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7"/>',
  clean: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13M10 11v6M14 11v6"/>',
  diag: '<path d="M3 12h4l2-6 4 12 2-6h6"/>',
  hw: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3M10 10h4v4h-4z"/>',
  game: '<rect x="3" y="8" width="18" height="9" rx="4.5"/><path d="M8 10.5v4M6 12.5h4M16 11.5h.01M18 13.5h.01"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.600-7 10-7 10zM6 12h3l1.500-3 2 5 1.500-2H18"/>',
  setup: '<path d="M12 3v12M7 10l5 5 5-5M4 20h16"/>',
  lab: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M8 15h8"/>',
  joy: '<path d="M6 12h4M8 10v4M15 11h.01M18 13h.01M7 6h10a4 4 0 0 1 4 4v4a4 4 0 0 1-4 4l-2-2H9l-2 2a4 4 0 0 1-4-4v-4a4 4 0 0 1 4-4z"/>',
  overlay: '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M6 8h5M6 11h3M8 21h8"/>',
  fps: '<path d="M3 17l4-6 4 3 4-8 3 5 3-2M3 21h18"/>',
  apps: '<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><path d="M16.5 13v7M13 16.5h7"/>',
};
const icon = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${ICONS[n] || ''}</svg>`;

// leva a pergunta pronta para a tela IA (o clique é tratado em app.js)
const aiButton = (q, label = 'Analisar com IA') => `<button class="btn small cs-ai" data-ai="${esc(q)}">${icon('spark')}${label}</button>`;
const fmtWhen = iso => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.h); toast.h = setTimeout(() => (t.hidden = true), 3200);
}

// single: aviso que só se confirma (sem o botão Cancelar)
function confirmModal(title, bodyHtml, okLabel = 'Continuar', single = false) {
  return new Promise(res => {
    $('#mTitle').textContent = title; $('#mBody').innerHTML = bodyHtml; $('#mOk').textContent = okLabel; $('#mCancel').hidden = single;
    $('#modal').hidden = false;
    const done = v => { $('#modal').hidden = true; $('#mOk').onclick = $('#mCancel').onclick = null; res(v); };
    $('#mOk').onclick = () => done(true); $('#mCancel').onclick = () => done(false);
  });
}

// Anel de progresso em SVG. pct 0..100
function ring(pct, { size = 120, stroke = 10, color = 'var(--gold)', label = '', sub = '' } = {}) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, pct));
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--card-hi)" stroke-width="${stroke}"/>
    <circle class="ring-v" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p / 100)}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>
    <div class="ring-t"><b>${label}</b><span>${sub}</span></div></div>`;
}

const fmtBytes = b => b >= 2 ** 30 ? (b / 2 ** 30).toFixed(1) + ' GB' : (b / 2 ** 20).toFixed(0) + ' MB';
