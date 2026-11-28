// Nucleo do overlay (sem Electron, testavel): le o CSV continuo do PresentMon, mede FPS/frametime por processo,
// escolhe qual processo e o jogo e valida os ajustes.
const { StringDecoder } = require('string_decoder');
const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };
// processos que apresentam quadros mas nunca sao "o jogo"
const IGNORE = /^(dwm|explorer|electron|alchemy[ .\w]*|claude|searchhost|startmenuexperiencehost|textinputhost|shellexperiencehost|applicationframehost|systemsettings|nvidia overlay|nvcontainer|widgets|<unknown>)(\.exe)?$/i;

// o PresentMon grava o CSV em UTF-16 quando a saida e um pipe: descobre a codificacao pelos primeiros bytes
function createDecoder() {
  let dec = null;
  return chunk => {
    if (!dec) dec = new StringDecoder((chunk[0] === 0xff && chunk[1] === 0xfe) || chunk[1] === 0 ? 'utf16le' : 'utf8');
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

const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
// janela deslizante por processo: 1 s para o FPS, 10 s para os "lows" e o grafico. Os dados chegam em rajadas, entao o FPS
// atual e calculado ate o ultimo quadro recebido e so some depois de `graceMs` sem nada. A sessao (media/minimo/maximo)
// zera quando o jogo medido muda.
function createMeter({ shortMs = 1000, longMs = 10000, graceMs = 3000 } = {}) {
  const procs = new Map(); let session = null;
  return {
    add(row, now = Date.now()) {
      if (!row.app || IGNORE.test(row.app)) return;
      let p = procs.get(row.app); if (!p) procs.set(row.app, (p = []));
      p.push([now, row.ft]);
      if (session && session.app === row.app) { session.frames++; session.sum += row.ft; }
    },
    snapshot(prefer = null, now = Date.now()) {
      const live = [];
      for (const [app, list] of procs) {
        let i = 0; while (i < list.length && now - list[i][0] > longMs) i++; if (i) list.splice(0, i);
        if (!list.length) { procs.delete(app); continue; }
        const last = list[list.length - 1][0]; if (now - last > graceMs) continue;
        const recent = list.filter(([t]) => t >= last - shortMs);
        const fav = !!prefer && app.toLowerCase() === prefer.toLowerCase(), kept = session?.app === app;
        // um processo novo precisa estar renderizando de verdade (>= 10 quadros em 1 s); o atual e o preferido, so existir
        if (recent.length < (fav || kept ? 2 : 10)) continue;
        live.push({ app, list, recent, fav, kept });
      }
      if (!live.length) return null;
      live.sort((a, b) => b.recent.length - a.recent.length);
      // preferencia: jogo detectado pelo Modo Jogo; depois o atual, a nao ser que outro renderize mais que o dobro
      const kept = live.find(c => c.kept);
      const best = live.find(c => c.fav) || (kept && kept.recent.length * 2 >= live[0].recent.length ? kept : live[0]);
      const fps = Math.round(1000 / mean(best.recent.map(r => r[1])));
      if (!session || session.app !== best.app) session = { app: best.app, start: now, frames: best.list.length, sum: best.list.reduce((a, r) => a + r[1], 0), min: fps, max: fps };
      session.min = Math.min(session.min, fps); session.max = Math.max(session.max, fps);
      const all = best.list.map(r => r[1]).sort((a, b) => b - a), low = p => Math.round(1000 / mean(all.slice(0, Math.max(1, Math.ceil(all.length * p)))));
      // grafico: ate 60 pontos dos ultimos 10 s, usando o pior quadro de cada fatia para nao esconder picos
      const step = Math.max(1, Math.ceil(best.list.length / 60)), series = [];
      for (let i = 0; i < best.list.length; i += step) series.push(Math.round(Math.max(...best.list.slice(i, i + step).map(r => r[1])) * 10) / 10);
      return { app: best.app, fps, low1: low(0.01), low01: low(0.001), ft: Math.round(mean(best.recent.map(r => r[1])) * 10) / 10,
        avg: Math.round(1000 / (session.sum / session.frames)), min: session.min, max: session.max, seconds: Math.round((now - session.start) / 1000), series };
    },
  };
}

// ordem dos campos pedidos ao nvidia-smi; "N/A" vira null
const SMI_QUERY = ['utilization.gpu', 'temperature.gpu', 'power.draw', 'memory.used', 'memory.total', 'clocks.gr', 'clocks.mem', 'fan.speed', 'power.limit', 'utilization.memory', 'utilization.encoder', 'clocks_throttle_reasons.active'];
function parseSmi(line) {
  const f = String(line).trim().split(/\s*,\s*/); if (f.length < 5 || (num(f[0]) == null && num(f[1]) == null)) return null;
  const [util, temp, power, vramUsed, vramTotal, clock, memClock, fan, powerLimit, memUtil, encoder] = f.map(num);
  const bits = parseInt(f[11] || '', 16) || 0;
  // limitadores no estilo do Afterburner (bits do nvidia-smi): potencia, temperatura ou protecao de hardware
  const limit = bits & (0x20 | 0x40) ? 'Temperatura' : bits & (0x08 | 0x80) ? 'Hardware' : bits & 0x04 ? 'Potência' : f[11] ? 'Nenhum' : null;
  const z = v => (v === undefined ? null : v);
  return { util, temp, power: z(power), vramUsed: z(vramUsed), vramTotal: z(vramTotal), clock: z(clock), memClock: z(memClock), fan: z(fan), powerLimit: z(powerLimit), memUtil: z(memUtil), encoder: z(encoder), limit };
}

// tudo que o overlay sabe mostrar. [chave, grupo (define a cor), rotulo no overlay, nome na tela de ajustes, ajuda]
const ITEMS = [
  ['fps', 'fps', 'FPS', 'FPS', 'Quadros por segundo do jogo'], ['low1', 'fps', '1% low', '1% low', 'Pior 1% dos quadros em 10 s'], ['low01', 'fps', '0,1% low', '0,1% low', 'Pior 0,1% dos quadros em 10 s'],
  ['avg', 'fps', 'Média', 'FPS médio', 'Média desde que o jogo foi detectado'], ['minmax', 'fps', 'Mín/Máx', 'FPS mínimo e máximo', 'Desde que o jogo foi detectado'], ['ft', 'fps', 'Frametime', 'Frametime', 'Tempo por quadro em ms'], ['graph', 'fps', '', 'Gráfico de frametime', 'Mostra as travadinhas'],
  ['gpu', 'gpu', 'GPU', 'Uso de GPU', ''], ['temp', 'gpu', 'Temp. GPU', 'Temperatura da GPU', ''], ['gclock', 'gpu', 'Clock GPU', 'Clock do núcleo', ''], ['mclock', 'gpu', 'Clock mem.', 'Clock da memória', ''], ['fan', 'gpu', 'Ventoinha', 'Velocidade da ventoinha', '0% é normal com a placa fria'],
  ['power', 'gpu', 'Potência', 'Potência em watts', ''], ['powerpct', 'gpu', 'Limite pot.', 'Potência em % do limite', ''], ['memutil', 'gpu', 'Uso mem. GPU', 'Uso do controlador de memória', ''], ['enc', 'gpu', 'Codificador', 'Uso do codificador (NVENC)', 'Útil ao transmitir ou gravar'], ['limit', 'gpu', 'Limitador', 'O que está limitando a GPU', 'Potência, temperatura ou hardware'],
  ['cpu', 'cpu', 'CPU', 'Uso de CPU', 'Média de todos os núcleos'], ['cpumax', 'cpu', 'Núcleo max.', 'Núcleo mais usado', 'Mostra gargalo em um só núcleo'],
  ['ram', 'mem', 'RAM', 'Memória RAM', ''], ['vram', 'mem', 'VRAM', 'Memória de vídeo', 'Placas NVIDIA'],
  ['clock', 'other', 'Hora', 'Relógio', ''], ['session', 'other', 'Sessão', 'Tempo de jogo', 'Desde que o jogo foi detectado'],
];
const METRICS = ITEMS.map(i => i[0]);
const FPS_KEYS = ITEMS.filter(i => i[1] === 'fps').map(i => i[0]).concat('session');
const GPU_KEYS = ITEMS.filter(i => i[1] === 'gpu').map(i => i[0]).concat('vram');

const COLOR_KEYS = { fps: 'Quadros', gpu: 'GPU', cpu: 'CPU', mem: 'Memória', other: 'Outros', label: 'Rótulos', graph: 'Gráfico', bg: 'Fundo' };
const PRESETS = {
  alchemy: ['Alchemy', { fps: '#7ee787', gpu: '#ffa657', cpu: '#79c0ff', mem: '#d2a8ff', other: '#e8ecf5', label: '#9aa4bb', graph: '#8b6cf3', bg: '#0a0c12' }],
  verde: ['Clássico verde', { fps: '#39ff14', gpu: '#39ff14', cpu: '#39ff14', mem: '#39ff14', other: '#39ff14', label: '#b6ffa8', graph: '#39ff14', bg: '#000000' }],
  afterburner: ['Laranja', { fps: '#ff9f1c', gpu: '#ff9f1c', cpu: '#4cc9f0', mem: '#c77dff', other: '#ffffff', label: '#ffffff', graph: '#ff9f1c', bg: '#101010' }],
  ciano: ['Ciano neon', { fps: '#00f5ff', gpu: '#ff4ecd', cpu: '#00f5ff', mem: '#b8ff5c', other: '#ffffff', label: '#a8c7d8', graph: '#ff4ecd', bg: '#05070d' }],
  branco: ['Branco simples', { fps: '#ffffff', gpu: '#ffffff', cpu: '#ffffff', mem: '#ffffff', other: '#ffffff', label: '#c9c9c9', graph: '#ffffff', bg: '#000000' }],
};
const FONTS = { segoe: 'Segoe UI', consolas: 'Consolas', bahnschrift: 'Bahnschrift' };
const CORNERS = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
const HOTKEYS = ['Control+Shift+O', 'Control+Shift+F10', 'Alt+F10', 'Control+Alt+O'];
const INTERVALS = [500, 1000, 2000];
const ON_BY_DEFAULT = ['fps', 'low1', 'graph', 'gpu', 'temp', 'cpu', 'ram'];
const DEFAULTS = { enabled: false, corner: 'top-left', scale: 1, opacity: 0.85, hotkey: HOTKEYS[0], layout: 'vertical', font: 'segoe', outline: false, warn: true, interval: 1000,
  colors: { ...PRESETS.alchemy[1] }, metrics: Object.fromEntries(METRICS.map(k => [k, ON_BY_DEFAULT.includes(k)])) };

function sanitize(s = {}) {
  const pick = (v, list, d) => (list.includes(v) ? v : d);
  const clamp = (v, a, b, d) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : d);
  const metrics = Object.fromEntries(METRICS.map(k => [k, typeof s.metrics?.[k] === 'boolean' ? s.metrics[k] : DEFAULTS.metrics[k]]));
  const colors = Object.fromEntries(Object.keys(COLOR_KEYS).map(k => [k, /^#[0-9a-f]{6}$/i.test(s.colors?.[k]) ? s.colors[k].toLowerCase() : DEFAULTS.colors[k]]));
  return { enabled: !!s.enabled, corner: pick(s.corner, CORNERS, DEFAULTS.corner), scale: clamp(s.scale, 0.8, 1.8, 1), opacity: clamp(s.opacity, 0, 1, DEFAULTS.opacity), hotkey: pick(s.hotkey, HOTKEYS, DEFAULTS.hotkey),
    layout: pick(s.layout, ['vertical', 'horizontal'], 'vertical'), font: pick(s.font, Object.keys(FONTS), 'segoe'), outline: !!s.outline, warn: s.warn !== false, interval: pick(+s.interval, INTERVALS, 1000), colors, metrics };
}
// quais medidores precisam rodar; mudar cor ou item do mesmo grupo nao reinicia nada
const needs = s => ({ fps: FPS_KEYS.some(k => s.metrics[k]), gpu: GPU_KEYS.some(k => s.metrics[k]) });
// canto da tela (area = bounds do monitor)
function place(corner, area, w, h, margin = 12) {
  return { x: Math.round(corner.endsWith('left') ? area.x + margin : area.x + area.width - w - margin), y: Math.round(corner.startsWith('top') ? area.y + margin : area.y + area.height - h - margin), width: Math.round(w), height: Math.round(h) };
}

module.exports = { createDecoder, createParser, createMeter, parseSmi, sanitize, needs, place, IGNORE, SMI_QUERY, ITEMS, METRICS, COLOR_KEYS, PRESETS, FONTS, CORNERS, HOTKEYS, INTERVALS, DEFAULTS };
