// Exercita o overlay de verdade: alterna itens, cores e formato, confere se o FPS continua, se a janela acompanha o conteudo
// e salva imagens. Precisa de algo renderizando (um jogo). Nao grava ajustes.
// Uso: ALCHEMY_OV_SESSION=Teste npx electron tools/test-overlay-toggle.js [pasta]
const { app } = require('electron');
const fs = require('fs'), os = require('os'), path = require('path');
const { createOverlay } = require('../src/overlay');
const core = require('../src/overlay-core');
const out = process.argv.find(a => a.startsWith('--out='))?.slice(6) || path.join(os.tmpdir(), 'alchemy-overlay'); fs.mkdirSync(out, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const ov = createOverlay({ load: () => ({ enabled: false, hotkey: 'Control+Alt+O' }), save: () => {}, isAdmin: () => true, preferred: () => null, log: (l, m) => console.log(l, m), onChange: () => {} });
  const read = async (tag, shot) => {
    const w = ov.window, r = await w.webContents.executeJavaScript('(() => { const b = document.getElementById("box").getBoundingClientRect(); return { w: Math.ceil(b.width), h: Math.ceil(b.height), fps: document.querySelector(".it.big b")?.textContent, text: document.body.innerText.split(String.fromCharCode(10)).join(" ") }; })()');
    const wb = w.getBounds();
    console.log(`${tag.padEnd(14)} fps=${r.fps} janela=${wb.width}x${wb.height} conteudo=${r.w}x${r.h}`);
    if (shot) { console.log('  ', r.text.slice(0, 420)); fs.writeFileSync(path.join(out, shot), (await w.webContents.capturePage()).toPNG()); }
  };
  ov.set({ enabled: true }); await wait(4500); await read('padrao', 'v.png');
  for (let i = 0; i < 6; i++) { ov.set({ metrics: { power: i % 2 === 0 } }); await wait(150 + i * 200); }
  await wait(2500); await read('potencia x6');
  ov.set({ metrics: Object.fromEntries(core.METRICS.map(k => [k, true])), preset: 'ciano', scale: 1.2 }); await wait(3500); await read('tudo ligado', 'all.png');
  ov.set({ layout: 'horizontal', preset: 'afterburner', outline: true, font: 'bahnschrift', opacity: 0.4, scale: 1, corner: 'top-right', metrics: Object.fromEntries(core.METRICS.map(k => [k, ['fps', 'low1', 'graph', 'gpu', 'temp', 'power', 'cpu', 'ram'].includes(k)])) }); await wait(3500); await read('barra', 'h.png');
  ov.set({ interval: 500, metrics: { fps: false, low1: false, graph: false } }); await wait(2000); await read('sem fps'); ov.set({ metrics: { fps: true } }); await wait(3500); await read('fps de volta');
  ov.set({ enabled: false }); await wait(2000); ov.shutdown(); app.exit(0);
});
