const { app, BrowserWindow, ipcMain, shell, clipboard } = require('electron');
const { execFileSync, spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const engine = require('./engine');
const { undoOf } = require('./tweak-details');
const system = require('./system');
const netdiag = require('./net');
const usb = require('./usb');
const apps = require('./apps');

let win;
let busy = false;

const isAdmin = () => {
  try { execFileSync('net', ['session'], { stdio: 'ignore' }); return true; } catch { return false; }
};

// ---- estado (o que ja foi aplicado) e logs, em %APPDATA%\Alchemy Tweaks ----
const stateFile = () => path.join(app.getPath('userData'), 'applied.json');
const logDir = () => path.join(app.getPath('userData'), 'logs');
let logFile;

const readApplied = () => { try { return JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch { return {}; } };
const writeApplied = s => fs.writeFileSync(stateFile(), JSON.stringify(s, null, 2));

function log(level, msg) {
  const line = `[${new Date().toISOString().replace('T', ' ').slice(0, 19)}] [${level}] ${msg}`;
  try { fs.appendFileSync(logFile, line + '\n'); } catch {}
  win?.webContents.send('log', line);
}


// copia de seguranca do estado de reversao antes de qualquer escrita (guarda as 10 mais recentes)
function backupState() {
  try {
    const src = path.join(process.env.ProgramData || 'C:\ProgramData', 'AlchemyTweaks', 'state', 'rollback-state.json');
    if (!fs.existsSync(src)) return;
    const dir = path.join(app.getPath('userData'), 'backups'); fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(src, path.join(dir, `rollback-${new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19)}.json`));
    fs.readdirSync(dir).sort().slice(0, -10).forEach(f => fs.unlinkSync(path.join(dir, f)));
  } catch (e) { log('WARN', `Backup do estado de reversao falhou: ${e.message}`); }
}

function createWindow() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 980, minHeight: 640,
    backgroundColor: '#dfe2e5', title: 'Alchemy Tweaks',
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#dfe2e5', symbolColor: '#2b3345', height: 40 },
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
  });
  win.setMenuBarVisibility(false);
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.on('resize', () => syncTitlebar());
  win.webContents.on('did-finish-load', () => syncTitlebar(700));
  // com overlay ou Modo Jogo ligados, fechar a janela mantem o app na bandeja. Com o overlay, a janela principal e
  // destruida para liberar memoria (a nao ser que haja uma operacao em andamento na tela); ela volta pelo icone da bandeja.
  win.on('close', e => {
    if (app.isQuitting || !tray) return;
    if (overlay?.enabled || recorder?.busy || recorder?.settings.keepInTray) { e.preventDefault(); win.hide(); releaseWindow(); }
    else if (gm?.settings.enabled) { e.preventDefault(); win.hide(); }
  });
  const mine = win; win.on('closed', () => { if (win === mine) { win = null; lhmod.stopAll(); } });   // sem tela, ninguém lê os sensores
}
let inTray = false;
async function releaseWindow() {
  const w = win; if (!w) return;
  const working = busy || await w.webContents.executeJavaScript('typeof Progress !== "undefined" && Progress.active()').catch(() => false);
  if (!working && w === win && !w.isDestroyed() && !w.isVisible()) { inTray = true; w.destroy(); log('INFO', 'Janela fechada: o app continua na bandeja'); }
}

// A faixa dos botoes minimizar/maximizar/fechar e desenhada pelo Windows por cima da pagina; sem acertar a cor ela vira um retangulo
// escuro no tema claro. Le a cor real da pagina logo atras dela (inclui o brilho do fundo) e escolhe o simbolo claro ou escuro.
let tbTimer = null;
function syncTitlebar(delay = 120) {
  clearTimeout(tbTimer);
  tbTimer = setTimeout(async () => {
    try {
      if (!win || win.isDestroyed() || process.platform !== 'win32') return;
      const w = win.getContentSize()[0];
      const img = await win.webContents.capturePage({ x: Math.max(0, w - 120), y: 4, width: 12, height: 12 });
      const b = img.toBitmap(); if (b.length < 4) return;
      const [B, G, R] = [b[0], b[1], b[2]], hex = '#' + [R, G, B].map(v => v.toString(16).padStart(2, '0')).join('');
      const lum = (0.299 * R + 0.587 * G + 0.114 * B) / 255;
      if (process.env.ALCHEMY_TB_DEBUG) console.log('TB', hex, lum.toFixed(2));
      win.setTitleBarOverlay({ color: hex, symbolColor: lum > 0.55 ? '#2b3345' : '#c9d1e0', height: 40 });
    } catch {}
  }, delay);
}
ipcMain.handle('titlebar:sync', () => { syncTitlebar(180); return true; });

// segunda abertura (ex.: com o app na bandeja): encerra esta e traz a primeira para a frente
if (!app.requestSingleInstanceLock()) { app.exit(0); }

app.whenReady().then(() => {
  fs.mkdirSync(logDir(), { recursive: true });
  logFile = path.join(logDir(), new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19) + '.log');
  createWindow();
  win.webContents.once('did-finish-load', () => {
    syncTitlebar(700);
    log('INFO', `Sessao iniciada — ${engine.tweaks.length} tweaks, admin=${isAdmin()}`);
    // captura de tela para testes: ALCHEMY_SHOT=arquivo.png npm start
    if (process.env.ALCHEMY_SHOT) setTimeout(async () => {
      await win.webContents.executeJavaScript(process.env.ALCHEMY_SHOT_JS || '0');
      await new Promise(r => setTimeout(r, 1500));
      fs.writeFileSync(process.env.ALCHEMY_SHOT, (await win.webContents.capturePage()).toPNG()); if (process.env.ALCHEMY_SHOT_TITLE) console.log('TITLE:', await win.webContents.executeJavaScript('document.title'));
      quitSoon();
    }, Number(process.env.ALCHEMY_SHOT_DELAY || 1200));
    // varias capturas numa execucao: ALCHEMY_SHOTS='[{"js":"go(\"home\")","wait":3000,"file":"a.png"}, ...]'
    if (process.env.ALCHEMY_SHOTS) setTimeout(async () => {
      for (const s of JSON.parse(process.env.ALCHEMY_SHOTS)) {
        try { await win.webContents.executeJavaScript(s.js); } catch (e) { console.log('SHOT-ERR', s.file, e.message); }
        await new Promise(r => setTimeout(r, s.wait || 2000));
        if (!win) return;   // o app foi para a bandeja (teste do modo bandeja): continua rodando
        fs.writeFileSync(s.file, (await win.webContents.capturePage()).toPNG());
      }
      quitSoon();
    }, 2000);
  });
});
// nos ganchos de teste: sai de vez mesmo que algo segure o encerramento normal
const quitSoon = () => { app.quit(); setTimeout(() => app.exit(0), 6000); };
app.on('second-instance', () => showWin());
app.on('window-all-closed', () => { if (app.isQuitting || !tray || !(inTray || overlay?.enabled || gm?.settings.enabled || recorder?.busy)) app.quit(); });

let liveTimer = null;
ipcMain.handle('init', () => {
  liveTimer ||= setInterval(() => win?.webContents.send('live', system.sample()), 2000);
  let logs = [];
  try { logs = fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean); } catch {}
  return { resume: fs.existsSync(path.join(app.getPath('userData'), 'setup-pending.json')), tweaks: engine.tweaks.map(t => ({ ...t, undo: undoOf(t) })), profiles: engine.profiles, applied: readApplied(), admin: isAdmin(), user: require('os').userInfo().username, host: require('os').hostname(), version: app.getVersion(), logs };
});
ipcMain.handle('sysinfo', () => system.sysinfo());
// leituras leves da tela inicial: placa de vídeo (nvidia-smi) e total de bytes da rede (netstat -e, local)
ipcMain.handle('dash:gpu', async () => { const now = lhmod.current(); return { gpu: await sensors.gpu(), cpuTemp: now.cpu?.temp ?? null, cpuPending: !!now.pending }; });
ipcMain.handle('dash:bytes', () => new Promise(res => require('child_process').execFile('netstat.exe', ['-e'], { windowsHide: true, timeout: 4000 }, (e, out) => {
  const m = !e && String(out).match(/^Bytes\s+(\d+)\s+(\d+)/im); res(m ? { at: Date.now(), down: Number(m[1]), up: Number(m[2]) } : null);
})));

ipcMain.handle('relaunch-admin', () => {
  const args = app.isPackaged ? [] : [app.getAppPath()];
  const list = args.map(a => `'${a}'`).join(',');
  spawn('powershell.exe', ['-NoProfile', '-Command',
    `Start-Process -Verb RunAs -FilePath '${process.execPath}'${list ? ` -ArgumentList ${list}` : ''}`], { detached: true, stdio: 'ignore' }).unref();
  app.quit();
});

ipcMain.handle('open-logs', () => shell.openPath(logDir()));

// comunidade no Discord e relatório de problema: o app não envia nada, só copia o texto que a pessoa revisou
const report = require('./report');
const COMMUNITY = 'https://discord.gg/qWQKsDx7VR';
const personNames = () => [require('os').userInfo().username, require('os').hostname(), readProfile()?.name];
ipcMain.handle('community:open', () => shell.openExternal(COMMUNITY).then(() => true));
ipcMain.handle('report:draft', async () => {
  const dir = logDir();
  let logs = [];
  try { logs = fs.readdirSync(dir).filter(f => f.endsWith('.log')).sort().slice(-3).map(f => fs.readFileSync(path.join(dir, f), 'utf8').split('\n')); } catch {}
  const { release } = require('os');
  const hardware = pcinfo.text(await pcinfo.read()) || `Windows ${release()}.`;
  return report.build({ version: app.getVersion(), hardware, logs, names: personNames() });
});
ipcMain.handle('report:send', async (_e, text) => {
  const clean = report.sanitize(text, personNames()).slice(0, 2000);
  if (FAKE_RUN) return clean;
  clipboard.writeText(clean);
  await shell.openExternal(COMMUNITY);
  return clean;
});

