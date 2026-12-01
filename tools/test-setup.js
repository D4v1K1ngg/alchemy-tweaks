// Testa perfil pessoal e plano (sem executar nada): filtros de seguranca, ida e volta, regras de hardware.
const assert = require('assert'); const s = require('../src/setup');
const p = s.build({ tweaks: ['02', '140', '99999', '../x'], apps: ['Git.Git', 'bad id;calc', 'a'.repeat(200)], gamemode: { games: ['cs2.exe', '..\evil', 'x/y.exe'], reduce: ['chrome'], priority: 1 }, machine: { cpu: 'c' } });
assert.deepStrictEqual(p.tweaks, ['02', '140']); assert.deepStrictEqual(p.apps, ['Git.Git']); assert.deepStrictEqual(p.gamemode.games, ['cs2.exe']);
const v = s.validate(JSON.stringify(p)); assert(v.ok); assert.deepStrictEqual(v.profile.tweaks, p.tweaks);
assert(!s.validate('nao json').ok); assert(!s.validate('{"format":"outro"}').ok); assert(!s.validate(JSON.stringify({ ...p, version: 99 })).ok);
const evil = s.validate(JSON.stringify({ format: s.FORMAT, version: 1, tweaks: ['02', '__proto__', 5], apps: ['x;rm -rf'], gamemode: { games: ['$(calc)'] } })); assert(evil.ok); assert.deepStrictEqual(evil.profile.apps, []); assert.deepStrictEqual(evil.profile.gamemode.games, []);
const pl = s.plan(p, { applied: { '02': 1 }, machine: { laptop: true } }), tw = pl.steps.find(x => x.id === 'tweaks').items;
assert.strictEqual(tw.find(i => i.id === '02').state, 'applied'); assert.strictEqual(tw.find(i => i.id === '02').on, false);
assert(pl.steps.some(x => x.id === 'restore') && pl.steps.some(x => x.id === 'apps') && pl.steps.some(x => x.id === 'gamemode'));
const bad = s.plan(s.build({ tweaks: ['110', '140'] }), {}).steps.find(x => x.id === 'tweaks').items;
assert.deepStrictEqual(bad.map(i => [i.id, i.on]), [['110', false], ['140', true]]);   // perigoso importado vem desligado
console.log('setup OK');
const d = require('../src/drivers');
const L = d.links({ gpuVendor: 'NVIDIA', gpu: 'RTX', cpuVendor: 'AMD', cpu: 'Ryzen', model: 'X' }, { maker: 'ASUSTeK COMPUTER INC.', product: 'TUF' }).map(x => x.key);
assert.deepStrictEqual(L, ['NVIDIA', 'AMDGPU', 'ASUS']);
assert(d.allowed('https://www.nvidia.com/Download/index.aspx') && !d.allowed('https://nvidia.com.evil.io/') && !d.allowed('http://www.nvidia.com/') && !d.allowed('javascript:alert(1)'));
console.log('drivers OK');
// backup: medicao com atalho nao seguido e orcamento de tempo
const fs = require('fs'), os = require('os'), path = require('path'), b = require('../src/backup');
(async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-')); fs.mkdirSync(path.join(d, 'a/b'), { recursive: true });
  fs.writeFileSync(path.join(d, 'x.bin'), Buffer.alloc(1000)); fs.writeFileSync(path.join(d, 'a/b/y.bin'), Buffer.alloc(500));
  try { fs.symlinkSync(d, path.join(d, 'a/loop'), 'junction'); } catch {}
  const r = await b.size(d); assert.strictEqual(r.bytes, 1500); assert.strictEqual(r.files, 2); assert(!r.partial);
  assert((await b.size(d, -1)).partial); fs.rmSync(d, { recursive: true, force: true });
  assert(b.spots({ LOCALAPPDATA: 'L', APPDATA: 'A' }).every(s => s.length === 4));
  console.log('backup OK');
})();
