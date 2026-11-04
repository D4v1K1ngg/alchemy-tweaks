// Sensores: parsers com amostras sinteticas + leituras reais + testes curtos de carga (5 s de CPU, 3 s de latencia).
const assert = require('assert');
const s = require('../src/sensors');

// parsers
const g = s.parseSmi('NVIDIA GeForce RTX 3060 Ti, 57, 2, 1695, 2100, 63.73, 225.00, 1072, 8192, P0, [N/A], 0x0000000000000041');
assert.strictEqual(g.temp, 57); assert.strictEqual(g.fan, null); assert.strictEqual(g.vramTotal, 8192);
assert.deepStrictEqual(g.reasons.map(r => r.id), ['idle', 'hw_thermal']);
assert.strictEqual(s.parseSmi('lixo'), null);
assert.deepStrictEqual(s.decodeReasons('0x0'), []);
const b = s.parseBattery('<BatteryReport><Batteries><Battery><Chemistry>LiP</Chemistry><DesignCapacity>50000</DesignCapacity><FullChargeCapacity>41000</FullChargeCapacity><CycleCount>312</CycleCount></Battery></Batteries></BatteryReport>');
assert.strictEqual(b.wearPct, 18); assert.strictEqual(b.cycles, 312); assert.strictEqual(s.parseBattery('<x/>'), null);
// veredito do estresse
const mk = (arr, util = 99) => arr.map((mhz, i) => ({ t: i * 1, mhz, util }));
assert.strictEqual(s.analyzeStress(mk([4000, 4200, 4200, 4200, 4200, 4200, 4190, 4190, 4180, 4200, 4190, 4200])).verdict, 'ok');
assert.strictEqual(s.analyzeStress(mk([4200, 4200, 4200, 4200, 4200, 4200, 3900, 3700, 3600, 3500, 3500, 3500, 3500, 3500])).verdict, 'warn');
assert.strictEqual(s.analyzeStress(mk([4200, 4200, 4200, 4200, 4200, 4200, 4200, 4200, 4200, 4200, 4200, 4200], 20)).verdict, 'unknown');
assert.strictEqual(s.analyzeLatency({ maxUs: 300, buckets: { us500: 0 } }, 10).verdict, 'ok');
assert.strictEqual(s.analyzeLatency({ maxUs: 9000, buckets: { us500: 300 } }, 10).verdict, 'warn');
assert.strictEqual(s.analyzeLatency({ maxUs: 9000, buckets: { us500: 3 } }, 10).verdict, 'info', 'pico isolado nao deve gerar alerta');
console.log('parsers e vereditos OK');

(async () => {
  const gpu = await s.gpu(); console.log('gpu     ', gpu.available ? `${gpu.name} ${gpu.temp}°C util ${gpu.util}% ${gpu.clock}/${gpu.clockMax} MHz ${gpu.power}/${gpu.powerLimit} W VRAM ${gpu.vramUsed}/${gpu.vramTotal} MB [${gpu.reasons.map(r => r.id)}]` : gpu.reason);
  const cpu = await s.cpu(); console.log('cpu     ', JSON.stringify(cpu)); assert(cpu.mhz > 0 && cpu.cores > 0);
  const tm = await s.timer(); console.log('timer   ', JSON.stringify(tm)); assert(tm.finest > 0 && tm.coarse > tm.finest);
  const bat = await s.battery(); console.log('bateria ', JSON.stringify(bat));
  let n = 0; const st = await s.cpuStress(14, () => n++);
  console.log('estresse', JSON.stringify({ verdict: st.verdict, start: st.start, end: st.end, drop: st.drop, util: st.avgUtil, amostras: st.samples.length }), st.text); assert(st.samples.length >= 8 && n === st.samples.length); assert(st.verdict !== 'unknown', 'carga nao aplicada: ' + st.text);
  const lat = await s.latencyTest(3, () => {}); console.log('latencia', JSON.stringify({ max: lat.maxUs, p500: lat.buckets.us500, verdict: lat.verdict })); assert(lat.iters > 100000 && lat.maxUs >= 0, 'laco de latencia nao rodou');
  await Promise.all([s.latencyTest(1, () => {}), new Promise(r => setTimeout(r, 100)).then(() => s.cpuStress(1, () => {}))]).then(() => assert.fail('segundo teste simultaneo deveria ser recusado'), e => assert(/em andamento/.test(e.message), e.message));
  s.stopCurrent();
  console.log('OK');
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