// só nos testes de tela (ALCHEMY_FAKE_RUN=1): nada é aplicado nem medido de verdade
const FAKE_RUN = process.env.ALCHEMY_FAKE_RUN === '1';
ipcMain.handle('run', async (_e, { ids, action, restorePoint }) => {
  if (FAKE_RUN) { const applied = readApplied(); for (const id of ids) { if (action === 'apply') applied[id] = Date.now(); else delete applied[id]; } return { ok: ids.length, fail: 0, applied }; }
  if (busy) return { error: 'Ja existe uma execucao em andamento.' };
  if (!isAdmin()) return { error: 'Execute o Alchemy Tweaks como administrador.' };
  busy = true;
  backupState();
  try {
    if (action === 'apply' && restorePoint) {
      log('INFO', 'Criando ponto de restauracao do sistema...');
      win?.webContents.send('progress', { phase: 'stage', label: 'Criando ponto de restauração do sistema…' });
      const r = await engine.createRestorePoint();
      log(r.ok ? 'OK' : 'WARN', r.ok ? 'Ponto de restauracao criado' : `Falha ao criar ponto de restauracao: ${r.out.split('\n')[0]}`);
    }
    const applied = readApplied();
    const verb = action === 'apply' ? 'Aplicado' : 'Revertido';
    let ok = 0, fail = 0;
    win?.webContents.send('progress', { phase: 'stage', label: action === 'apply' ? 'Aplicando tweaks…' : 'Revertendo tweaks…' });
    await engine.run(ids, action, ev => {
      if (ev.type === 'log') log(ev.level, ev.msg);
      else if (ev.type === 'out') log('INFO', `  ${ev.msg}`);
      else if (ev.type === 'begin') win?.webContents.send('progress', { phase: 'begin', id: ev.id, name: engine.byId.get(ev.id)?.nome, at: Date.now() });
      else {
        const name = engine.byId.get(ev.id).nome;
        if (ev.ok) {
          ok++;
          if (action === 'apply') applied[ev.id] = Date.now(); else delete applied[ev.id];
          log('OK', `${verb}: ${ev.id} ${name}`);
        } else { fail++; log('ERROR', `Falha em ${ev.id} ${name}: ${ev.error}`); }
        writeApplied(applied);
        win?.webContents.send('progress', { phase: 'done', id: ev.id, name, ok: ev.ok, error: ev.error, applied: { ...applied } });
      }
    }, { ...applied });
    log(fail ? 'WARN' : 'OK', `Concluido: ${ok} ok, ${fail} falha(s)`);
    return { ok, fail, applied };
  } finally { busy = false; }
});

// ---- rede (somente leitura) ----
const testStore = require('./tests-store');
const testsFile = () => path.join(app.getPath('userData'), 'tests.json');
const keep = (key, r) => (testStore.save(testsFile(), key, r), r);
ipcMain.handle('net:quick', async () => keep('quick', await netdiag.quick()));
ipcMain.handle('net:bloat', async () => {
  try { return keep('net', await netdiag.bufferbloat(ev => win?.webContents.send('net:event', ev))); }
  catch (e) { return { error: e.message }; }
});
ipcMain.handle('net:cancel', () => netdiag.cancel());

// ---- USB ----
ipcMain.handle('usb:scan', () => usb.scan());
ipcMain.handle('usb:msi', async (_e, { id, enable }) => {
  if (busy) return { error: 'Ja existe uma execucao em andamento.' };
  if (!isAdmin()) return { error: 'Execute o Alchemy Tweaks como administrador.' };
  busy = true;
  try {
    const blocks = usb.msiBlocks(id, enable);
    let res = { ok: false, error: 'sem resultado' };
    await engine.runBlocks(blocks, ev => {
      if (ev.type === 'out') log('INFO', `  ${ev.msg}`);
      else if (ev.type === 'result') res = { ok: ev.ok, error: ev.error };
    });
    log(res.ok ? 'OK' : 'ERROR', `MSI ${enable ? 'ativado' : 'revertido'} em ${id.slice(0, 40)}…${res.ok ? ' (reinicie o PC para valer)' : ': ' + res.error}`);
    return res;
  } catch (e) { return { error: e.message }; } finally { busy = false; }
});

// ---- apps (winget) ----
ipcMain.handle('apps:scan', () => apps.scan());
ipcMain.handle('apps:update', async (_e, { ids }) => {
  if (!isAdmin()) return { error: 'Execute o Alchemy Tweaks como administrador.' };
  try {
    log('INFO', `Atualizando ${ids.length} app(s) via winget…`);
    const r = await apps.update(ids, ev => {
      win?.webContents.send('apps:event', ev);
      if (ev.type === 'done') log(ev.ok ? 'OK' : 'ERROR', `winget ${ev.ok ? 'atualizou' : 'falhou em'} ${ev.id}${ev.ok ? '' : ` (código ${ev.code})`}`);
    });
    return r;
  } catch (e) { return { error: e.message }; }
});
ipcMain.handle('apps:cancel', () => apps.cancel());

// ---- avancado (prioridade por jogo, CFG, MTU) ----
const { dialog } = require('electron');
const adv = require('./advanced');

// executa blocos de escrita com as mesmas guardas dos tweaks (admin, uma execucao por vez, log)
async function writeOp(label, makeBlocks) {
  if (busy) return { error: 'Ja existe uma execucao em andamento.' };
  if (!isAdmin()) return { error: 'Execute o Alchemy Tweaks como administrador.' };
  busy = true;
  backupState();
  try {
    let res = { ok: false, error: 'sem resultado' };
    await engine.runBlocks(makeBlocks(), ev => {
      if (ev.type === 'out') log('INFO', `  ${ev.msg}`);
      else if (ev.type === 'result') res = { ok: ev.ok, error: ev.error };
    });
    log(res.ok ? 'OK' : 'ERROR', res.ok ? label : `${label} — falhou: ${res.error}`);
    return res;
  } catch (e) { return { error: e.message }; } finally { busy = false; }
}
const safe = fn => async (_e, a) => { try { return await fn(a); } catch (e) { return { error: e.message }; } };

