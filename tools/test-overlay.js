// Testa o nucleo do overlay: leitura do CSV continuo, escolha do jogo, FPS/1% low, ajustes e posicao. Nao abre janela.
const assert = require('assert'); const C = require('../src/overlay-core');
const rows = []; const feed = C.createParser(r => rows.push(r));
// cabecalho e linhas chegando cortados, com BOM, como no stdout do PresentMon 2.6
feed('﻿Application,ProcessID,SwapChainAddress,MsBetween'); feed('Presents,MsCPUBusy\ncs2.exe,10,0x1,6.9,1\ncs2.exe,10,0x1,'); feed('7.1,1\ndwm.exe,4,0x2,6.9,0\ncs2.exe,10,0x1,NA,1\n');
assert.deepStrictEqual(rows.map(r => [r.app, r.ft]), [['cs2.exe', 6.9], ['cs2.exe', 7.1], ['dwm.exe', 6.9]]);
const m = C.createMeter(); const now = 100000;
for (let i = 0; i < 144; i++) m.add({ app: 'game.exe', ft: i === 5 ? 40 : 6.94 }, now - 900 + i * 6);
for (let i = 0; i < 200; i++) m.add({ app: 'dwm.exe', ft: 5 }, now - 900 + i * 4);       // ignorado
for (let i = 0; i < 30; i++) m.add({ app: 'chrome.exe', ft: 33 }, now - 900 + i * 30);
let s = m.snapshot(null, now);
assert.strictEqual(s.app, 'game.exe'); assert(s.fps > 130 && s.fps < 145, String(s.fps)); assert(s.low1 < s.fps && s.low1 <= 50, String(s.low1)); assert(s.series.length <= 60 && Math.max(...s.series) === 40);
assert.strictEqual(m.snapshot('chrome.exe', now).app, 'chrome.exe');                       // o jogo detectado pelo Modo Jogo tem preferencia
assert.strictEqual(m.snapshot(null, now + 5000), null);                                    // parou de renderizar
assert.strictEqual(m.snapshot(null, now + 60000), null);
const g = C.parseSmi('97, 64, 255.10, 7900, 16303, 2760, 14001, 42, 300.00, 48, 0, 0x0000000000000004');
assert(g.util === 97 && g.clock === 2760 && g.memClock === 14001 && g.fan === 42 && g.powerLimit === 300 && g.limit === 'Potência');
assert.strictEqual(C.parseSmi('0, 40, 41, 800, 16303, 210, 405, 0, 300, 0, 0, 0x0000000000000020').limit, 'Temperatura'); assert.strictEqual(C.parseSmi('0, 40, [N/A], 800, 16303').power, null); assert.strictEqual(C.parseSmi('erro'), null);
const d = C.sanitize({ enabled: 1, corner: 'meio', scale: 9, opacity: -1, hotkey: 'Control+C', layout: 'x', font: 'Comic', interval: 5, colors: { fps: 'red;}', gpu: '#ABCDEF' }, metrics: { fps: false, x: true } });
assert(d.enabled && d.corner === 'top-left' && d.scale === 1.8 && d.opacity === 0 && d.hotkey === C.HOTKEYS[0] && d.layout === 'vertical' && d.font === 'segoe' && d.interval === 1000);
assert(d.colors.fps === C.DEFAULTS.colors.fps && d.colors.gpu === '#abcdef' && d.metrics.fps === false && !('x' in d.metrics) && Object.keys(d.metrics).length === C.METRICS.length);
for (const [, [, colors]] of Object.entries(C.PRESETS)) assert.deepStrictEqual(C.sanitize({ colors }).colors, colors);
assert.deepStrictEqual(C.needs(C.sanitize({})), { fps: true, gpu: true });
assert.deepStrictEqual(C.needs(C.sanitize({ metrics: Object.fromEntries(C.METRICS.map(k => [k, k === 'cpu'])) })), { fps: false, gpu: false });
const p = C.place('bottom-right', { x: 0, y: 0, width: 1920, height: 1080 }, 190, 150); assert.deepStrictEqual(p, { x: 1718, y: 918, width: 190, height: 150 });
// dados em rajada: o FPS continua ate 3 s sem quadros; o jogo atual nao e trocado por qualquer outro
{ const m2 = C.createMeter(); for (let i = 0; i < 100; i++) m2.add({ app: 'jogo.exe', ft: 10 }, 1000 + i * 10);
  assert.strictEqual(m2.snapshot(null, 2100).fps, 100); assert.strictEqual(m2.snapshot(null, 4500).fps, 100);
  for (let i = 0; i < 120; i++) m2.add({ app: 'video.exe', ft: 8 }, 4500 + i * 8);
  for (let i = 0; i < 90; i++) m2.add({ app: 'jogo.exe', ft: 11 }, 4500 + i * 11);
  const s2 = m2.snapshot(null, 5500); assert.strictEqual(s2.app, 'jogo.exe'); assert(s2.min <= s2.fps && s2.max >= 100 && s2.avg > 80 && s2.low01 <= s2.low1 + 1); }
console.log('overlay OK');
// UTF-16 (como o PresentMon envia pelo pipe), cortado no meio de um caractere
{ const got = [], p = C.createParser(r => got.push(r)), d = C.createDecoder(), NL = String.fromCharCode(13, 10);
  const b = Buffer.from(String.fromCharCode(0xFEFF) + ['Application,ProcessID,MsBetweenPresents', 'jogo.exe,1,8.3', ''].join(NL), 'utf16le');
  p(d(b.subarray(0, 7))); p(d(b.subarray(7))); assert.deepStrictEqual(got, [{ app: 'jogo.exe', pid: 1, ft: 8.3 }]); console.log('overlay utf16 OK'); }
