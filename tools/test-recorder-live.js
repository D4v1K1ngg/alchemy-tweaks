// Captura de verdade (precisa de administrador e de algo renderizando): 2 rodadas cronometradas com o overlay ligado junto,
// depois uma captura manual encerrada por stop() e um cancelamento. Usa pasta temporaria; nao toca no historico do usuario.
// Uso: ALCHEMY_CAP_SESSION=Teste ALCHEMY_OV_SESSION=TesteOv npx electron tools/test-recorder-live.js --out=pasta
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), os = require('os'), path = require('path');
const { createRecorder } = require('../src/recorder');
const { createOverlay } = require('../src/overlay');
const out = process.argv.find(a => a.startsWith('--out='))?.slice(6) || path.join(os.tmpdir(), 'alchemy-rec'); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const ov = createOverlay({ load: () => ({ hotkey: 'Control+Alt+O' }), save: () => {}, isAdmin: () => true, preferred: () => null, log: () => {}, onChange: () => {} });
  ov.set({ enabled: true });
  let cfg = { duration: 8, delay: 2, rounds: 2, sound: false, hotkey: 'Alt+F9' }; const phases = [];
  const rec = createRecorder({ dir: out, load: () => cfg, save: s => (cfg = s), isAdmin: () => true, preferred: () => null, refreshHz: async () => 144, log: (l, m) => console.log(l, m), onState: s => { const p = s.state.phase; if (phases.at(-1) !== p) phases.push(p); } });
  rec.init(); console.log('atalho registrado:', rec.status().hotkeyOk);
  const shoot = async () => { const w = BrowserWindow.getAllWindows().find(x => x.getTitle() === 'Alchemy Captura'); if (!w) return console.log('sem aviso na tela'); console.log('aviso:', (await w.webContents.executeJavaScript('document.body.innerText')).split(String.fromCharCode(10)).join(' | ')); fs.writeFileSync(path.join(out, 'banner.png'), (await w.webContents.capturePage()).toPNG()); };
  const run = rec.start({ note: 'teste' }); await wait(6000); await shoot();
  console.log('overlay junto, FPS:', await ov.window.webContents.executeJavaScript('document.querySelector(".it.big b")?.textContent'));
  console.log('resultado:', JSON.stringify(await run));
  console.log('fases:', phases.join(' > '));
  for (const h of rec.history()) { const f = rec.get(h.id); console.log(`- ${h.name}: ${h.fpsAvg} fps, 1% ${h.fps1Low}, ${h.seconds}s, quadros ${h.frames}, sensores ${f.sensors?.length ?? '-'}, pontos ${f.timeline?.length ?? '-'}, travadinhas ${f.eventCount ?? h.stutters}, csv ${!!rec.csvPath(h.id)}, processo ${h.process}`); }
  rec.set({ duration: 0, rounds: 1, delay: 0 }); const t0 = Date.now(); const manual = rec.start({}); await wait(7000); rec.toggle(); const r2 = await manual; const m = rec.history().at(-1);
  console.log(`manual: ${JSON.stringify(r2)} em ${((Date.now() - t0) / 1000).toFixed(1)}s -> ${m.seconds}s capturados, ${m.fpsAvg} fps`);
  const c = rec.start({}); await wait(3000); rec.cancel(); console.log('cancelamento:', JSON.stringify(await c), 'historico:', rec.history().length);
  await wait(1500); ov.set({ enabled: false }); rec.shutdown(); ov.shutdown(); await wait(2000); app.exit(0);
});