ipcMain.handle('adv:pick', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Selecione o executável do jogo', properties: ['openFile'], filters: [{ name: 'Executável', extensions: ['exe'] }] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('adv:prio-status', safe(a => adv.prioStatus(a.exe)));
ipcMain.handle('adv:prio-set', (_e, a) => writeOp(`Prioridade ${a.value == null ? 'removida' : 'definida'} para ${path.basename(a.exe || '')}`, () => adv.prioBlocks(a.exe, a.value)));
ipcMain.handle('adv:cfg-status', safe(a => adv.cfgStatus(a.exe)));
ipcMain.handle('adv:cfg-set', (_e, a) => writeOp(`CFG ${a.disable ? 'desativado' : 'restaurado'} para ${path.basename(a.exe || '')}`, () => adv.cfgBlocks(a.exe, a.disable)));
ipcMain.handle('adv:ifaces', () => adv.interfaces());
ipcMain.handle('adv:mtu-best', () => adv.bestMtu());
ipcMain.handle('adv:mtu-set', (_e, a) => writeOp(`MTU ${a.mtu} aplicado em ${a.name}`, () => adv.mtuBlocks(a.name, a.mtu)));
ipcMain.handle('adv:mtu-revert', (_e, a) => writeOp(`MTU revertido em ${a.name}`, () => adv.mtuRevertBlocks(a.name)));

// ---- firewall / QoS ----
const fwmod = require('./firewall');
ipcMain.handle('fw:status', () => fwmod.status());
ipcMain.handle('fw:apply', (_e, a) => writeOp(`Firewall: regras criadas para ${a.name}`, () => fwmod.fwBlocks(a.name, a.tcp, a.udp)));
ipcMain.handle('fw:remove', () => writeOp('Firewall: regras Alchemy_FW_* removidas', () => fwmod.fwRemoveBlocks()));
ipcMain.handle('qos:apply', (_e, a) => writeOp(`QoS DSCP 46 aplicado a ${a.exe}`, () => fwmod.qosBlocks(a.name, a.exe)));
ipcMain.handle('qos:remove', () => writeOp('QoS: politicas do Alchemy removidas', () => fwmod.qosRemoveBlocks()));

// ---- benchmark ----
const bench = require('./bench');
const benchFile = () => path.join(app.getPath('userData'), 'benchmark.json');
ipcMain.handle('bench:history', () => bench.withDeltas(bench.read(benchFile())));
async function runBench(label) {
    log('INFO', 'Benchmark iniciado (≈ 12 s) — evite usar o PC durante a medição');
    const r = await bench.run(ev => win?.webContents.send('bench:event', ev));
    const hist = bench.save(benchFile(), label, r, Object.keys(readApplied()).length);
    log('OK', `Benchmark concluído: CPU ${r.cpu} MB/s, RAM ${r.mem} GB/s, timer ${r.latency.avg} ms`);
    return { history: bench.withDeltas(hist), latest: r };
}
ipcMain.handle('bench:run', async (_e, { label }) => {
  try { return await runBench(label); } catch (e) { return { error: e.message }; }
});
ipcMain.handle('bench:clear', () => { try { fs.unlinkSync(benchFile()); } catch {} return []; });

// ---- manutencao: memoria, inicializacao, apps pre-instalados, saude ----
const hk = require('./housekeeping');
ipcMain.handle('hk:mem-status', () => hk.memStatus());
ipcMain.handle('hk:mem-purge', () => writeOp('Memoria em standby liberada', () => hk.memPurgeBlocks()));
ipcMain.handle('hk:startup-list', () => hk.startupList());
ipcMain.handle('hk:startup-set', (_e, a) => writeOp(`Inicializacao: ${a.id.split('|').pop()} ${a.enable ? 'ativado' : 'desativado'}`, () => hk.startupBlocks(a.id, a.enable)));
ipcMain.handle('hk:bloat-list', () => hk.bloatList());
ipcMain.handle('hk:bloat-remove', async (_e, a) => {
  if (busy) return { error: 'Ja existe uma execucao em andamento.' };
  if (!isAdmin()) return { error: 'Execute o Alchemy Tweaks como administrador.' };
  busy = true;
  try {
    let ok = 0, fail = 0;
    await engine.runBlocks(hk.bloatBlocks(a.full), ev => {
      if (ev.type === 'result') { ev.ok ? ok++ : fail++; log(ev.ok ? 'OK' : 'ERROR', `App ${ev.ok ? 'removido' : 'nao removido'}: ${ev.id.replace('appx:', '')}${ev.ok ? '' : ' — ' + ev.error}`); }
    });
    return { ok, fail };
  } catch (e) { return { error: e.message }; } finally { busy = false; }
});
ipcMain.handle('hk:health', () => hk.health());

// ---- diagnostico geral (somente leitura) ----
const diag = require('./diagnostics');
const diagFile = () => path.join(app.getPath('userData'), 'diagnostics.json');
const readDiag = () => { try { return JSON.parse(fs.readFileSync(diagFile(), 'utf8')); } catch { return []; } };
let lastDiag = null;
const diagLast = () => path.join(app.getPath('userData'), 'diagnostics-last.json');
ipcMain.handle('diag:last', () => { try { const d = JSON.parse(fs.readFileSync(diagLast(), 'utf8')); lastDiag = d.result; return d; } catch { return null; } });
ipcMain.handle('diag:history', () => readDiag().map(({ f, ...h }) => h));
// roda o diagnóstico, guarda no histórico e como "último"
async function runDiag(emit) {
    log('INFO', 'Diagnóstico geral iniciado (somente leitura)');
    const prev = readDiag().at(-1) || null;
    const r = await diag.run(emit);
    lastDiag = r;
    const entry = { at: r.at, overall: r.overall, areas: r.areas.map(a => ({ id: a.id, score: a.score })), warn: r.findings.filter(f => f.sev === 'warn').length, critical: r.findings.filter(f => f.sev === 'critical').length, f: r.findings.map(f => [f.id, f.sev, f.title]) };
    const all = [...readDiag(), entry];
    const hist = all.slice(-30).map((h, i, a) => (i < a.length - 3 ? { ...h, f: undefined } : h));   // so as 3 ultimas guardam os achados (comparacao)
    fs.writeFileSync(diagFile(), JSON.stringify(hist, null, 2));
    log('OK', `Diagnóstico concluído: nota ${r.overall}/100, ${entry.critical} crítico(s), ${entry.warn} alerta(s)`);
    const out = { result: r, prev, changes: diag.diff(prev?.f, r.findings), history: hist.map(({ f, ...h }) => h) };
    try { fs.writeFileSync(diagLast(), JSON.stringify(out)); } catch {}
    return out;
}
ipcMain.handle('diag:run', async () => {
  try { return await runDiag(ev => win?.webContents.send('diag:event', ev)); } catch (e) { return { error: e.message }; }
});
ipcMain.handle('diag:export', async () => {
  if (!lastDiag) return { error: 'Rode o diagnóstico antes de exportar.' };
  const r = await dialog.showSaveDialog(win, { title: 'Salvar relatório', defaultPath: `diagnostico-${new Date().toISOString().slice(0, 10)}.html`, filters: [{ name: 'Relatório HTML', extensions: ['html'] }, { name: 'Markdown', extensions: ['md'] }] });
  if (r.canceled) return { cancelled: true };
  fs.writeFileSync(r.filePath, /\.md$/i.test(r.filePath) ? diag.markdown(lastDiag) : diag.html(lastDiag), 'utf8'); return { path: r.filePath };
});
// abre apenas paginas de configuracoes conhecidas do Windows
const SETTINGS = new Set(['ms-settings:display-advanced', 'ms-settings:windowsupdate', 'ms-settings:storagesense', 'ms-settings:network', 'windowsdefender:']);
ipcMain.handle('open-settings', (_e, uri) => (SETTINGS.has(uri) ? shell.openExternal(uri).then(() => true) : false));

// ---- hardware: sensores ao vivo e testes sob demanda ----
const sensors = require('./sensors');
const lhmod = require('./lhm');
ipcMain.handle('hw:snapshot', async () => { const [gpu, cpu] = await Promise.all([sensors.gpu(), sensors.cpu()]); return { gpu, cpu, adv: lhmod.current(), advInfo: lhmod.installed() ? lhmod.info() : null }; });
ipcMain.handle('hw:lhm-start', () => { lhmod.start(); return lhmod.installed(); });
ipcMain.handle('hw:lhm-stop', () => { lhmod.stop(); });
ipcMain.handle('hw:static', async () => { const [timer, battery] = await Promise.all([sensors.timer(), sensors.battery()]); return { timer, battery }; });
ipcMain.handle('hw:stress', async (_e, { seconds }) => {
  try { log('INFO', `Teste térmico da CPU iniciado (${seconds}s)`); const r = await sensors.cpuStress(Math.min(60, Math.max(10, seconds | 0)), ev => win?.webContents.send('hw:event', ev)); keep('stress', r); log('OK', r.cancelled ? 'Teste térmico cancelado' : `Teste térmico: ${r.verdict} (${r.text})`); return r; }
  catch (e) { return { error: e.message }; }
});
ipcMain.handle('hw:latency', async (_e, { seconds }) => {
  try { log('INFO', `Teste de latência iniciado (${seconds}s)`); const r = await sensors.latencyTest(Math.min(30, Math.max(5, seconds | 0)), ev => win?.webContents.send('hw:event', ev)); keep('latency', r); log('OK', r.cancelled ? 'Teste de latência cancelado' : `Latência: ${r.verdict} (${r.text})`); return r; }
  catch (e) { return { error: e.message }; }
});
ipcMain.handle('hw:cancel', () => sensors.stopCurrent());

const capcore = require('./capture-core');
const { createRecorder } = require('./recorder');
const assistantMod = require('./assistant');
let assistantInstance = null;
const assistant = () => (assistantInstance ||= assistantMod.createAssistant({ dir: path.join(app.getPath('userData'), 'ia'), tweaks: engine.tweaks, log, onProgress: p => win?.webContents.send('ai:progress', p) }));
ipcMain.handle('ai:status', () => assistant().status());
ipcMain.handle('ai:install', () => assistant().install());
ipcMain.handle('ai:cancel', () => assistant().cancel());
ipcMain.handle('ai:remove', () => assistant().remove());
ipcMain.handle('ai:search', (_e, q) => assistant().search(q));
ipcMain.handle('ai:terms', () => shell.openExternal(assistantMod.TERMS));
const consultMod = require('./consultant'), consultCore = require('./consultant-core');
let consultantInstance = null;
const consultant = () => (consultantInstance ||= consultMod.createConsultant({ dir: path.join(app.getPath('userData'), 'ia'), log,
  onProgress: p => win?.webContents.send('cs:progress', p), onToken: t => win?.webContents.send('cs:token', t), busy: () => !!gm?.session || !!recorder?.busy }));
const lastReport = () => { try { return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'diagnostics-last.json'), 'utf8')).result; } catch { return null; } };
ipcMain.handle('cs:get', async () => { const r = lastReport(); return { report: r ? consultCore.view(r) : null, chat: await consultant().status(), search: assistant().status() }; });
ipcMain.handle('cs:install', (_e, key) => consultant().install(key));
ipcMain.handle('cs:cancel', () => consultant().cancel());
ipcMain.handle('cs:remove', (_e, key) => consultant().remove(key));
const knowledge = require('./consultant-knowledge');
const kb = require('./knowledge-base');
const pcinfo = require('./pcinfo');
const chats = require('./chats');
const chatsFile = () => path.join(app.getPath('userData'), 'chats.json');
ipcMain.handle('chats:list', () => chats.list(chatsFile()));
ipcMain.handle('chats:get', (_e, id) => chats.get(chatsFile(), String(id)));
ipcMain.handle('chats:save', (_e, chat) => { try { return chats.save(chatsFile(), chat || {}); } catch (e) { log('WARN', `IA: conversa não salva (${e.message})`); return null; } });
ipcMain.handle('chats:remove', (_e, id) => chats.remove(chatsFile(), String(id)));
ipcMain.handle('chats:clear', () => chats.clear(chatsFile()));
// perfil do dono (nome opcional, digitado na tela de boas-vindas); fica só neste PC
const profileFile = () => path.join(app.getPath('userData'), 'profile.json');
const readProfile = () => { try { return JSON.parse(fs.readFileSync(profileFile(), 'utf8')); } catch { return null; } };
const cleanName = n => String(n || '').replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 30);
ipcMain.handle('profile:get', () => readProfile());
ipcMain.handle('profile:set', (_e, name) => { const p = { name: cleanName(name), at: Date.now() }; fs.writeFileSync(profileFile(), JSON.stringify(p)); return p; });
const KB_MIN = 0.4;   // semelhança mínima para um artigo entrar na conversa (medida com perguntas de teste)
ipcMain.handle('kb:open', (_e, tag) => { const a = kb.get(String(tag)); return a?.source ? shell.openExternal(a.source).then(() => true) : false; });
const guide = require('./consultant-guide');
const readFileJson = (name, fallback) => { try { return JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), name), 'utf8')); } catch { return fallback; } };
async function appData() {
  let games = [];
  try {
    const hidden = new Set(readJson(hiddenFile(), []));
    games = (await library()).filter(g => !hidden.has(g.id)).map(g => { const p = gamesm.profileFor(g); return { name: g.name, kindLabel: p.kind.label, tips: p.tips, disk: g.disk, size: g.size, advice: g.advice.map(a => a.text) }; });
  } catch (e) { log('WARN', `IA: jogos não lidos (${e.message})`); }
  let check = null;
  try { check = checkup().facts('plan') || checkup().facts('result'); } catch (e) { log('WARN', `IA: check-up não lido (${e.message})`); }
  return { checkup: check, captures: readFileJson('captures.json', []), applied: readApplied(), history: readDiag(), games, tests: testStore.read(testsFile()), bench: bench.read(benchFile()) };
}
ipcMain.handle('cs:ask', async (_e, a) => {
  const r = lastReport(); if (!r) return { error: 'Faça o diagnóstico primeiro.' };
  const questions = (Array.isArray(a.messages) ? a.messages : []).filter(m => m?.role === 'user').map(m => String(m.content).slice(0, 500)).slice(-2);
  const last = questions.at(-1) || '';
  if (a.web || require('./web-search').wantsWeb(last)) return webAnswer(a.key, a.messages);
  const direct = guide.direct(last);
  const offer = (answer, list) => guide.proposals(last, answer, { tweaks: engine.tweaks, applied: readApplied(), undoOf, actions: list });
  if (direct) return { ...direct, direct: true, proposals: offer(direct.text, direct.actions) };   // "onde fica" e "faça o teste": responde o código, na hora
  const rank = assistant().status().installed ? async (q, docs, n) => (await assistant().related(q, docs, n)).tags : null;
  const lastAnswer = [...(a.messages || [])].reverse().find(m => m?.role === 'assistant');
  const extra = await knowledge.select(questions, await appData(), engine.tweaks, rank, String(lastAnswer?.content || '').slice(0, 3500));
  const facts = knowledge.relevantFacts(questions, consultCore.tagged(r), extra);
  win?.webContents.send('cs:facts', facts);   // o quadro aparece antes de a IA comecar a escrever
  const meaning = assistant().status().installed ? async (q, docs, n) => (await assistant().related(q, docs, n, KB_MIN)).tags : null;
  const articles = await kb.select(questions, consultCore.tagged(r), meaning);
  const sheet = pcinfo.text(await pcinfo.read());
  const all = [...(sheet ? [{ tag: 'S1', title: 'Ficha do PC', text: sheet }] : []), ...extra, ...articles.map(({ tag, title, text }) => ({ tag, title, text }))];
  const res = await consultant().ask(a.key, r, a.messages, { extra: all, facts, owner: readProfile()?.name });
  // pergunta sobre um problema: no fim, a oferta de procurar na comunidade (o require fica logo abaixo)
  const problem = community.isProblem(last);
  const ask = [...(problem ? [{ kind: 'community', ask: last }] : []), ...(require('./web-search').shouldOffer(last, articles.length, problem) ? [{ kind: 'web', ask: last }] : [])];
  return res.error ? res : { ...res, facts, actions: guide.actions(last), proposals: [...offer(res.text || '', guide.actions(last)) || [], ...ask], sources: [...(sheet ? [{ tag: 'S1', title: 'Ficha do PC', go: ['hardware'] }] : []), ...extra.map(({ tag, title, go }) => ({ tag, title, go })), ...articles.map(({ tag, title, source }) => ({ tag, title, kb: true, source }))] };
});
ipcMain.handle('cs:stop', () => consultant().stop());
// busca na web: interruptor ligado ou pedido explícito. A IA monta as consultas só com o que a pessoa escreveu; saem do PC
// só elas (limpas de nome, caminho e IP) e aparecem na resposta
async function webAnswer(key, history) {
  const web = require('./web-search'), { net } = require('electron');
  const clean = s => report.sanitize(s, personNames()).replace(/\s+/g, ' ').trim();
  const turns = (Array.isArray(history) ? history : []).filter(m => m?.role === 'user').map(m => clean(m.content).slice(0, 300)).slice(-4);
  if (!turns.at(-1)) return { error: 'Escreva o que pesquisar.' };
  const plan = await consultant().complete(key, web.planMessages(turns), () => {}, 160, 0);
  if (plan.error || plan.stopped) return plan.error ? plan : { text: '', stopped: true };
  let queries = web.parseQueries(plan.text).map(clean).filter(Boolean);
  if (!queries.length) queries = [turns.at(-1).slice(0, 200)];
  const rank = assistant().status().installed ? async (q, docs, n) => (await assistant().related(q, docs, n)).tags : null;
  const found = await web.research(queries, { rank, searcher: (url, o) => net.fetch(url, o) });
  if (found.error) { log('WARN', `IA: busca na web falhou (${found.error})`); return found; }
  const res = await consultant().complete(key, web.messages(turns, found.passages), t => win?.webContents.send('cs:token', t), 1100, 0.3);
  return res.error ? res : { ...res, sources: found.sources, web: true, searched: queries };
}
// abre só os endereços que a própria busca devolveria (http/https públicos)
ipcMain.handle('web:open', (_e, url) => { const x = require('./web-search').webUrl(String(url)); return x ? shell.openExternal(x.href).then(() => true) : false; });
// soluções da comunidade: só no clique em Sim; baixa o arquivo publicado e procura aqui no PC
const community = require('./community');
ipcMain.handle('community:search', async (_e, q) => {
  // ALCHEMY_COMMUNITY_FILE: arquivo de exemplo nos testes de tela
  const fake = process.env.ALCHEMY_COMMUNITY_FILE;
  const data = await community.load({ cacheFile: path.join(app.getPath('userData'), 'comunidade.json'), ...(fake ? { fetcher: async () => ({ ok: true, status: 200, text: async () => fs.readFileSync(fake, 'utf8') }), cacheFile: path.join(app.getPath('temp'), 'alchemy-comunidade-teste.json') } : {}) });
  if (data.error) return data;
  const rank = assistant().status().installed ? async (question, docs, n, min) => (await assistant().related(question, docs, n, min)).tags : null;
  return { items: await community.search(String(q || '').slice(0, 500), data.entries, rank), old: !!data.old };
});
ipcMain.handle('cs:related', (_e, q) => { const r = lastReport(); return r ? assistant().related(q, consultCore.tagged(r)) : { error: 'Faça o diagnóstico primeiro.' }; });
let recorder = null, recBusy = false;

