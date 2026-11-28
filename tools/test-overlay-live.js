// Teste real do overlay (modo bandeja: so o processo principal + a janelinha). Abre o overlay por ~14 s, le o que ele mostra,
// salva uma imagem, mede a memoria e a CPU do app e desliga. Nao grava ajustes. Uso: npx electron tools/test-overlay-live.js [pasta]
const { app } = require('electron');
const fs = require('fs'), os = require('os'), path = require('path');
const { createOverlay } = require('../src/overlay');
const out = process.argv[2] || path.join(os.tmpdir(), 'alchemy-overlay'); fs.mkdirSync(out, { recursive: true });
const admin = (() => { try { require('child_process').execSync('net session', { stdio: 'ignore' }); return true; } catch { return false; } })();
const wait = ms => new Promise(r => setTimeout(r, ms));
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  const log = (l, m) => console.log(l, m);
  const ov = createOverlay({ load: () => ({ enabled: false, metrics: { power: true, vram: true } }), save: () => {}, isAdmin: () => admin, preferred: () => null, log, onChange: () => {} });
  ov.init(); console.log('admin', admin);
  ov.set({ enabled: true });
  for (const t of [4, 4, 4]) {
    await wait(t * 1000); app.getAppMetrics();
    console.log('texto:', await ov.window.webContents.executeJavaScript('document.body.innerText.replace(/\\n+/g, " | ")'));
  }
  const m = app.getAppMetrics();
  console.log('memoria privada MB:', Math.round(m.reduce((a, p) => a + (p.memory.privateBytes || p.memory.workingSetSize), 0) / 1024), '| processos:', m.map(p => `${p.type}:${Math.round((p.memory.privateBytes || p.memory.workingSetSize) / 1024)}`).join(' '));
  console.log('cpu % (soma dos processos do app):', m.reduce((a, p) => a + p.cpu.percentCPUUsage, 0).toFixed(1));
  fs.writeFileSync(path.join(out, 'overlay.png'), (await ov.window.webContents.capturePage()).toPNG());
  console.log('janela:', JSON.stringify(ov.window.getBounds()), 'sempre no topo:', ov.window.isAlwaysOnTop());
  ov.set({ enabled: false }); await wait(2500); ov.shutdown(); console.log('saida:', out); app.exit(0);
});
