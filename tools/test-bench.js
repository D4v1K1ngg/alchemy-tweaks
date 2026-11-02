// Roda o benchmark de verdade (~12 s) e testa o historico/comparacao em arquivo temporario.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');

const b = require('../src/bench');
(async () => {
  const f = path.join(os.tmpdir(), 'alchemy-bench-test.json'); try { fs.unlinkSync(f); } catch {}
  const t = Date.now(), r = await b.run(e => console.log('  etapa', e.step));
  console.log(`${((Date.now() - t) / 1000).toFixed(1)}s`, JSON.stringify(r));
  for (const k of ['cpu', 'mem', 'write', 'read']) assert(r[k] > 0, k);
  assert(r.latency.samples > 100 && r.latency.avg >= 1);
  let h = b.save(f, 'antes', r, 0); assert(h[0].base);
  const worse = { ...r, cpu: r.cpu * 0.9, latency: { ...r.latency, avg: r.latency.avg * 2 } };
  h = b.save(f, 'depois', worse, 5);
  const d = b.withDeltas(h)[1].delta; assert.strictEqual(d.cpu, -10); assert(d.latAvg < 0);
  console.log('historico/deltas OK', JSON.stringify(d)); fs.unlinkSync(f);
})();
