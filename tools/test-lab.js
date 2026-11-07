// Testa a estatistica do Laboratorio A/B com medicoes sinteticas.
const assert = require('assert'); const L = require('../src/lab');
const mk = (base, n, jit) => Array.from({ length: n }, (_, i) => ({ cpu: base + (i % 2 ? jit : -jit), mem: 20 + (i % 2 ? 0.1 : -0.1), write: 500 + (i % 2 ? 5 : -5), latAvg: 1.1 + (i % 2 ? 0.01 : -0.01), latP99: 1.5 + (i % 2 ? 0.02 : -0.02) }));
let r = L.analyze('bench', mk(1000, 3, 5), mk(1000, 3, 5)); assert.strictEqual(r.overall, 'igual');          // mesma coisa: nada muda
r = L.analyze('bench', mk(1000, 3, 5), mk(1080, 3, 5)); assert.strictEqual(r.rows[0].verdict, 'melhor'); assert.strictEqual(r.overall, 'melhor');
r = L.analyze('bench', mk(1000, 3, 5), mk(900, 3, 5)); assert.strictEqual(r.rows[0].verdict, 'pior'); assert.strictEqual(r.overall, 'pior');
r = L.analyze('bench', mk(1000, 3, 5), mk(1010, 3, 5)); assert.strictEqual(r.rows[0].verdict, 'igual');      // +1%: abaixo do minimo de 2%
r = L.analyze('bench', mk(1000, 3, 80), mk(1040, 3, 80)); assert.strictEqual(r.rows[0].verdict, 'igual');    // ruido grande engole +4%
r = L.analyze('bench', mk(1000, 1, 5), mk(1100, 1, 5)); assert.strictEqual(r.overall, 'poucos');             // 1 rodada nao basta
const g = (fps, ft) => Array.from({ length: 2 }, (_, i) => ({ fpsAvg: fps + i, fps1Low: fps * 0.7 + i, ftP99: ft + i * 0.1 }));
r = L.analyze('game', g(200, 8), g(230, 6.8)); assert.strictEqual(r.overall, 'melhor'); assert.strictEqual(r.rows[2].verdict, 'melhor');   // frametime menor = melhor
r = L.analyze('game', g(200, 8), g(230, 9.5)); assert.strictEqual(r.overall, 'misto');
console.log('lab OK');