// ---- overlay em jogo (comandado pela bandeja, pelo atalho ou pela aba Overlay) ----
const { createOverlay } = require('./overlay');
let overlay = null;
const CORNER_NAME = { 'top-left': 'Superior esquerdo', 'top-right': 'Superior direito', 'bottom-left': 'Inferior esquerdo', 'bottom-right': 'Inferior direito' };
function overlayMenu() {
  if (!overlay) return [];
  const { settings: o } = overlay.status();
  return [
    { label: `Overlay no jogo (${o.hotkey.replace('Control', 'Ctrl')})`, type: 'checkbox', checked: o.enabled, click: m => overlay.set({ enabled: m.checked }) },
    { label: 'Posição do overlay', submenu: Object.entries(CORNER_NAME).map(([k, l]) => ({ label: l, type: 'radio', checked: o.corner === k, click: () => overlay.set({ corner: k }) })) },
  ];
}
// memoria real usada pelo app (todos os processos do Electron), em MB
const appMemory = () => Math.round(app.getAppMetrics().reduce((a, p) => a + (p.memory.privateBytes || p.memory.workingSetSize), 0) / 1024);
ipcMain.handle('overlay:get', () => ({ ...overlay.status(), memory: appMemory() }));
ipcMain.handle('overlay:set', (_e, patch) => ({ ...overlay.set(patch || {}), memory: appMemory() }));
ipcMain.handle('overlay:to-tray', () => { if (!tray) return false; win?.hide(); releaseWindow(); return true; });

// ---- Modo Jogo automatico + bandeja ----
const { Tray, Menu, nativeImage } = require('electron');
const gmod = require('./gamemode');
const gmFile = () => path.join(app.getPath('userData'), 'gamemode.json');
const gmSession = () => path.join(app.getPath('userData'), 'gamemode-session.json');
let gm, tray;

const gmSave = () => { try { fs.writeFileSync(gmFile(), JSON.stringify({ ...gm.settings, history: gm.history }, null, 2)); } catch {} };
function gmPush(ev) { if (gm?.session) consultantInstance?.unload(); win?.webContents.send('gm:event', ev); refreshTray(); }

