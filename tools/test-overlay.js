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
assert.deepStrictEqual(C.parseSmi('37, 54, 112.50, 2100, 8192'), { util: 37, temp: 54, power: 112.5, vramUsed: 2100, vramTotal: 8192 }); assert.strictEqual(C.parseSmi('erro'), null);
const d = C.sanitize({ enabled: 1, corner: 'meio', scale: 9, opacity: -1, hotkey: 'Control+C', metrics: { fps: false, x: true } });
assert(d.enabled && d.corner === 'top-left' && d.scale === 1.6 && d.opacity === 0.35 && d.hotkey === C.HOTKEYS[0] && d.metrics.fps === false && !('x' in d.metrics));
const p = C.place('bottom-right', { x: 0, y: 0, width: 1920, height: 1080 }, 190, 150); assert.deepStrictEqual(p, { x: 1718, y: 918, width: 190, height: 150 });
assert(C.size(C.sanitize({ metrics: { graph: false } })).height < C.size(C.sanitize({})).height);
console.log('overlay OK');
// UTF-16 (como o PresentMon envia pelo pipe), cortado no meio de um caractere
{ const got = [], p = C.createParser(r => got.push(r)), d = C.createDecoder(), NL = String.fromCharCode(13, 10);
  const b = Buffer.from(String.fromCharCode(0xFEFF) + ['Application,ProcessID,MsBetweenPresents', 'jogo.exe,1,8.3', ''].join(NL), 'utf16le');
  p(d(b.subarray(0, 7))); p(d(b.subarray(7))); assert.deepStrictEqual(got, [{ app: 'jogo.exe', pid: 1, ft: 8.3 }]); console.log('overlay utf16 OK'); }
