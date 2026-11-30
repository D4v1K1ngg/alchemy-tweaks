// Modo Jogo com processos de verdade: copias de ping.exe fazem o papel de "jogo" e de "app em segundo plano".
// Prioridades sao reais (os.getPriority/setPriority); plano de energia e limpeza de memoria usam stubs (nao mexem no seu PC).
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawn } = require('child_process');
const { GameMode, sanitize, NEVER, P, HIGH_PERF, DEFAULT_GAMES } = require('../src/gamemode');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'alchemy-gm-'));
const ping = path.join(process.env.SystemRoot, 'System32', 'ping.exe');
const mk = name => { const f = path.join(tmp, name); fs.copyFileSync(ping, f); return spawn(f, ['-t', '127.0.0.1'], { stdio: 'ignore', windowsHide: true }); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const alive = pid => { try { process.kill(pid, 0); return true; } catch { return false; } };

// validacao das configuracoes
const s = sanitize({ enabled: 1, games: ['ok.exe', 'sem extensao', '..\\x.exe', 'a;b.exe', 'bom'], reduce: ['chrome', 'explorer', 'svchost', 'dwm', 'x;y', 'Discord'], ignored: ['cs2.exe'] });
assert.deepStrictEqual(s.games, ['ok.exe', 'sem extensao.exe', 'bom.exe'], 'jogos: ' + s.games);
assert(!s.reduce.includes('explorer') && !s.reduce.includes('svchost') && !s.reduce.includes('dwm') && !s.reduce.includes('x;y') && s.reduce.includes('chrome'), 'reduce: ' + s.reduce);
for (const n of ['svchost.exe', 'explorer.exe', 'csrss.exe', 'lsass.exe', 'MsMpEng.exe', 'electron.exe', 'Alchemy Tweaks.exe']) assert(NEVER.test(n), n + ' deve ser protegido');
assert(DEFAULT_GAMES.includes('cs2.exe'));
console.log('validacao e protecoes OK');

(async () => {
  const game = mk('TestFakeGame.exe'), bg = mk('TestBgApp.exe'), other = mk('TestOtherApp.exe');
  await sleep(800);
  const power = { cur: '11111111-2222-3333-4444-555555555555', sets: [], get() { return Promise.resolve(this.cur); }, set(g) { this.sets.push(g); this.cur = g; return Promise.resolve(); } };
  let purged = 0, session = null;
  const gm = new GameMode({ enabled: true, games: ['TestFakeGame.exe'], reduce: ['TestBgApp', 'explorer'], purge: true },
    { power, purge: async () => { purged++; }, saveSession: x => (session = x), loadSession: () => session, clearSession: () => (session = null) });
  const events = []; gm.on('start', e => events.push('start:' + e.game)); gm.on('end', e => events.push('end:' + e.reason)); gm.on('error', e => events.push('erro:' + e.message));
  try {
    // o ambiente pode abrir processos com outra prioridade (o runner do GitHub usa "abaixo do normal")
    for (const p of [game, bg, other]) os.setPriority(p.pid, P.PRIORITY_NORMAL);
    const p0 = { game: os.getPriority(game.pid), bg: os.getPriority(bg.pid), other: os.getPriority(other.pid) };
    assert.strictEqual(p0.game, P.PRIORITY_NORMAL); assert.strictEqual(p0.bg, P.PRIORITY_NORMAL);

    // 1) desligado: nada acontece
    gm.setSettings({ ...gm.settings, enabled: false }); await gm.tick(); assert.strictEqual(gm.session, null); assert.strictEqual(os.getPriority(game.pid), p0.game);
    // 2) ligado: detecta o jogo (tasklist real) e aplica
    gm.setSettings({ ...gm.settings, enabled: true }); await gm.tick();
    assert(gm.session && gm.session.game === 'TestFakeGame.exe', 'nao detectou o jogo');
    assert.strictEqual(os.getPriority(game.pid), P.PRIORITY_HIGH, 'jogo deveria ir para prioridade alta');
    assert.strictEqual(os.getPriority(bg.pid), P.PRIORITY_BELOW_NORMAL, 'app em segundo plano deveria ser reduzido');
    assert.strictEqual(os.getPriority(other.pid), P.PRIORITY_NORMAL, 'processo fora da lista nao pode mudar');
    assert.deepStrictEqual(power.sets, [HIGH_PERF], 'deveria ativar alto desempenho'); assert.strictEqual(purged, 1);
    assert(session && session.power.orig === '11111111-2222-3333-4444-555555555555', 'sessao deveria estar gravada em disco');
    console.log('sessao ativa OK:', JSON.stringify(gm.status().session.actions.map(a => a.type)));
    // 3) tick repetido nao reaplica
    await gm.tick(); assert.strictEqual(purged, 1); assert.strictEqual(power.sets.length, 1);
    // 4) fecha o jogo: restaura tudo
    game.kill(); await sleep(700); await gm.tick();
    assert.strictEqual(gm.session, null, 'sessao deveria ter terminado');
    assert.strictEqual(os.getPriority(bg.pid), p0.bg, 'prioridade do app em segundo plano deveria voltar');
    assert.deepStrictEqual(power.sets, [HIGH_PERF, '11111111-2222-3333-4444-555555555555'], 'plano de energia deveria voltar');
    assert.strictEqual(session, null, 'sessao em disco deveria ser limpa');
    assert.strictEqual(gm.history.length, 1); assert.strictEqual(gm.history[0].reason, 'jogo fechado');
    console.log('restauracao OK');
    // 5) desligar no meio de uma sessao tambem restaura
    const game2 = mk('TestFakeGame.exe'); await sleep(700); os.setPriority(game2.pid, P.PRIORITY_NORMAL); await gm.tick(); assert(gm.session);
    gm.setSettings({ ...gm.settings, enabled: false }); await gm.tick(); assert.strictEqual(gm.session, null); assert.strictEqual(os.getPriority(bg.pid), p0.bg);
    game2.kill();
    // 6) recuperacao apos queda do app
    session = { game: 'x.exe', pid: 1, startedAt: 1, power: { orig: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee', target: HIGH_PERF } };
    await gm.recover(); assert.strictEqual(power.cur, 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'); assert.strictEqual(session, null);
    // 7) jogo ignorado nao dispara
    const g3 = mk('cs2.exe'); await sleep(600); gm.setSettings({ ...gm.settings, enabled: true, ignored: ['cs2.exe'] }); await gm.tick(); assert.strictEqual(gm.session, null, 'jogo ignorado nao pode disparar'); g3.kill();
    assert(!events.some(e => e.startsWith('erro:')), events.join('; '));
    console.log('eventos:', events.join(' → ')); console.log('OK');
  } finally { [game, bg, other].forEach(p => { try { p.kill(); } catch {} }); await sleep(300); try { fs.rmSync(tmp, { recursive: true, force: true }); } catch {} }
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