function initGameMode() {
  let saved = {}; try { saved = JSON.parse(fs.readFileSync(gmFile(), 'utf8')); } catch {}
  gm = new gmod.GameMode(saved, {
    purge: async () => { const r = await engine.runBlocks(hkmod.memPurgeBlocks(), () => {}); if (!r[0]?.ok) throw new Error(r[0]?.error || 'falhou'); },
    saveSession: s => { try { fs.writeFileSync(gmSession(), JSON.stringify(s)); } catch {} },
    loadSession: () => { try { return JSON.parse(fs.readFileSync(gmSession(), 'utf8')); } catch { return null; } },
    clearSession: () => { try { fs.unlinkSync(gmSession()); } catch {} },
  });
  gm.history = Array.isArray(saved.history) ? saved.history.slice(0, 20) : [];
  gm.on('start', e => { log('OK', `Modo Jogo: ${e.game} detectado — ${e.actions.filter(a => a.type !== 'erro').length} ajuste(s) aplicado(s)${e.actions.some(a => a.type === 'erro') ? ` (${e.actions.filter(a => a.type === 'erro').map(a => a.text).join('; ')})` : ''}`); gmPush({ type: 'start', ...e }); });
  gm.on('end', e => { log('OK', `Modo Jogo: ${e.game} encerrado (${e.reason}, ${e.durationSec}s) — tudo restaurado`); gmSave(); gmPush({ type: 'end', ...e }); });
  gm.on('error', e => log('ERROR', `Modo Jogo: ${e.message}`));
  gm.recover().then(r => { if (r) log('WARN', `Modo Jogo: sessão anterior de ${r.game} não foi encerrada corretamente; plano de energia restaurado`); gm.start(3000); });
}
const hkmod = require('./housekeeping');

function refreshTray() {
  if (!tray) return;
  const s = gm.status();
  tray.setToolTip(s.session ? `Alchemy Tweaks — Modo Jogo ativo: ${s.session.game}` : `Alchemy Tweaks${s.enabled ? ' — Modo Jogo aguardando um jogo' : ''}`);
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Abrir Alchemy Tweaks', click: showWin },
    { label: 'Modo Jogo automático', type: 'checkbox', checked: s.enabled, click: m => { gm.setSettings({ ...gm.settings, enabled: m.checked }); gmSave(); gmPush({ type: 'settings' }); } },
    { type: 'separator' },
    ...overlayMenu(),
    ...(recorder ? [{ label: `${recorder.busy ? 'Parar captura' : 'Capturar desempenho'} (${recorder.settings.hotkey.replace('Control', 'Ctrl')})`, click: () => recorder.toggle() }] : []),
    { type: 'separator' },
    { label: 'Sair', click: () => { app.isQuitting = true; app.quit(); } },
  ]));
}
function showWin() { inTray = false; if (!win) return createWindow(); if (win.isMinimized()) win.restore(); win.show(); win.focus(); }

app.whenReady().then(() => {
  initGameMode();
  try { tray = new Tray(nativeImage.createFromPath(path.join(__dirname, '..', 'assets', 'tray.png'))); tray.on('click', showWin); refreshTray(); } catch (e) { log('WARN', `Bandeja indisponível: ${e.message}`); }
  const ovFile = path.join(app.getPath('userData'), 'overlay.json');
  overlay = createOverlay({
    load: () => { try { return JSON.parse(fs.readFileSync(ovFile, 'utf8')); } catch { return {}; } },
    save: s => { try { fs.writeFileSync(ovFile, JSON.stringify(s, null, 2)); } catch {} },
    isAdmin, preferred: () => gm?.session?.game || null, log,
    onChange: () => { refreshTray(); win?.webContents.send('overlay:changed', overlay.status()); },
  });
  overlay.init();
  const capCfg = path.join(app.getPath('userData'), 'capture.json');
  recorder = createRecorder({
    dir: app.getPath('userData'),
    load: () => { try { return JSON.parse(fs.readFileSync(capCfg, 'utf8')); } catch { return {}; } },
    save: s => { try { fs.writeFileSync(capCfg, JSON.stringify(s, null, 2)); } catch {} },
    isAdmin, preferred: () => gm?.session?.game || null, refreshHz: displayRefresh, log,
    onState: st => { win?.webContents.send('rec:state', st); if (st.busy !== recBusy) { recBusy = st.busy; refreshTray(); } },
  });
  recorder.init(); refreshTray();
});
// ao sair no meio de uma sessao, restaura tudo (inclusive o plano de energia, que e assincrono) antes de fechar de verdade
app.on('before-quit', e => { app.isQuitting = true; consultantInstance?.shutdown(); assistantInstance?.shutdown(); recorder?.shutdown(); overlay?.shutdown(); lhmod.stopAll(); gm?.stop(); if (gm?.session) { e.preventDefault(); Promise.race([gm.end('app encerrado'), new Promise(r => setTimeout(r, 10000))]).finally(() => { if (gm.session) gm.session = null; app.quit(); }); } });

ipcMain.handle('gm:get', () => ({ settings: gm.settings, status: gm.status(), defaults: { games: gmod.DEFAULT_GAMES, reduce: gmod.DEFAULT_REDUCE } }));
ipcMain.handle('gm:set', (_e, s) => { gm.setSettings(s); gmSave(); refreshTray(); return gm.settings; });
ipcMain.handle('gm:pick-game', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Selecione o executável do jogo', properties: ['openFile'], filters: [{ name: 'Executável', extensions: ['exe'] }] });
  return r.canceled ? null : path.basename(r.filePaths[0]);
});

// ---- saude do Windows: verificacoes (leitura) e reparos (sempre com confirmacao na interface) ----
const winh = require('./winhealth');
ipcMain.handle('wh:verify', async (_e, { mode }) => {
  if (!isAdmin()) return { error: 'Execute o Alchemy Tweaks como administrador.' };
  try {
    log('INFO', `Saúde do Windows: verificação ${mode === 'full' ? 'completa' : 'rápida'} iniciada (somente leitura)`);
    const r = await winh.verify(mode === 'full' ? 'full' : 'quick', ev => win?.webContents.send('wh:event', ev));
    keep('win', r);
    log('OK', r.cancelled ? 'Verificação cancelada' : `Verificação concluída: ${r.results.map(x => `${x.id}=${x.status}`).join(', ')}`);
    return r;
  } catch (e) { return { error: e.message }; }
});
ipcMain.handle('wh:pick-iso', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Selecione a ISO do Windows (mesma versão do seu sistema)', properties: ['openFile'], filters: [{ name: 'Imagem do Windows', extensions: ['iso', 'wim', 'esd'] }] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('wh:repair', async (_e, { which, iso }) => {
  if (!isAdmin()) return { error: 'Execute o Alchemy Tweaks como administrador.' };
  if (!['image', 'files', 'iso'].includes(which)) return { error: 'Reparo desconhecido.' };
  try {
    log('WARN', `Saúde do Windows: reparo "${{ image: 'DISM RestoreHealth', files: 'SFC /scannow', iso: 'DISM RestoreHealth com ISO' }[which]}" iniciado`);
    const r = await winh.repair(which, ev => win?.webContents.send('wh:event', ev), { iso });
    log(r.ok ? 'OK' : 'WARN', `Reparo ${which}: ${r.text} (${r.seconds}s)`);
    return r;
  } catch (e) { return { error: e.message }; }
});
ipcMain.handle('wh:cancel', () => winh.stopCurrent());

// ---- Analisador de jogo (PresentMon) ----
const pmon = require('./presentmon');
let refreshCache = null;
async function displayRefresh() { if (refreshCache == null) { try { refreshCache = (await diag.displayInfo())?.cur || 0; } catch { refreshCache = 0; } } return refreshCache || null; }
ipcMain.handle('pm:status', () => ({ installed: pmon.installed(), info: pmon.installed() ? pmon.info() : null }));
ipcMain.handle('pm:procs', async () => {
  const known = new Set([...gmod.DEFAULT_GAMES, ...(gm?.settings.games || [])].map(g => g.toLowerCase()));
  const list = (await pmon.listWindowed()).filter(p => !/^(explorer|claude|electron|alchemy.*|searchhost|startmenuexperiencehost|textinputhost|applicationframehost|shellexperiencehost)\.exe$/i.test(p.name));
  return list.map(p => ({ ...p, game: known.has(p.name.toLowerCase()) })).sort((a, b) => b.game - a.game || a.name.localeCompare(b.name));
});
ipcMain.handle('pm:history', () => recorder.history());

// ---- gravador de desempenho (atalho global + historico de capturas) ----
ipcMain.handle('rec:get', () => recorder.status());
ipcMain.handle('rec:set', (_e, patch) => recorder.set(patch || {}));
ipcMain.handle('rec:start', (_e, a) => { recorder.start(a || {}); return recorder.status(); });
ipcMain.handle('rec:stop', () => { recorder.stop(); return true; });
ipcMain.handle('rec:cancel', () => { recorder.cancel(); return true; });
ipcMain.handle('cap:list', () => recorder.history());
ipcMain.handle('cap:get', (_e, id) => recorder.get(id));
ipcMain.handle('cap:delete', (_e, ids) => recorder.remove([].concat(ids)));
ipcMain.handle('cap:rename', (_e, { id, name, note }) => recorder.rename(id, name, note));
ipcMain.handle('cap:export', async (_e, { id, type, data }) => {
  const rec = recorder.get(id); if (!rec) return { error: 'Captura não encontrada.' };
  const types = { csv: ['CSV (todos os quadros)', 'csv'], html: ['Relatório HTML', 'html'], png: ['Imagem do gráfico', 'png'] }, t = types[type]; if (!t) return { error: 'Formato inválido.' };
  if (type === 'csv' && !recorder.csvPath(id)) return { error: 'Esta captura não tem o CSV bruto (médias e capturas antigas não guardam).' };
  if (type === 'png' && !/^data:image\/png;base64,/.test(String(data))) return { error: 'Imagem inválida.' };
  const safe = rec.name ? rec.name.replace(/[^\p{L}\p{N} ._-]+/gu, '-').trim().slice(0, 60) : `captura-${id}`;
  const r = await dialog.showSaveDialog(win, { title: 'Exportar captura', defaultPath: `${safe}.${t[1]}`, filters: [{ name: t[0], extensions: [t[1]] }] });
  if (r.canceled) return { canceled: true };
  if (type === 'csv') fs.copyFileSync(recorder.csvPath(id), r.filePath);
  else if (type === 'html') fs.writeFileSync(r.filePath, capcore.report(rec), 'utf8');
  else fs.writeFileSync(r.filePath, Buffer.from(String(data).split(',')[1], 'base64'));
  return { path: r.filePath };
});

