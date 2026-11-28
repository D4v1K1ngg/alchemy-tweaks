// Overlay durante o jogo: janela transparente, sempre por cima e que deixa o clique passar. NAO injeta nada no jogo.
// Fontes leves: um processo do PresentMon (FPS), um nvidia-smi em modo continuo (GPU) e os contadores do Node (CPU/RAM).
// Nada roda quando o overlay esta desligado. Limite: sobre tela cheia EXCLUSIVA o Windows nao desenha janelas (use "sem bordas").
const { BrowserWindow, screen, globalShortcut, ipcMain } = require('electron');
const { spawn } = require('child_process');
const os = require('os');
const path = require('path');
const core = require('./overlay-core');
const pmon = require('./presentmon');

const SESSION = process.env.ALCHEMY_OV_SESSION || 'AlchemyTweaksOverlay';

// uso medio e do nucleo mais ocupado desde a leitura anterior
function cpuSampler() {
  let prev = os.cpus();
  return () => {
    const cur = os.cpus(); let idle = 0, total = 0, max = 0;
    cur.forEach((c, i) => { const a = prev[i].times, b = c.times, t = b.user - a.user + b.nice - a.nice + b.sys - a.sys + b.idle - a.idle + b.irq - a.irq, id = b.idle - a.idle; idle += id; total += t; if (t) max = Math.max(max, (1 - id / t) * 100); });
    prev = cur;
    return { cpu: total ? Math.round((1 - idle / total) * 100) : 0, cpumax: Math.round(max) };
  };
}

