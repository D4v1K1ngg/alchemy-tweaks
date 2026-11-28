// Overlay durante o jogo: janela transparente, sempre por cima e que deixa o clique passar. NAO injeta nada no jogo.
// Fontes leves: um processo do PresentMon (FPS), um nvidia-smi em modo continuo (GPU) e os contadores do Node (CPU/RAM).
// Nada roda quando o overlay esta desligado. Limite: sobre tela cheia EXCLUSIVA o Windows nao desenha janelas (use "sem bordas").
const { BrowserWindow, screen, globalShortcut } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const core = require('./overlay-core');
const pmon = require('./presentmon');
const system = require('./system');

const SESSION = 'AlchemyTweaksOverlay';

function createOverlay({ load, save, isAdmin, preferred, log, onChange }) {
  let settings = core.sanitize(load()), win = null, timer = null, pm = null, smi = null, meter = null, gpu = null, fpsNote = '', hotkeyOk = false;

  function startSources() {
    meter = core.createMeter(); gpu = null; system.sample();
    const needFps = settings.metrics.fps || settings.metrics.low1 || settings.metrics.graph;
    fpsNote = !needFps ? '' : !pmon.installed() ? 'FPS: instale o PresentMon' : !isAdmin() ? 'FPS: abra como administrador' : 'FPS: aguardando um jogo';
    if (needFps && pmon.installed() && isAdmin()) {
      const feed = core.createParser(r => meter?.add(r)), decode = core.createDecoder();
      pm = spawn(pmon.EXE, ['--output_stdout', '--no_console_stats', '--stop_existing_session', '--session_name', SESSION], { windowsHide: true });
      pm.stdout.on('data', d => feed(decode(d))); pm.stderr.on('data', () => {});
      pm.on('error', () => (fpsNote = 'FPS: PresentMon não iniciou'));
      const me = pm; pm.on('close', code => { if (pm === me) { pm = null; fpsNote = 'FPS: captura encerrada'; log('WARN', `Overlay: PresentMon encerrou (código ${code})`); } });
    }
    if (settings.metrics.gpu || settings.metrics.temp || settings.metrics.power || settings.metrics.vram) {
      smi = spawn('nvidia-smi', ['--query-gpu=utilization.gpu,temperature.gpu,power.draw,memory.used,memory.total', '--format=csv,noheader,nounits', '-l', '1'], { windowsHide: true });
      let buf = ''; smi.stdout.on('data', d => { buf += d; const l = buf.split('\n'); buf = l.pop(); l.forEach(x => { const g = core.parseSmi(x); if (g) gpu = g; }); });
      smi.on('error', () => (smi = null));
    }
  }

  // pede ao PresentMon que feche a sessao de rastreamento (tambem encerra uma copia que tenha ficado orfa apos queda do app)
  function closeSession() {
    if (!pmon.installed() || !isAdmin()) return;
    try { spawn(pmon.EXE, ['--terminate_existing_session', '--session_name', SESSION], { windowsHide: true, stdio: 'ignore' }).on('error', () => {}); } catch {}
  }

  function stopSources() {
    if (pm) {
      const p = pm; pm = null; try { p.kill(); } catch {}
      closeSession();   // encerrar o processo nao fecha a sessao de rastreamento do Windows
    }
    if (smi) { try { smi.kill(); } catch {} smi = null; }
    meter = null;
  }

  function tick() {
    if (!win || win.isDestroyed()) return;
    const s = system.sample();
    win.webContents.send('overlay:data', { fps: meter?.snapshot(preferred()) || null, fpsNote, cpu: s.cpu, ramUsed: s.ramUsed, ramTotal: s.ramTotal, gpu });
    win.setAlwaysOnTop(true, 'screen-saver');   // alguns jogos se colocam por cima ao ganhar o foco
  }

  function bounds() { const sz = core.size(settings); return core.place(settings.corner, screen.getPrimaryDisplay().bounds, sz.width, sz.height); }

  function show() {
    if (win) return;
    win = new BrowserWindow({
      ...bounds(), frame: false, transparent: true, resizable: false, movable: false, focusable: false, skipTaskbar: true, hasShadow: false, show: false, title: 'Alchemy Overlay',
      webPreferences: { preload: path.join(__dirname, 'preload-overlay.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, spellcheck: false },
    });
    win.setIgnoreMouseEvents(true); win.setAlwaysOnTop(true, 'screen-saver'); win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    win.loadFile(path.join(__dirname, 'renderer', 'overlay.html'));
    win.once('ready-to-show', () => { if (!win) return; win.showInactive(); style(); tick(); });
    win.on('closed', () => (win = null));
    startSources(); timer = setInterval(tick, 1000);
    log('INFO', 'Overlay ligado');
  }

  function hide() {
    clearInterval(timer); timer = null; stopSources();
    if (win) { const w = win; win = null; if (!w.isDestroyed()) w.destroy(); log('INFO', 'Overlay desligado'); }
  }

  function style() { if (win) { win.setBounds(bounds()); win.webContents.send('overlay:style', { scale: settings.scale, opacity: settings.opacity, metrics: settings.metrics }); } }

  function bindHotkey() {
    globalShortcut.unregisterAll();
    try { hotkeyOk = globalShortcut.register(settings.hotkey, () => set({ enabled: !settings.enabled })); } catch { hotkeyOk = false; }
    if (!hotkeyOk) log('WARN', `Overlay: o atalho ${settings.hotkey} já está em uso por outro programa`);
  }

  function set(patch) {
    const before = settings; settings = core.sanitize({ ...settings, ...patch, metrics: { ...settings.metrics, ...(patch.metrics || {}) } });
    save(settings);
    if (patch.hotkey && patch.hotkey !== before.hotkey) bindHotkey();
    if (!settings.enabled) hide();
    else if (!win) show();
    else { if (JSON.stringify(before.metrics) !== JSON.stringify(settings.metrics)) { stopSources(); startSources(); } style(); }
    onChange(settings);
    return status();
  }

  const status = () => ({ settings, active: !!win, hotkeyOk, fpsNote, admin: isAdmin(), presentmon: pmon.installed(), corners: core.CORNERS, hotkeys: core.HOTKEYS });

  return {
    init() { bindHotkey(); if (settings.enabled) show(); else closeSession(); },
    set, status, shutdown() { globalShortcut.unregisterAll(); hide(); },
    get enabled() { return settings.enabled; }, get window() { return win; },
  };
}

module.exports = { createOverlay, SESSION };