// ---- Perfil pessoal / Configurar este PC ----
const setupm = require('./setup');
ipcMain.handle('setup:snapshot', async () => {
  const [a, machine] = await Promise.all([apps.exportIds(), diag.machine().catch(() => null)]);
  return { apps: a.ids || [], appsError: a.error, tweaks: Object.keys(readApplied()), gamemode: gm.settings, machine };
});
ipcMain.handle('setup:save', async (_e, sel) => {
  const profile = setupm.build({ ...sel, appVersion: app.getVersion() });
  const r = await dialog.showSaveDialog(win, { title: 'Salvar perfil pessoal', defaultPath: `meu-pc-${new Date().toISOString().slice(0, 10)}.alchemy`, filters: [{ name: 'Perfil Alchemy', extensions: ['alchemy'] }] });
  if (r.canceled || !r.filePath) return { canceled: true };
  fs.writeFileSync(r.filePath, JSON.stringify(profile, null, 2));
  log('OK', `Perfil pessoal salvo: ${profile.tweaks.length} tweaks, ${profile.apps.length} apps`);
  return { path: r.filePath, tweaks: profile.tweaks.length, apps: profile.apps.length };
});
ipcMain.handle('setup:open', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Abrir perfil pessoal', properties: ['openFile'], filters: [{ name: 'Perfil Alchemy', extensions: ['alchemy', 'json'] }] });
  if (r.canceled || !r.filePaths[0]) return { canceled: true };
  let text; try { if (fs.statSync(r.filePaths[0]).size > 2e6) return { error: 'Arquivo grande demais para ser um perfil.' }; text = fs.readFileSync(r.filePaths[0], 'utf8'); } catch (e) { return { error: e.message }; }
  const v = setupm.validate(text.replace(/^﻿/, ''));
  if (!v.ok) return v;
  return { ok: true, profile: v.profile, plan: setupm.plan(v.profile, { applied: readApplied(), machine: await diag.machine().catch(() => null) }) };
});
ipcMain.handle('setup:apps', async (_e, { ids }) => {
  if (!isAdmin()) return { error: 'Execute o Alchemy Tweaks como administrador.' };
  try {
    log('INFO', `Instalando ${ids.length} app(s) via winget…`);
    return await apps.install(ids, ev => {
      win?.webContents.send('setup:event', ev);
      if (ev.type === 'done') log(ev.ok ? 'OK' : 'ERROR', `winget ${ev.ok ? (ev.already ? 'já tinha' : 'instalou') : 'falhou em'} ${ev.id}${ev.ok ? '' : ` (código ${ev.code})`}`);
    });
  } catch (e) { return { error: e.message }; }
});
ipcMain.handle('setup:gamemode', (_e, g) => {
  const cur = gm.settings;
  gm.setSettings({ ...cur, games: [...new Set([...cur.games, ...(g.games || [])])], reduce: g.reduce?.length ? g.reduce : cur.reduce, priority: g.priority, reduceBackground: g.reduceBackground, powerPlan: g.powerPlan, purge: g.purge });
  gmSave(); refreshTray(); log('OK', 'Modo Jogo restaurado a partir do perfil'); return gm.settings;
});

// ---- drivers (so links oficiais) e retomada do plano apos reiniciar ----
const drivers = require('./drivers');
ipcMain.handle('setup:drivers', async () => drivers.links(await diag.machine().catch(() => ({})), await drivers.board()));
ipcMain.handle('setup:open-link', (_e, url) => (drivers.allowed(url) ? shell.openExternal(url).then(() => true) : false));
const pendFile = () => path.join(app.getPath('userData'), 'setup-pending.json'), TASK = 'AlchemyTweaksResume';
const schtasks = args => new Promise(r => require('child_process').execFile('schtasks', args, { windowsHide: true }, e => r(!e)));
const readPending = () => { try { return JSON.parse(fs.readFileSync(pendFile(), 'utf8')); } catch { return null; } };
ipcMain.handle('setup:pending-get', () => readPending());
// tarefa de logon (com privilegios maximos) so existe enquanto um plano esta em andamento; sai quando ele termina
ipcMain.handle('setup:pending-save', async (_e, p) => {
  const first = !readPending();
  fs.writeFileSync(pendFile(), JSON.stringify(p));
  if (first && isAdmin()) {
    const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
    const cmd = `"${exe}"${app.isPackaged ? '' : ` "${app.getAppPath()}"`}`;
    log((await schtasks(['/create', '/tn', TASK, '/sc', 'ONLOGON', '/rl', 'HIGHEST', '/f', '/tr', cmd])) ? 'INFO' : 'WARN', 'Retomada do plano após reinício: tarefa de logon criada');
  }
  return true;
});
ipcMain.handle('setup:pending-task-off', async () => { await schtasks(['/delete', '/tn', TASK, '/f']); return true; });
ipcMain.handle('setup:pending-clear', async () => { try { fs.unlinkSync(pendFile()); } catch {} await schtasks(['/delete', '/tn', TASK, '/f']); return true; });

// ---- checklist de backup (somente leitura) ----
const backupm = require('./backup'); let backupPaths = new Set();
ipcMain.handle('setup:backup', async () => { const r = await backupm.scan(); backupPaths = new Set(r.items.map(i => i.path)); log('INFO', `Checklist de backup: ${r.items.length} locais medidos`); return r; });
ipcMain.handle('setup:open-path', (_e, p) => { if (!backupPaths.has(p)) return false; shell.showItemInFolder(p); return true; });

// ---- Laboratorio A/B (medir antes/depois de aplicar tweaks) ----
const labm = require('./lab');
const labFile = () => path.join(app.getPath('userData'), 'ab-lab.json');
ipcMain.handle('lab:state', () => labm.read(labFile()));
ipcMain.handle('lab:save-current', (_e, cur) => { const d = labm.read(labFile()); d.current = cur; labm.write(labFile(), d); return true; });
ipcMain.handle('lab:finish', (_e, entry) => { const d = labm.read(labFile()); d.history.push(entry); d.current = null; labm.write(labFile(), d); log('OK', `Laboratório A/B: ${entry.names.join(', ')} — ${entry.overall}`); return d; });
ipcMain.handle('lab:measure', async (_e, { mode, process: proc, seconds }) => {
  try {
    if (mode === 'game') {
      if (!isAdmin()) return { error: 'Execute como administrador (o PresentMon exige).' };
      const r = await pmon.capture({ process: proc, seconds: Math.min(120, Math.max(15, seconds | 0 || 30)), refreshHz: await displayRefresh() }, ev => win?.webContents.send('lab:event', ev));
      if (r.cancelled) return { cancelled: true };
      return r.ok ? { sample: { fpsAvg: r.fpsAvg, fps1Low: r.fps1Low, ftP99: r.ftP99 } } : { error: r.error };
    }
    if (FAKE_RUN) { await new Promise(r => setTimeout(r, 300)); const k = (fakeRound += 1), up = k > 3; return { sample: { cpu: (up ? 2100 : 2000) + k % 3, mem: 21 + (up ? 0.1 : 0) + k % 2 * 0.05, write: 1500 + k % 4, latAvg: 15.6 + k % 2 * 0.1, latP99: 16.2 } }; }
    const r = await bench.run(ev => win?.webContents.send('lab:event', { type: 'bench', ...ev }));
    return { sample: { cpu: r.cpu, mem: r.mem, write: r.write, read: r.read, latAvg: r.latency.avg, latP99: r.latency.p99 } };
  } catch (e) { return { error: e.message }; }
});
let fakeRound = 0;   // testes de tela: da 4ª rodada em diante (o "depois") o resultado melhora
ipcMain.handle('lab:cancel', () => pmon.stop());
ipcMain.handle('lab:metrics', () => labm.METRICS);
ipcMain.handle('lab:analyze', (_e, { mode, before, after }) => labm.analyze(mode, before, after));