function createOverlay({ load, save, isAdmin, preferred, log, onChange }) {
  let settings = core.sanitize(load()), win = null, timer = null, pm = null, smi = null, meter = null, gpu = null, fpsNote = '', hotkeyOk = false, bound = null, box = { width: 200, height: 160 };
  const cpu = cpuSampler();

  // pede ao PresentMon que feche a sessao de rastreamento (tambem encerra uma copia que tenha ficado orfa apos queda do app)
  function closeSession() {
    if (!pmon.installed() || !isAdmin()) return;
    try { spawn(pmon.EXE, ['--terminate_existing_session', '--session_name', SESSION], { windowsHide: true, stdio: 'ignore' }).on('error', () => {}); } catch {}
  }
  function stopFps() { if (!pm) return; const p = pm; pm = null; meter = null; try { p.kill(); } catch {} closeSession(); }
  function stopGpu() { if (!smi) return; const p = smi; smi = null; gpu = null; try { p.kill(); } catch {} }

  function startFps() {
    if (pm) return;
    fpsNote = !pmon.installed() ? 'FPS: instale o PresentMon' : !isAdmin() ? 'FPS: abra como administrador' : 'FPS: aguardando um jogo';
    if (!pmon.installed() || !isAdmin()) return;
    meter = core.createMeter();
    const m = meter, feed = core.createParser(r => m.add(r)), decode = core.createDecoder();
    // --stop_existing_session ja encerra uma sessao antiga com o mesmo nome antes de comecar
    const me = pm = spawn(pmon.EXE, ['--output_stdout', '--no_console_stats', '--stop_existing_session', '--session_name', SESSION], { windowsHide: true });
    me.stdout.on('data', d => feed(decode(d))); me.stderr.on('data', () => {});
    me.on('error', () => (fpsNote = 'FPS: PresentMon não iniciou'));
    me.on('close', code => {
      if (pm !== me) return;
      pm = null; meter = null; fpsNote = 'FPS: captura reiniciando…'; log('WARN', `Overlay: PresentMon encerrou (código ${code}); tentando de novo`);
      setTimeout(() => { if (win && !pm && core.needs(settings).fps) startFps(); }, 3000);   // outra ferramenta pode ter fechado a sessao
    });
  }
  function startGpu() {
    if (smi) return;
    const me = smi = spawn('nvidia-smi', [`--query-gpu=${core.SMI_QUERY.join(',')}`, '--format=csv,noheader,nounits', '-l', '1'], { windowsHide: true });
    let buf = ''; me.stdout.on('data', d => { buf += d; const l = buf.split('\n'); buf = l.pop(); l.forEach(x => { const g = core.parseSmi(x); if (g) gpu = g; }); });
    me.on('error', () => { if (smi === me) smi = null; });
  }
  // liga/desliga so o que mudou: trocar cor ou itens nao interrompe a medicao
  function syncSources() {
    const n = core.needs(settings);
    if (n.fps) startFps(); else { stopFps(); fpsNote = ''; }
    if (n.gpu) startGpu(); else stopGpu();
  }

  function tick() {
    if (!win || win.isDestroyed()) return;
    const c = cpu(), total = os.totalmem();
    win.webContents.send('overlay:data', { fps: meter?.snapshot(preferred()) || null, fpsNote, ...c, ramUsed: total - os.freemem(), ramTotal: total, gpu, now: Date.now() });
    win.setAlwaysOnTop(true, 'screen-saver');   // alguns jogos se colocam por cima ao ganhar o foco
  }
  const restartTimer = () => { clearInterval(timer); timer = setInterval(tick, settings.interval); };

  const bounds = () => core.place(settings.corner, screen.getPrimaryDisplay().bounds, box.width, box.height);
  function fit() { if (win && !win.isDestroyed()) win.setBounds(bounds()); }
  // a propria janelinha informa o tamanho do conteudo (depende de itens, fonte, escala e layout)
  ipcMain.on('overlay:size', (e, w, h) => {
    if (!win || e.sender !== win.webContents) return;
    const area = screen.getPrimaryDisplay().bounds, ok = v => Number.isFinite(v) && v > 0;
    if (ok(w) && ok(h)) { box = { width: Math.min(area.width, Math.ceil(w)), height: Math.min(area.height, Math.ceil(h)) }; fit(); }
  });

  function style() { if (win) win.webContents.send('overlay:style', { ...settings, items: core.ITEMS, fontName: core.FONTS[settings.font] }); }

  function show() {
    if (win) return;
    win = new BrowserWindow({
      ...bounds(), frame: false, transparent: true, resizable: false, movable: false, focusable: false, skipTaskbar: true, hasShadow: false, show: false, title: 'Alchemy Overlay',
      webPreferences: { preload: path.join(__dirname, 'preload-overlay.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false },
    });
    win.setIgnoreMouseEvents(true); win.setAlwaysOnTop(true, 'screen-saver'); win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.loadFile(path.join(__dirname, 'renderer', 'overlay.html'));
    win.once('ready-to-show', () => { if (!win) return; style(); tick(); win.showInactive(); });
    win.on('closed', () => (win = null));
    syncSources(); restartTimer();
    log('INFO', 'Overlay ligado');
  }

  function hide() {
    clearInterval(timer); timer = null; stopFps(); stopGpu();
    if (win) { const w = win; win = null; if (!w.isDestroyed()) w.destroy(); log('INFO', 'Overlay desligado'); }
  }

  function bindHotkey() {
    if (bound) globalShortcut.unregister(bound);
    try { hotkeyOk = globalShortcut.register(settings.hotkey, () => set({ enabled: !settings.enabled })); } catch { hotkeyOk = false; }
    bound = hotkeyOk ? settings.hotkey : null;
    if (!hotkeyOk) log('WARN', `Overlay: o atalho ${settings.hotkey} já está em uso por outro programa`);
  }

  function set(patch) {
    const before = settings;
    settings = core.sanitize({ ...settings, ...patch, metrics: { ...settings.metrics, ...(patch.metrics || {}) }, colors: { ...settings.colors, ...(patch.preset ? core.PRESETS[patch.preset]?.[1] : {}), ...(patch.colors || {}) } });
    save(settings);
    if (settings.hotkey !== before.hotkey) bindHotkey();
    if (!settings.enabled) hide();
    else if (!win) show();
    else { syncSources(); if (settings.interval !== before.interval) restartTimer(); style(); fit(); tick(); }
    onChange(settings);
    return status();
  }

  const status = () => ({ settings, active: !!win, hotkeyOk, fpsNote, admin: isAdmin(), presentmon: pmon.installed(), corners: core.CORNERS, hotkeys: core.HOTKEYS,
    items: core.ITEMS, colorKeys: core.COLOR_KEYS, presets: Object.fromEntries(Object.entries(core.PRESETS).map(([k, [n, c]]) => [k, { name: n, colors: c }])), fonts: core.FONTS, intervals: core.INTERVALS });

  return {
    init() { bindHotkey(); if (settings.enabled) show(); else closeSession(); },
    set, status, shutdown() { if (bound) globalShortcut.unregister(bound); hide(); },
    get enabled() { return settings.enabled; }, get window() { return win; },
  };
}

module.exports = { createOverlay, cpuSampler, SESSION };
