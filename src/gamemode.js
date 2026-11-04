// Modo Jogo automatico: detecta um jogo em execucao e, enquanto ele roda, (1) sobe a prioridade do jogo, (2) baixa a prioridade
// de apps de segundo plano escolhidos (nunca encerra nada), (3) usa o plano de energia de alto desempenho e (4) opcionalmente limpa
// a memoria standby. Ao fechar o jogo tudo volta como estava. A sessao e gravada em disco: se o app cair no meio, a energia e
// restaurada na proxima abertura. Todas as dependencias sao injetaveis (testes usam processos de mentira e stubs de energia).
const os = require('os');
const { EventEmitter } = require('events');
const { execFile } = require('child_process');

const P = os.constants.priority;                       // HIGH -14, ABOVE_NORMAL -7, NORMAL 0, BELOW_NORMAL 10, LOW 19 (maior = mais baixa)
const HIGH_PERF = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';

const DEFAULT_GAMES = ['cs2.exe', 'csgo.exe', 'valorant-win64-shipping.exe', 'fortniteclient-win64-shipping.exe', 'tslgame.exe', 'cod.exe', 'bf2042.exe', 'bf6.exe', 'dota2.exe',
  'league of legends.exe', 'r5apex.exe', 'overwatch.exe', 'gta5.exe', 'rocketleague.exe', 'eldenring.exe', 'cyberpunk2077.exe', 'witcher3.exe', 'rdr2.exe', 'minecraft.exe',
  'rainbowsix.exe', 'rainbowsix_vulkan.exe', 'destiny2.exe', 'marvel-win64-shipping.exe', 'helldivers2.exe', 'palworld-win64-shipping.exe', 'hl2.exe', 'tf_win64.exe', 'pubg.exe', 'warframe.x64.exe', 'fifa23.exe', 'eafc24.exe', 'eafc25.exe'];
const DEFAULT_REDUCE = ['chrome', 'msedge', 'firefox', 'opera', 'brave', 'OneDrive', 'Dropbox', 'GoogleDriveFS', 'steamwebhelper', 'EpicWebHelper', 'Teams', 'ms-teams'];
const DEFAULT_SETTINGS = { enabled: false, games: [], ignored: [], reduce: DEFAULT_REDUCE, priority: true, reduceBackground: true, powerPlan: true, purge: false };
// nunca tocar nestes processos (sistema, seguranca, o proprio app e as ferramentas dele)
const NEVER = /^(system|idle|registry|smss|csrss|wininit|winlogon|services|lsass|svchost|dwm|explorer|fontdrvhost|msmpeng|nissrv|securityhealthservice|audiodg|taskmgr|electron|alchemy.*|node|powershell|pwsh|conhost|cmd|ctfmon|sihost|runtimebroker)(\.exe)?$/i;
const NAME_RE = /^[A-Za-z0-9][A-Za-z0-9 _.()+\-]{0,80}$/;

const low = s => String(s).toLowerCase();
const stripExe = s => low(s).replace(/\.exe$/, '');
const cleanList = (a, exe) => [...new Set((Array.isArray(a) ? a : []).map(x => String(x).trim()).filter(x => NAME_RE.test(x)).map(x => (exe && !/\.exe$/i.test(x) ? `${x}.exe` : x)))];

function sanitize(s = {}) {
  const d = DEFAULT_SETTINGS;
  return {
    enabled: !!s.enabled, games: cleanList(s.games, true), ignored: cleanList(s.ignored, true),
    reduce: cleanList(s.reduce ?? d.reduce).filter(n => !NEVER.test(n)),
    priority: s.priority ?? d.priority, reduceBackground: s.reduceBackground ?? d.reduceBackground, powerPlan: s.powerPlan ?? d.powerPlan, purge: s.purge ?? d.purge,
  };
}

// ---------- dependencias reais ----------
const realDeps = {
  listProcesses: () => new Promise(resolve => execFile('tasklist', ['/fo', 'csv', '/nh'], { windowsHide: true, maxBuffer: 8e6 }, (err, out) => {
    resolve(err ? [] : String(out).split(/\r?\n/).map(l => l.match(/^"([^"]+)","(\d+)"/)).filter(Boolean).map(m => ({ name: m[1], pid: +m[2] })));
  })),
  getPriority: pid => os.getPriority(pid),
  setPriority: (pid, p) => os.setPriority(pid, p),
  power: {
    get: () => new Promise(r => execFile('powercfg', ['/getactivescheme'], { windowsHide: true, timeout: 8000 }, (e, out) => r((String(out).match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i) || [null])[0]))),
    set: guid => new Promise((res, rej) => execFile('powercfg', ['/setactive', guid], { windowsHide: true, timeout: 8000 }, e => (e ? rej(e) : res()))),
    ensureHighPerf: () => new Promise(r => execFile('powercfg', ['/duplicatescheme', HIGH_PERF], { windowsHide: true }, (e, out) => r((String(out).match(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/i) || [HIGH_PERF])[0]))),
  },
  purge: async () => {},
  saveSession: () => {}, loadSession: () => null, clearSession: () => {},
};