// ---- espaço em disco (analisa, limpa o que é seguro e manda para a Lixeira o que o dono marcar) ----
const space = require('./space');
let spaceJob = null, spaceLast = null, mySid;
const drivesNow = () => 'CDEFGHIJKLMNOPQRSTUVWXYZAB'.split('').flatMap(letter => { try { const s = fs.statfsSync(`${letter}:\\`); return s.blocks ? [{ letter, total: s.bsize * s.blocks, free: s.bsize * s.bavail }] : []; } catch { return []; } });
const sid = () => { if (mySid === undefined) { try { mySid = String(execFileSync(path.join(process.env.SystemRoot || 'C:/Windows', 'System32', 'whoami.exe'), ['/user', '/fo', 'csv', '/nh'], { windowsHide: true })).match(/S-1-[\d-]+/)?.[0] || null; } catch { mySid = null; } } return mySid; };
const emptyRecycle = root => new Promise((resolve, reject) => require('child_process').execFile('powershell.exe', ['-NoProfile', '-Command', `Clear-RecycleBin -DriveLetter ${root[0]} -Force -ErrorAction Stop`], { windowsHide: true }, e => (e ? reject(new Error('O Windows não esvaziou a Lixeira.')) : resolve())));
ipcMain.handle('space:drives', () => drivesNow());
ipcMain.handle('space:scan', async (_e, letter) => {
  if (spaceJob) return { error: 'Já há uma análise em andamento.' };
  if (!drivesNow().some(d => d.letter === letter)) return { error: 'Unidade não encontrada.' };
  const root = `${letter}:\\`;
  try {
    log('INFO', `Espaço: analisando ${letter}:`);
    spaceJob = space.scan(root, p => win?.webContents.send('space:progress', p));
    const r = await spaceJob.promise;
    const safe = await space.measureSafe(root, { sid: sid() }), advice = space.advice(root, await space.memoryFiles(root));
    spaceLast = { letter, root: r.root, big: r.big, safe, advice, tree: r.folders, folders: new Set(r.folders.flatMap(f => [f.rel, ...f.children.map(c => c.rel)])) };
    return { ...r, letter, safe, advice };
  } catch (e) { return { error: e.message }; }
  finally { spaceJob = null; }
});
ipcMain.handle('space:cancel', () => spaceJob?.cancel());
// arquivos duplicados (lê o conteúdo para comparar; tudo no PC)
const dupes = require('./space-dupes');
ipcMain.handle('space:dupes', async () => {
  if (!spaceLast) return { error: 'Analise a unidade primeiro.' };
  if (spaceJob) return { error: 'Já há uma análise em andamento.' };
  try {
    log('INFO', `Espaço: procurando duplicados em ${spaceLast.letter}:`);
    spaceJob = dupes.scan(spaceLast.root, p => win?.webContents.send('space:progress', p));
    const r = await spaceJob.promise; spaceLast.dupes = r.groups;
    return r;
  } catch (e) { return { error: e.message }; }
  finally { spaceJob = null; }
});
// nunca manda para a Lixeira todas as cópias; confere de novo, uma a uma, antes de cada envio
ipcMain.handle('space:dupes-trash', async (_e, ids) => {
  if (!spaceLast?.dupes) return { error: 'Procure os duplicados de novo.' };
  const { ok, blocked } = dupes.choose(spaceLast.dupes, [].concat(ids || [])), done = [], failed = [];
  for (const f of ok) {
    const full = path.join(spaceLast.root, f.rel);
    try {
      if (!dupes.stillSafe(spaceLast.root, f)) throw new Error('mudou desde a busca, ou a cópia que ficaria sumiu');
      if (!FAKE_RUN) await shell.trashItem(full);
      done.push(f.id); log('OK', `Espaço: duplicado enviado para a Lixeira: ${full}`);
    } catch (e) { failed.push(`${f.rel} (${e.message})`); log('WARN', `Espaço: ${full} ficou: ${e.message}`); }
  }
  const gone = new Set(done);
  spaceLast.dupes = spaceLast.dupes.map(g => ({ ...g, files: g.files.filter(f => !gone.has(f.id)) })).filter(g => g.files.length > 1).map(g => ({ ...g, wasted: g.size * (g.files.length - 1) }));
  return { done, failed, blocked, groups: spaceLast.dupes };
});
ipcMain.handle('space:clean', async (_e, { letter, ids } = {}) => {
  if (!spaceLast || spaceLast.letter !== letter) return { error: 'Analise a unidade de novo.' };
  if (FAKE_RUN) return { freed: 0, failed: 0, safe: [] };
  const before = drivesNow().find(d => d.letter === letter)?.free || 0; let failed = 0;
  try {
    for (const id of [].concat(ids || [])) { const r = await space.cleanSafe(String(id), spaceLast.root, { emptyRecycle }); failed += r.failed || 0; log('OK', `Espaço: limpeza "${id}" em ${letter}:`); }
  } catch (e) { return { error: e.message }; }
  spaceLast.safe = await space.measureSafe(spaceLast.root, { sid: sid() });
  return { freed: (drivesNow().find(d => d.letter === letter)?.free || 0) - before, failed, safe: spaceLast.safe };
});
// só vai para a Lixeira arquivo que a própria análise listou, conferido de novo na hora (tipo, pasta, tamanho e data)
ipcMain.handle('space:trash', async (_e, ids) => {
  if (!spaceLast) return { error: 'Analise a unidade de novo.' };
  const done = [], failed = [];
  for (const f of spaceLast.big.filter(f => [].concat(ids || []).includes(f.id))) {
    const full = path.join(spaceLast.root, f.rel);
    try {
      const s = fs.lstatSync(full);
      if (!f.trash || !space.canTrash(f.rel) || !s.isFile() || s.size !== f.size || Math.abs(s.mtimeMs - f.mtime) > 1000) throw new Error('mudou desde a análise');
      if (!FAKE_RUN) await shell.trashItem(full);
      done.push(f.id); log('OK', `Espaço: enviado para a Lixeira: ${full}`);
    } catch (e) { failed.push(`${f.rel} (${e.message})`); log('WARN', `Espaço: ${full} ficou: ${e.message}`); }
  }
  spaceLast.big = spaceLast.big.filter(f => !done.includes(f.id)); spaceLast.safe = await space.measureSafe(spaceLast.root, { sid: sid() });
  return { done, failed, safe: spaceLast.safe };
});
// a IA explica a análise: os fatos e a ordem saem do código (space-ai.js)
ipcMain.handle('space:ai', async (_e, { what, rel } = {}) => {
  try {
    if (!spaceLast) return { error: 'Analise a unidade de novo.' };
    const model = await cuModel(); if (!model) return { error: 'Nenhum modelo de IA instalado (instale na tela IA).' };
    const ai = require('./space-ai'), drive = drivesNow().find(d => d.letter === spaceLast.letter);
    const facts = what === 'folder' ? ai.folderFacts(String(rel), { folders: spaceLast.tree, big: spaceLast.big }) : ai.reportFacts({ letter: spaceLast.letter, drive, safe: spaceLast.safe, big: spaceLast.big, folders: spaceLast.tree, advice: spaceLast.advice });
    if (!facts) return { error: 'Não há dados desta pasta. Analise de novo.' };
    const id = what === 'folder' ? `folder:${rel}` : 'report';
    const r = await consultant().complete(model.key, ai.messages(what === 'folder' ? 'folder' : 'report', facts), t => win?.webContents.send('space:token', { id, t }), 700);
    return { ...r, model: model.name };
  } catch (e) { return { error: e.message }; }
});
ipcMain.handle('space:reveal', (_e, { file, folder, dupe } = {}) => {
  if (!spaceLast) return false;
  const d = dupe === undefined ? null : spaceLast.dupes?.flatMap(g => g.files).find(x => x.id === dupe);
  if (d) { shell.showItemInFolder(path.join(spaceLast.root, d.rel)); return true; }
  const f = spaceLast.big.find(x => x.id === file);
  if (f) { shell.showItemInFolder(path.join(spaceLast.root, f.rel)); return true; }
  if (folder && spaceLast.folders.has(folder)) { shell.openPath(path.join(spaceLast.root, folder)); return true; }
  return false;
});

// ---- check-up completo (varre, mostra o plano, corrige o que foi marcado e desfaz) ----
const junk = require('./junk');
let checkupInstance = null;
const cuEmit = ev => win?.webContents.send('cu:event', ev);
const checkup = () => (checkupInstance ||= require('./checkup').createCheckup({
  file: path.join(app.getPath('userData'), 'checkup.json'), engine, hk, apps, winhealth: require('./winhealth'), junk, net: netdiag, log, isAdmin,
  diag: async () => (await runDiag(ev => cuEmit({ type: 'diag', area: ev.area }))).result,
  bench: label => runBench(label), applied: readApplied, saveApplied: writeApplied, backup: backupState,
  advice: async () => (await library()).flatMap(g => g.advice.filter(x => x.sev === 'warn').map(x => x.text)),
}));
// o check-up divide a mesma trava das outras escritas do app
async function exclusive(fn) {
  if (busy) return { error: 'Ja existe uma execucao em andamento.' };
  busy = true;
  try { return await fn(); } catch (e) { log('ERROR', `Check-up: ${e.message}`); return { error: e.message }; } finally { busy = false; }
}
// modelo para os textos do check-up: o instalado, de preferência o que não é experimental
const cuModel = async () => (await consultant().status()).models.filter(m => m.installed).sort((a, b) => a.experimental - b.experimental)[0] || null;
ipcMain.handle('cu:state', async () => ({ ...checkup().state(), admin: isAdmin(), model: await cuModel() }));
ipcMain.handle('cu:ai', async (_e, { what, key }) => {
  try {
    const model = await cuModel(); if (!model) return { error: 'Nenhum modelo de IA instalado.' };
    const facts = checkup().facts(what, key); if (!facts) return { error: 'Não há dados para explicar. Faça a análise de novo.' };
    const r = await consultant().complete(model.key, require('./checkup-ai').messages(what, facts), t => cuEmit({ type: 'token', what, key, t }), 700);
    return { ...r, model: model.name };
  } catch (e) { return { error: e.message }; }
});
ipcMain.handle('cu:ai-stop', () => consultantInstance?.stop());
ipcMain.handle('cu:scan', (_e, mode) => { consultantInstance?.unload(); return exclusive(() => checkup().scan(mode, cuEmit)); });
ipcMain.handle('cu:run', (_e, { keys, restorePoint }) => (consultantInstance?.unload(), exclusive(async () => ({ ...(await checkup().run(keys, { restorePoint }, cuEmit)), applied: readApplied() }))));
ipcMain.handle('cu:undo', () => exclusive(async () => ({ ...(await checkup().undo(cuEmit)), applied: readApplied() })));
ipcMain.handle('cu:cancel', () => checkup().cancel());

