// Gravador de desempenho: atalho global liga/encerra a captura (PresentMon + sensores), um aviso por cima do jogo mostra a
// contagem e o cronometro, e o resultado vai para o historico com o CSV bruto. Nao injeta nada no jogo.
const { BrowserWindow, screen, globalShortcut, shell } = require('electron');
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const pmon = require('./presentmon');
const core = require('./capture-core');
const ov = require('./overlay-core');
const { cpuSampler } = require('./overlay');

const SESSION = process.env.ALCHEMY_CAP_SESSION || 'AlchemyTweaksCapture';
const KEEP = 50;
const sleep = ms => new Promise(r => setTimeout(r, ms));

function createRecorder({ dir, load, save, isAdmin, preferred, refreshHz, log, onState }) {
  let settings = core.sanitize(load()), state = { phase: 'idle' }, shown = null, job = null, banner = null, bannerTimer = null, hotkeyOk = false, bound = null;
  const index = path.join(dir, 'captures.json'), csvOf = id => path.join(dir, 'captures', `${id}.csv`);
  const list = () => { try { return JSON.parse(fs.readFileSync(index, 'utf8')); } catch { return []; } };
  function write(all) {
    const keep = all.slice(-KEEP);
    for (const old of all.slice(0, -KEEP)) { try { fs.unlinkSync(csvOf(old.id)); } catch {} }
    fs.writeFileSync(index, JSON.stringify(keep));
  }

  // ---------- aviso por cima do jogo ----------
  function showBanner() {
    clearTimeout(bannerTimer);
    if (banner) return;
    const a = screen.getPrimaryDisplay().bounds, w = 420, h = 76;
    banner = new BrowserWindow({ x: Math.round(a.x + (a.width - w) / 2), y: a.y + 16, width: w, height: h, frame: false, transparent: true, resizable: false, focusable: false, skipTaskbar: true, hasShadow: false, show: false, title: 'Alchemy Captura',
      webPreferences: { preload: path.join(__dirname, 'preload-overlay.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
    banner.setIgnoreMouseEvents(true); banner.setAlwaysOnTop(true, 'screen-saver'); banner.loadFile(path.join(__dirname, 'renderer', 'rec.html'));
    const mine = banner; mine.once('ready-to-show', () => { if (banner === mine) { mine.webContents.send('rec:banner', shown); mine.showInactive(); } }); mine.on('closed', () => { if (banner === mine) banner = null; });
  }
  const closeBanner = (ms = 0) => { clearTimeout(bannerTimer); bannerTimer = setTimeout(() => { if (banner && !banner.isDestroyed()) banner.destroy(); banner = null; }, ms); };
  function setState(s) {
    state = s; if (s.phase !== 'idle') shown = s;
    if (banner && !banner.isDestroyed()) { banner.webContents.send('rec:banner', s); banner.setAlwaysOnTop(true, 'screen-saver'); }
    onState(status());
  }
  const beep = () => { if (settings.sound) shell.beep(); };

  // ---------- uma rodada ----------
  function record(round, rounds, proc) {
    return new Promise(resolve => {
      const raw = path.join(os.tmpdir(), `alchemy-cap-${process.pid}-${Date.now()}.csv`);
      const args = ['--output_file', raw, '--no_console_stats', '--stop_existing_session', '--session_name', SESSION];
      if (proc) args.push('--process_name', proc);
      if (settings.duration) args.push('--timed', String(settings.duration), '--terminate_after_timed');
      const child = spawn(pmon.EXE, args, { windowsHide: true }); let err = '';
      child.stdout.on('data', d => (err += d)); child.stderr.on('data', d => (err += d));
      const t0 = Date.now(), sensors = [], cpu = cpuSampler(); let gpu = null;
      const smi = spawn('nvidia-smi', [`--query-gpu=${ov.SMI_QUERY.join(',')}`, '--format=csv,noheader,nounits', '-l', '1'], { windowsHide: true });
      let buf = ''; smi.stdout.on('data', d => { buf += d; const l = buf.split('\n'); buf = l.pop(); l.forEach(x => { const g = ov.parseSmi(x); if (g) gpu = g; }); }); smi.on('error', () => {});
      const max = settings.duration || core.DURATION_MAX;
      const tick = setInterval(() => {
        const elapsed = (Date.now() - t0) / 1000;
        sensors.push({ t: Math.round(elapsed * 10) / 10, ...cpu(), ram: Math.round((os.totalmem() - os.freemem()) / 2 ** 30 * 10) / 10, gpu: gpu?.util ?? null, temp: gpu?.temp ?? null, clock: gpu?.clock ?? null, power: gpu?.power ?? null, limit: gpu?.limit ?? null });
        setState({ phase: 'recording', elapsed, duration: settings.duration, round, rounds });
        if (!settings.duration && elapsed >= max) stop();
      }, 1000);
      let done = false;
      const finish = () => {
        if (done) return; done = true; clearInterval(tick); clearTimeout(guard); try { smi.kill(); } catch {}
        if (job) job.end = null;
        resolve({ raw, sensors, err });
      };
      // encerrar a sessao faz o PresentMon gravar o resto do arquivo e sair; se nao sair, e finalizado
      job.end = () => { try { spawn(pmon.EXE, ['--terminate_existing_session', '--session_name', SESSION], { windowsHide: true, stdio: 'ignore' }).on('error', () => child.kill()); } catch { child.kill(); } setTimeout(() => { if (!done) child.kill(); }, 6000); };
      const guard = setTimeout(() => job?.end?.(), (max + 20) * 1000);
      child.on('error', e => { err += e.message; finish(); }); child.on('close', finish);
      setState({ phase: 'recording', elapsed: 0, duration: settings.duration, round, rounds });
    });
  }

  async function start({ process: proc = null, note = '' } = {}) {
    if (job) return { error: 'Já existe uma captura em andamento.' };
    const fail = msg => { showBanner(); setState({ phase: 'error', message: msg }); closeBanner(6000); log('WARN', `Captura: ${msg}`); state = { phase: 'idle', message: msg }; onState(status()); return { error: msg }; };
    if (!pmon.installed()) return fail('PresentMon não instalado.');
    if (!isAdmin()) return fail('Abra o Alchemy como administrador para capturar.');
    if (proc && !/^[A-Za-z0-9][A-Za-z0-9 _.()+\-]{0,80}\.exe$/.test(proc)) return fail('Nome de processo inválido.');
    job = { cancelled: false, end: null }; const me = job, rounds = settings.rounds, saved = [];
    showBanner(); fs.mkdirSync(path.join(dir, 'captures'), { recursive: true });
    log('INFO', `Captura de desempenho iniciada (${settings.duration ? `${settings.duration} s` : 'até apertar o atalho'}${rounds > 1 ? `, ${rounds} rodadas` : ''})`);
    try {
      const hz = await refreshHz().catch(() => null);
      for (let round = 1; round <= rounds && !me.cancelled; round++) {
        const wait = round === 1 ? settings.delay : Math.max(3, settings.delay);
        for (let left = wait; left > 0 && !me.cancelled && !me.skip; left--) { setState({ phase: 'countdown', left, round, rounds }); await sleep(1000); }
        me.skip = false; if (me.cancelled) break;
        beep();
        const { raw, sensors, err } = await record(round, rounds, proc);
        beep(); setState({ phase: 'processing', round, rounds });
        let rows = []; try { rows = pmon.parseCsv(fs.readFileSync(raw, 'utf8')); } catch {}
        if (me.cancelled) { try { fs.unlinkSync(raw); } catch {} break; }
        const res = core.analyze(rows, { refreshHz: hz, sensors, prefer: proc || preferred() });
        if (!res.ok) {
          try { fs.unlinkSync(raw); } catch {}
          throw new Error(/access|administrador|elevat|privil/i.test(err) ? 'O PresentMon precisa de administrador.' : res.error);
        }
        const id = Date.now(), at = new Date().toISOString(), game = res.process || proc || 'jogo';
        const rec = { id, at, name: `${game.replace(/\.exe$/i, '')} · ${new Date().toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}${rounds > 1 ? ` · rodada ${round}` : ''}`, note: String(note || '').slice(0, 120), ...res };
        try { fs.copyFileSync(raw, csvOf(id)); fs.unlinkSync(raw); } catch {}
        write([...list(), rec]); saved.push(rec);
        log('OK', `Captura salva: ${game}, ${rec.fpsAvg} FPS, 1% low ${rec.fps1Low}`);
      }
      if (me.cancelled) { setState({ phase: 'idle', message: 'Captura cancelada.' }); closeBanner(); return { cancelled: true }; }
      let last = saved[saved.length - 1];
      if (saved.length > 1) {
        const avg = core.average(saved), id = Date.now() + 1;
        last = { id, at: new Date().toISOString(), kind: 'media', ok: true, process: last.process, name: `Média de ${saved.length} rodadas · ${last.process.replace(/\.exe$/i, '')}`, note: last.note, parts: saved.map(s => s.id), bound: last.bound, title: `Média de ${saved.length} rodadas (variação do FPS entre elas: ${avg.spreadPct}%)`, advice: avg.spreadPct > 5 ? ['As rodadas variaram mais de 5%: repita a mesma cena para comparar ajustes com confiança.'] : [], ...avg };
        write([...list(), last]);
      }
      setState({ phase: 'done', id: last.id, fpsAvg: last.fpsAvg, fps1Low: last.fps1Low, name: last.name });
      closeBanner(7000); state = { phase: 'idle', lastId: last.id }; onState(status());
      return { ok: true, id: last.id };
    } catch (e) {
      log('WARN', `Captura falhou: ${e.message}`); setState({ phase: 'error', message: e.message }); closeBanner(7000); state = { phase: 'idle', message: e.message }; onState(status());
      return { error: e.message };
    } finally { job = null; onState(status()); }
  }

  // parar: na contagem regressiva comeca na hora; gravando, encerra a rodada e analisa o que foi gravado
  function stop() { if (!job) return; if (job.end) job.end(); else job.skip = true; }
  function cancel() { if (!job) return; job.cancelled = true; job.end?.(); }
  function toggle() { if (!job) start(); else if (state.phase === 'countdown') cancel(); else stop(); }

  function bind() {
    if (bound) globalShortcut.unregister(bound);
    try { hotkeyOk = globalShortcut.register(settings.hotkey, toggle); } catch { hotkeyOk = false; }
    bound = hotkeyOk ? settings.hotkey : null;
    if (!hotkeyOk) log('WARN', `Captura: o atalho ${settings.hotkey} já está em uso por outro programa`);
  }
  function set(patch) {
    const before = settings.hotkey; settings = core.sanitize({ ...settings, ...patch }); save(settings);
    if (settings.hotkey !== before) bind();
    onState(status()); return status();
  }
  const status = () => ({ settings, state, busy: !!job, hotkeyOk, hotkeys: core.HOTKEYS, max: core.DURATION_MAX });

  const light = ({ timeline, series, sensors, events, hist, below, curve, ...r }) => r;
  return {
    init: bind, set, status, start, stop, cancel, toggle,
    get busy() { return !!job; }, get settings() { return settings; },
    history: () => list().map(light), get: id => list().find(c => c.id === id) || null,
    remove(ids) { const drop = new Set(ids); for (const id of drop) { try { fs.unlinkSync(csvOf(id)); } catch {} } write(list().filter(c => !drop.has(c.id))); return this.history(); },
    rename(id, name, note) { const all = list(), r = all.find(c => c.id === id); if (r) { if (name) r.name = String(name).slice(0, 80); r.note = String(note ?? r.note ?? '').slice(0, 120); write(all); } return r; },
    csvPath: id => (fs.existsSync(csvOf(id)) ? csvOf(id) : null),
    shutdown() { cancel(); closeBanner(); if (bound) globalShortcut.unregister(bound); },
  };
}

module.exports = { createRecorder, SESSION };
