// Nucleo do overlay (sem Electron, testavel): le o CSV continuo do PresentMon, mede FPS/1% low/frametime por processo
// e escolhe qual processo e o jogo.
const { StringDecoder } = require('string_decoder');
const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
// processos que apresentam quadros mas nunca sao "o jogo"
const IGNORE = /^(dwm|explorer|electron|alchemy[ .\w]*|claude|searchhost|startmenuexperiencehost|textinputhost|shellexperiencehost|applicationframehost|systemsettings|nvidia overlay|nvcontainer|widgets|<unknown>)(\.exe)?$/i;

// o PresentMon grava o CSV em UTF-16 quando a saida e um pipe: descobre a codificacao pelos primeiros bytes
function createDecoder() {
  let dec = null;
  return chunk => {
    if (!dec) dec = new StringDecoder(chunk[0] === 0xff && chunk[1] === 0xfe || chunk[1] === 0 ? 'utf16le' : 'utf8');
    return dec.write(chunk);
  };
}

// recebe pedacos do stdout (linhas podem chegar cortadas); a 1a linha e o cabecalho
function createParser(onRow) {
  let buf = '', head = null, iApp = -1, iPid = -1, iFt = -1;
  return chunk => {
    buf += chunk; const lines = buf.split('\n'); buf = lines.pop();
    for (let l of lines) {
      l = l.replace(/^﻿/, '').trim(); if (!l) continue;
      const c = l.split(',');
      if (!head || /^application,/i.test(l)) {
        const h = c.map(x => x.trim().toLowerCase()); if (!h.includes('application')) continue;
        head = h; iApp = h.indexOf('application'); iPid = h.indexOf('processid'); iFt = ['msbetweenpresents', 'frametime'].map(n => h.indexOf(n)).find(i => i >= 0) ?? -1; continue;
      }
      const ft = num(c[iFt]);
      if (ft != null && ft > 0 && ft < 5000) onRow({ app: c[iApp], pid: +c[iPid], ft });
    }
  };
}

// janela deslizante por processo: 1 s para FPS, 10 s para o 1% low e o grafico
function createMeter({ shortMs = 1000, longMs = 10000 } = {}) {
  const procs = new Map();
  return {
    add(row, now = Date.now()) {
      if (!row.app || IGNORE.test(row.app)) return;
      let p = procs.get(row.app); if (!p) procs.set(row.app, (p = []));
      p.push([now, row.ft]);
    },
    snapshot(prefer = null, now = Date.now()) {
      let best = null;
      for (const [app, list] of procs) {
        let i = 0; while (i < list.length && now - list[i][0] > longMs) i++; if (i) list.splice(0, i);
        if (!list.length) { procs.delete(app); continue; }
        const recent = list.filter(([t]) => now - t <= shortMs);
        const fav = prefer && app.toLowerCase() === prefer.toLowerCase();
        // so conta quem esta mesmo renderizando (>= 10 quadros no ultimo segundo), salvo o jogo preferido
        if (recent.length < (fav ? 1 : 10)) continue;
        const score = fav ? Infinity : recent.length;
        if (!best || score > best.score) best = { app, list, recent, score };
      }
      if (!best) return null;
      const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
      const avg = mean(best.recent.map(r => r[1])), all = best.list.map(r => r[1]).sort((a, b) => b - a);
      const worst = mean(all.slice(0, Math.max(1, Math.ceil(all.length * 0.01))));
      // grafico: ate 60 pontos dos ultimos 10 s, usando o pior quadro de cada fatia para nao esconder picos
      const step = Math.max(1, Math.ceil(best.list.length / 60)), series = [];
      for (let i = 0; i < best.list.length; i += step) series.push(Math.round(Math.max(...best.list.slice(i, i + step).map(r => r[1])) * 10) / 10);
      return { app: best.app, fps: Math.round(1000 / avg), low1: Math.round(1000 / worst), ft: Math.round(avg * 10) / 10, series };
    },
  };
}

// saida de: nvidia-smi --query-gpu=utilization.gpu,temperature.gpu,power.draw,memory.used,memory.total --format=csv,noheader,nounits
function parseSmi(line) {
  const f = String(line).trim().split(/\s*,\s*/); if (f.length < 5 || num(f[0]) == null && num(f[1]) == null) return null;
  return { util: num(f[0]), temp: num(f[1]), power: num(f[2]), vramUsed: num(f[3]), vramTotal: num(f[4]) };
}

const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
const HOTKEYS = ['Control+Shift+O', 'Control+Shift+F10', 'Alt+F10', 'Control+Alt+O'];
const METRICS = ['fps', 'low1', 'graph', 'cpu', 'ram', 'gpu', 'temp', 'power', 'vram'];
const DEFAULTS = { enabled: false, corner: 'top-left', scale: 1, opacity: 0.85, hotkey: HOTKEYS[0], metrics: { fps: true, low1: true, graph: true, cpu: true, ram: true, gpu: true, temp: true, power: false, vram: false } };
function sanitize(s = {}) {
  const m = {}; METRICS.forEach(k => (m[k] = typeof s.metrics?.[k] === 'boolean' ? s.metrics[k] : DEFAULTS.metrics[k]));
  const clamp = (v, a, b, d) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d);
  return { enabled: !!s.enabled, corner: CORNERS.includes(s.corner) ? s.corner : DEFAULTS.corner, scale: clamp(s.scale, 0.8, 1.6, 1), opacity: clamp(s.opacity, 0.35, 1, DEFAULTS.opacity), hotkey: HOTKEYS.includes(s.hotkey) ? s.hotkey : DEFAULTS.hotkey, metrics: m };
}
// canto da tela (area = bounds do monitor)
function place(corner, area, w, h, margin = 12) {
  return { x: Math.round(corner.endsWith('left') ? area.x + margin : area.x + area.width - w - margin), y: Math.round(corner.startsWith('top') ? area.y + margin : area.y + area.height - h - margin), width: Math.round(w), height: Math.round(h) };
}
// tamanho da janela conforme o que esta ligado
function size(s) {
  const m = s.metrics, rows = ['cpu', 'ram', 'gpu', 'temp', 'power', 'vram'].filter(k => m[k]).length;
  const h = 14 + (m.fps || m.low1 ? 40 : 0) + (m.graph ? 40 : 0) + rows * 18 + 18;
  return { width: Math.round(190 * s.scale), height: Math.round(h * s.scale) };
}

module.exports = { createDecoder, createParser, createMeter, parseSmi, sanitize, place, size, IGNORE, CORNERS, HOTKEYS, METRICS, DEFAULTS };
