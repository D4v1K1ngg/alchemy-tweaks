// Testa a analise detalhada de capturas (escolha do jogo, percentis, travadinhas, media, ajustes e relatorio). Nada e executado.
const assert = require('assert'); const C = require('../src/capture-core');
const mk = (app, ft, chain = '0x1') => ({ application: app, swapchainaddress: chain, msbetweenpresents: String(ft), mscpubusy: '3', msgpubusy: String(ft * 0.95), syncinterval: '0' });
const rows = [];
for (let i = 0; i < 2000; i++) rows.push(mk('jogo.exe', i === 500 ? 60 : i === 1500 ? 45 : i % 2 ? 7 : 6.9));
for (let i = 0; i < 900; i++) rows.push(mk('dwm.exe', 5)); for (let i = 0; i < 100; i++) rows.push(mk('firefox.exe', 16)); for (let i = 0; i < 40; i++) rows.push(mk('jogo.exe', 30, '0x2'));
assert.strictEqual(C.pickProcess(rows).process, 'jogo.exe'); assert.strictEqual(C.pickProcess(rows).rows.length, 2000);
assert.strictEqual(C.pickProcess(rows, 'FIREFOX.exe').process, 'firefox.exe');
const sensors = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14].map(t => ({ t, gpu: 90 + (t % 3), temp: 60 + t, clock: 2700, power: 250, cpu: 30, cpumax: 60, ram: 12, limit: t < 5 ? 'Potência' : 'Nenhum' }));
const r = C.analyze(rows, { sensors });
assert(r.ok && r.process === 'jogo.exe' && r.frames === 2000, JSON.stringify({ ok: r.ok, f: r.frames }));
assert(r.fpsAvg > 135 && r.fpsAvg < 145); assert(r.fps01Low <= r.fps02Low && r.fps02Low <= r.fps1Low && r.fps1Low <= r.fpsAvg); assert.strictEqual(r.fpsMin, 16.7);
assert(r.ftP95 <= r.ftP99 && r.ftP99 <= r.ftP999 && r.ftStd > 0 && r.ftVar > 0);
assert.strictEqual(r.eventCount, 2); assert(r.events[0].ft === 60 && r.events[0].temp != null && r.events[0].t > 3 && r.events[0].t < 4);
assert(r.timeline.length <= 1500 && Math.max(...r.timeline.map(p => p[1])) === 60);      // o pico nao some na reducao
assert(Math.abs(r.hist.reduce((a, h) => a + h.pct, 0) - 100) < 0.2); assert(r.below.every((b, i, a) => !i || b.pct >= a[i - 1].pct));
assert.strictEqual(r.sensorSummary.temp.max, 74); assert.strictEqual(r.sensorSummary.limited.main, 'Potência');
assert.strictEqual(C.analyze([mk('x.exe', 7)]).ok, false);
const a = C.average([r, { ...r, fpsAvg: r.fpsAvg + 10 }]); assert(Math.abs(a.fpsAvg - (r.fpsAvg + 5)) < 0.02 && a.spreadPct > 6 && a.curve.length === r.curve.length && a.frames === 4000);
assert.deepStrictEqual(C.sanitize({ duration: 0 }).duration, 0); assert.strictEqual(C.sanitize({ duration: 2 }).duration, 5); assert.strictEqual(C.sanitize({ duration: 99999 }).duration, 600);
const s = C.sanitize({ hotkey: 'Control+C', delay: -4, rounds: 40, sound: false }); assert(s.hotkey === 'Control+Shift+P' && s.delay === 0 && s.rounds === 5 && !s.sound);
const html = C.report({ ...r, name: '<script>x</script>', at: new Date().toISOString() }); assert(!html.includes('<script>x') && html.includes('polyline') && html.includes('Travadinhas'));
console.log('capture OK');