// ---- atualizar o proprio app: confere e avisa; baixar e instalar so no clique (src/updater.js) ----
const updater = require('./updater');
const upFile = () => path.join(app.getPath('userData'), 'update.json');
const upRead = () => { try { return JSON.parse(fs.readFileSync(upFile(), 'utf8')); } catch { return {}; } };
const upSave = patch => { try { fs.writeFileSync(upFile(), JSON.stringify({ ...upRead(), ...patch })); } catch (e) { log('WARN', `Atualizacao: ${e.message}`); } };
const allNotes = () => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'novidades.json'), 'utf8')); } catch { return []; } };
const isPortable = () => !!process.env.PORTABLE_EXECUTABLE_FILE;
let updating = false, pendingNotes;
const upCheck = async () => { try { return await updater.check({ current: app.getVersion() }); } catch (e) { return { error: e.message, current: app.getVersion() }; } };
ipcMain.handle('up:state', () => ({ version: app.getVersion(), source: !app.isPackaged, portable: isPortable(), auto: upRead().auto !== false, notes: updater.notesBetween(allNotes(), '0', app.getVersion()) }));
ipcMain.handle('up:check', () => upCheck());
ipcMain.handle('up:auto', (_e, on) => { upSave({ auto: !!on }); return !!on; });
ipcMain.handle('up:ignore', (_e, version) => upSave({ ignored: String(version || '') }));
ipcMain.handle('up:notes', async (_e, version) => { try { return { notes: updater.notesBetween(await updater.remoteNotes(version), app.getVersion(), version) }; } catch (e) { return { error: e.message }; } });
ipcMain.handle('up:page', async () => { const i = await upCheck(); await shell.openExternal(i.page || updater.BASE); });
ipcMain.handle('up:install', async () => {
  if (!app.isPackaged) return { error: 'O app está rodando do código-fonte: atualize com "git pull" na pasta do projeto.' };
  if (isPortable()) return { error: 'A versão portátil não se atualiza sozinha: baixe o novo arquivo na página da versão.' };
  const working = () => busy || checkupInstance?.busy || recorder?.busy;
  if (updating || working()) return { error: 'Há uma operação em andamento. Espere terminar para atualizar.' };
  updating = true;
  try {
    const info = await updater.check({ current: app.getVersion() });
    if (!info.available) return { error: 'Você já está na versão mais nova.' };
    const exe = await updater.download(info, { emit: p => win?.webContents.send('up:progress', p) });
    if (working()) return { error: 'Uma operação começou durante o download. Tente de novo quando terminar.' };
    log('OK', `Atualizacao ${info.version} conferida: abrindo o instalador`);
    // o instalador troca os arquivos com o app fechado
    spawn(exe, [], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => { app.isQuitting = true; app.quit(); }, 800);
    return { ok: true };
  } catch (e) { log('WARN', `Atualizacao: ${e.message}`); return { error: e.message }; } finally { updating = false; }
});
// na primeira abertura de uma versao nova a tela mostra o que mudou (instalacao nova nao)
function newVersionNotes() {
  const seen = upRead().seen, now = app.getVersion();
  if (seen === now) return null;
  const used = fs.existsSync(diagFile()) || fs.existsSync(path.join(app.getPath('userData'), 'applied.json'));
  upSave({ seen: now });
  return seen || used ? { version: now, notes: updater.notesBetween(allNotes(), seen || null, now) } : null;
}
ipcMain.handle('up:pending', () => { const p = pendingNotes === undefined ? newVersionNotes() : null; pendingNotes = null; return p; });
app.whenReady().then(() => {
  if (!app.isPackaged) return;
  setTimeout(async () => {
    if (upRead().auto === false) return;
    const info = await upCheck();   // sem internet: tenta de novo na proxima abertura
    if (info.available && info.version !== upRead().ignored) win?.webContents.send('up:available', info);
  }, 15000);
});

// ---- Meus jogos (perfis por jogo) ----
const gamesm = require('./games');
const myGamesFile = () => path.join(app.getPath('userData'), 'my-games.json');
const gprefFile = () => path.join(app.getPath('userData'), 'game-gpu-prev.json');
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return d; } };
let gameExes = new Set();
const hiddenFile = () => path.join(app.getPath('userData'), 'hidden-games.json');
const exesFile = () => path.join(app.getPath('userData'), 'game-exes.json');
// jogos detectados, com o executável que o dono confirmou, o disco, as capturas e os conselhos calculados
async function library() {
  const chosen = readJson(exesFile(), {}), captures = readJson(path.join(app.getPath('userData'), 'captures.json'), []);
  const all = gamesm.detectAll(process.env, readJson(myGamesFile(), [])).games;
  return Promise.all(all.map(async g => {
    const mine = chosen[g.id] && fs.existsSync(chosen[g.id]) ? { exePath: chosen[g.id], exeName: path.basename(chosen[g.id]), exeGuess: false } : {};
    const x = { ...g, ...mine }, exe = String(x.exeName || '').toLowerCase();
    const own = captures.filter(c => exe && String(c.process || '').toLowerCase() === exe), disk = await gamesm.diskOf(x.dir || x.exePath);
    return { ...x, disk, captures: own.length, lastCapture: own.at(-1) ? { at: own.at(-1).at, fpsAvg: own.at(-1).fpsAvg, fps1Low: own.at(-1).fps1Low } : null, advice: gamesm.advise({ disk, captures: own }) };
  }));
}
const coverCache = new Map();
async function coverOf(g) {   // capa da Steam; sem ela, o ícone do executável
  const key = `${g.id}|${g.exePath}`; if (coverCache.has(key)) return coverCache.get(key);
  let art = null;
  try {
    const file = gamesm.steamCover(gamesm.steamRootsFor(), g.appid);
    if (file) art = { src: `data:image/jpeg;base64,${fs.readFileSync(file).toString('base64')}` };
    else if (g.exePath) art = { src: (await app.getFileIcon(g.exePath, { size: 'large' })).toDataURL(), icon: true };
  } catch (e) { log('WARN', `Capa de ${g.name} não lida (${e.message})`); }
  coverCache.set(key, art); return art;
}
const guessed = new Map();   // id -> executável mostrado na tela, para o dono confirmar
ipcMain.handle('games:scan', async () => {
  const hidden = new Set(readJson(hiddenFile(), [])), inGm = new Set((gm?.settings.games || []).map(x => x.toLowerCase()));
  const all = await library();
  gameExes = new Set(all.map(g => g.exePath).filter(Boolean)); guessed.clear(); all.forEach(g => guessed.set(g.id, g.exePath));
  const games = await Promise.all(all.map(async g => {
    const p = gamesm.profileFor(g);
    return { ...g, hidden: hidden.has(g.id), art: await coverOf(g), kindLabel: p.kind.label, tips: p.tips, tweaks: p.kind.tweaks.map(id => { const t = engine.byId.get(id); return { id, nome: t.nome, evidence: t.evidence, risk: t.risk }; }),
      inGameMode: inGm.has(String(g.exeName || '').toLowerCase()), gpuHigh: g.exePath ? /GpuPreference=2/.test(await gamesm.gpuGet(g.exePath) || '') : false };
  }));
  return { games };
});
ipcMain.handle('games:hide', (_e, { id, on }) => {
  const list = new Set(readJson(hiddenFile(), [])); on ? list.add(String(id)) : list.delete(String(id));
  fs.writeFileSync(hiddenFile(), JSON.stringify([...list])); return true;
});
// confirma o executável adivinhado ou deixa o dono escolher outro
ipcMain.handle('games:exe', async (_e, { id, pick }) => {
  let p = guessed.get(id);
  if (!guessed.has(id)) return { error: 'Jogo não reconhecido.' };
  if (pick) {
    const r = await dialog.showOpenDialog(win, { title: 'Selecione o executável do jogo', defaultPath: p ? path.dirname(p) : undefined, properties: ['openFile'], filters: [{ name: 'Executável', extensions: ['exe'] }] });
    if (r.canceled || !r.filePaths[0]) return { canceled: true };
    p = r.filePaths[0];
  }
  if (!gamesm.okExe(p)) return { error: 'Caminho inválido para um jogo.' };
  fs.writeFileSync(exesFile(), JSON.stringify({ ...readJson(exesFile(), {}), [id]: p })); gameExes.add(p); return { ok: true };
});
ipcMain.handle('games:gpu', async (_e, { exe, on }) => {
  if (!gameExes.has(exe) || !fs.existsSync(exe)) return { error: 'Executável não reconhecido.' };
  try {
    const store = readJson(gprefFile(), {});
    if (on) { if (!(exe in store)) store[exe] = await gamesm.gpuGet(exe); await gamesm.gpuSet(exe, true); fs.writeFileSync(gprefFile(), JSON.stringify(store)); }
    else { await gamesm.gpuSet(exe, false, store[exe] || null); delete store[exe]; fs.writeFileSync(gprefFile(), JSON.stringify(store)); }
    log('OK', `Preferência de GPU ${on ? 'alto desempenho' : 'restaurada'}: ${path.basename(exe)}`);
    return { ok: true };
  } catch (e) { return { error: e.message }; }
});
ipcMain.handle('games:add', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Selecione o executável do jogo', properties: ['openFile'], filters: [{ name: 'Executável', extensions: ['exe'] }] });
  if (r.canceled || !r.filePaths[0]) return { canceled: true };
  const p = r.filePaths[0]; if (!gamesm.okExe(p)) return { error: 'Caminho inválido para um jogo.' };
  const list = readJson(myGamesFile(), []), id = 'custom:' + p.toLowerCase();
  if (!list.some(g => g.id === id)) list.push({ id, name: path.basename(p, '.exe'), exeName: path.basename(p), exePath: p, dir: path.dirname(p) });
  fs.writeFileSync(myGamesFile(), JSON.stringify(list)); return { ok: true };
});
ipcMain.handle('games:remove', (_e, id) => { fs.writeFileSync(myGamesFile(), JSON.stringify(readJson(myGamesFile(), []).filter(g => g.id !== id))); return true; });
