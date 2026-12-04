// Duplicados: só pastas de mentira. Confere o que entra na comparação e que nunca se apaga a última cópia.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto');
const D = require('../src/space-dupes');

(async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'alchemy-dup-'));
  const file = (rel, content) => { const p = path.join(d, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, content); return p; };
  const bs = String.fromCharCode(92), rel = f => f.rel.split(bs).join('/');
  try {
    const foto = crypto.randomBytes(2 * 1024 * 1024), outra = Buffer.from(foto);
    outra[1024 * 1024] ^= 1;   // mesmo tamanho e mesmas pontas, um byte diferente no meio
    const original = file('Fotos/a.jpg', foto);
    fs.utimesSync(original, new Date(2019, 0, 1), new Date(2019, 0, 1));
    file('backup/cel/a (1).jpg', foto); file('backup/quase.jpg', outra); file('pequeno/a.jpg', foto.subarray(0, 1000)); file('pequeno/b.jpg', foto.subarray(0, 1000));
    // nada disso entra: pasta de programa, de projeto, OneDrive, jogos, outro tipo de arquivo
    file('Programa/x.dll', 'x'); file('Programa/skins/a.jpg', foto); file('site/package.json', '{}'); file('site/img/a.jpg', foto);
    file('OneDrive/a.jpg', foto); file('Games/j/a.jpg', foto); file('dados/a.bin', foto); file('dados/b.bin', foto);
    try { fs.linkSync(original, path.join(d, 'Fotos', 'ligacao.jpg')); } catch { /* sistema sem ligação física */ }
    const r = D.find(d);
    assert.strictEqual(r.groups.length, 1, JSON.stringify(r.groups.map(g => g.files.map(rel))));
    const g = r.groups[0], names = g.files.map(rel);
    assert.strictEqual(g.files.length, 2, names.join());
    assert(/^Fotos\//.test(names[0]) && names[1] === 'backup/cel/a (1).jpg', 'a mais antiga vem primeiro');
    assert.strictEqual(r.wasted, foto.length);

    // pelo worker, com avisos de progresso no meio (um aviso de "feito" já foi confundido com o resultado)
    for (let i = 0; i < 6; i++) { const big = crypto.randomBytes(40 * 1024 * 1024); file(`videos/${i}.mp4`, big); file(`videos/copia/${i}.mp4`, big); }
    const seen = [], w = await D.scan(d, p => seen.push(p)).promise;
    assert.strictEqual(w.groups.length, 7, JSON.stringify(seen.slice(0, 3)));
    fs.rmSync(path.join(d, 'videos'), { recursive: true, force: true });

    // todas marcadas: bloqueado; uma marcada: pode, e só enquanto a outra continuar igual
    assert.deepStrictEqual(D.choose(r.groups, g.files.map(f => f.id)), { ok: [], blocked: 1 });
    const { ok, blocked } = D.choose(r.groups, [g.files[1].id]);
    assert(blocked === 0 && ok.length === 1 && D.stillSafe(d, ok[0]));
    fs.appendFileSync(path.join(d, ...ok[0].keep[0].rel.split(bs)), 'mudou');
    assert(!D.stillSafe(d, ok[0]), 'se a cópia que fica mudou, não apaga a outra');
    console.log('dupes OK');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