class GameMode extends EventEmitter {
  constructor(settings, deps = {}) {
    super();
    this.settings = sanitize(settings); this.deps = { ...realDeps, ...deps, power: deps.power || realDeps.power };   // stub de energia entra inteiro (guarda estado proprio)
    this.session = null; this.timer = null; this.busy = false; this.history = [];
  }
  setSettings(s) { this.settings = sanitize(s); this.emit('settings', this.settings); }
  gameSet() { const ign = new Set(this.settings.ignored.map(low)); return new Set([...DEFAULT_GAMES, ...this.settings.games].map(low).filter(g => !ign.has(g))); }
  start(ms = 3000) { this.stop(); this.timer = setInterval(() => this.tick().catch(e => this.emit('error', e)), ms); this.tick().catch(() => {}); }
  stop() { clearInterval(this.timer); this.timer = null; }

  async tick() {
    if (this.busy || !this.settings.enabled) { if (this.session && !this.settings.enabled) await this.end('desligado'); return; }
    this.busy = true;
    try {
      const procs = await this.deps.listProcesses(), games = this.gameSet();
      if (this.session) { if (!procs.some(p => p.pid === this.session.pid)) await this.end('jogo fechado'); return; }
      const g = procs.find(p => games.has(low(p.name)));
      if (g) await this.begin(g, procs);
    } finally { this.busy = false; }
  }

  async begin(game, procs) {
    const s = this.settings, S = { game: game.name, pid: game.pid, startedAt: Date.now(), actions: [], power: null };
    const guard = async (label, fn) => { try { await fn(); } catch (e) { S.actions.push({ type: 'erro', text: `${label}: ${e.message}` }); } };
    if (s.priority) await guard('prioridade do jogo', async () => { const orig = this.deps.getPriority(game.pid); this.deps.setPriority(game.pid, P.PRIORITY_HIGH); S.actions.push({ type: 'priority', pid: game.pid, name: game.name, orig }); });
    if (s.reduceBackground) {
      const set = new Set(s.reduce.map(stripExe));
      for (const p of procs) {
        if (p.pid === game.pid || NEVER.test(p.name) || !set.has(stripExe(p.name))) continue;
        await guard(`reduzir ${p.name}`, async () => { const orig = this.deps.getPriority(p.pid); if (orig < P.PRIORITY_BELOW_NORMAL) { this.deps.setPriority(p.pid, P.PRIORITY_BELOW_NORMAL); S.actions.push({ type: 'reduce', pid: p.pid, name: p.name, orig }); } });
      }
    }
    if (s.powerPlan) await guard('plano de energia', async () => {
      const cur = await this.deps.power.get(); if (!cur) throw new Error('plano atual desconhecido');
      if (low(cur) === HIGH_PERF) return;
      let target = HIGH_PERF; try { await this.deps.power.set(target); } catch { target = await this.deps.power.ensureHighPerf(); await this.deps.power.set(target); }
      S.power = { orig: cur, target }; S.actions.push({ type: 'power', orig: cur });
    });
    if (s.purge) await guard('limpar standby', async () => { await this.deps.purge(); S.actions.push({ type: 'purge' }); });
    this.session = S; this.deps.saveSession({ game: S.game, pid: S.pid, startedAt: S.startedAt, power: S.power });
    this.emit('start', this.summary(S));
  }

  async end(reason) {
    const S = this.session; if (!S) return; this.session = null;
    for (const a of [...S.actions].reverse()) {
      if (a.type === 'priority' || a.type === 'reduce') { try { this.deps.setPriority(a.pid, a.orig); } catch { /* processo ja encerrou */ } }
    }
    if (S.power) { try { await this.deps.power.set(S.power.orig); } catch (e) { this.emit('error', new Error(`não foi possível restaurar o plano de energia: ${e.message}`)); } }
    this.deps.clearSession();
    const rec = { ...this.summary(S), endedAt: Date.now(), reason, durationSec: Math.round((Date.now() - S.startedAt) / 1000) };
    this.history = [rec, ...this.history].slice(0, 20);
    this.emit('end', rec);
  }

  // app caiu com um jogo aberto: devolve o plano de energia (prioridades morrem com os processos)
  async recover() {
    const S = this.deps.loadSession(); if (!S) return null;
    if (S.power?.orig) { try { await this.deps.power.set(S.power.orig); } catch { /* plano removido */ } }
    this.deps.clearSession(); return S;
  }
  summary(S) { return { game: S.game, pid: S.pid, startedAt: S.startedAt, actions: S.actions.map(a => ({ type: a.type, name: a.name, text: a.text })) }; }
  status() { return { enabled: this.settings.enabled, session: this.session ? this.summary(this.session) : null, history: this.history }; }
}

module.exports = { GameMode, sanitize, DEFAULT_GAMES, DEFAULT_REDUCE, DEFAULT_SETTINGS, NEVER, HIGH_PERF, P };
