// Atualizador: comparação de versões, leitura do latest.yml e conferência do download. Sem rede.
const assert = require('assert'), crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path');
const U = require('../src/updater'), pkg = require('../package.json'), notes = require('../data/novidades.json');

(async () => {
  assert(U.newer('5.12.0', '5.11.0') && U.newer('v5.11.1', '5.11.0') && U.newer('6.0.0', '5.99.99') && !U.newer('5.11.0', '5.11.0') && !U.newer('5.9.0', '5.11.0'));
  const bin = Buffer.from('instalador de mentira'), sha = crypto.createHash('sha512').update(bin).digest('base64');
  const yml = (v = '5.12.0', file = `AlchemyTweaks-Setup-${v}.exe`, size = bin.length, hash = sha) => `version: ${v}\nfiles:\n  - url: ${file}\n    sha512: ${hash}\n    size: ${size}\npath: ${file}\nsha512: ${hash}\nreleaseDate: '2026-11-30T00:00:00.000Z'\n`;
  assert.strictEqual(U.readYml(yml()).size, bin.length);
  for (const bad of ['', 'version: 5.12.0', yml('5.12.0', '..\\x.exe'), yml('5.12.0', 'outro.exe'), yml('5.12.0', 'AlchemyTweaks-Setup-5.11.0.exe'), yml('abc')]) assert.strictEqual(U.readYml(bad), null, bad);

  const server = (text, body = bin, status = 200) => async url => {
    if (url.endsWith('/latest/download/latest.yml')) return { status, ok: status === 200, text: async () => text };
    assert.strictEqual(url, `${U.BASE}/download/v5.12.0/AlchemyTweaks-Setup-5.12.0.exe`);
    return { status: 200, ok: true, headers: { get: () => String(body.length) }, body: (async function* () { yield body; })() };
  };
  const info = await U.check({ current: '5.11.0', fetcher: server(yml()) });
  assert(info.available && info.page.endsWith('/tag/v5.12.0'));
  assert(!(await U.check({ current: '5.12.0', fetcher: server(yml()) })).available);
  assert.strictEqual((await U.check({ current: '5.11.0', fetcher: server('', bin, 404) })).version, null);
  await assert.rejects(U.check({ current: '1.0.0', fetcher: server('', bin, 500) }), /HTTP 500/);
  await assert.rejects(U.check({ current: '1.0.0', fetcher: server('lixo') }), /latest\.yml/);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'up-')), steps = [];
  const file = await U.download(info, { dir, fetcher: server(yml()), emit: p => steps.push(p.pct) });
  assert(fs.readFileSync(file).equals(bin) && path.basename(file) === 'AlchemyTweaks-Setup-5.12.0.exe' && steps.at(-1) === 100);
  const before = fs.readdirSync(dir).length;
  await assert.rejects(U.download(info, { dir, fetcher: server(yml(), Buffer.from('curto')) }), /tamanho/);
  await assert.rejects(U.download(info, { dir, fetcher: server(yml(), Buffer.from('x'.repeat(bin.length))) }), /SHA-512/);
  assert.strictEqual(fs.readdirSync(dir).length, before, 'arquivo que não confere não é gravado');
  fs.rmSync(dir, { recursive: true, force: true });

  // novidades: a versão do package.json tem a sua entrada (o lançamento falha sem ela)
  const list = [{ versao: '5.12.0' }, { versao: '5.11.0' }, { versao: '5.10.0' }];
  assert.deepStrictEqual(U.notesBetween(list, '5.10.0', '5.12.0').map(n => n.versao), ['5.12.0', '5.11.0']);
  assert.deepStrictEqual(U.notesBetween(list, null, '5.11.0').map(n => n.versao), ['5.11.0']);
  assert(notes.some(n => n.versao === pkg.version && n.titulo && n.itens.length), `falta ${pkg.version} em data/novidades.json`);
  await assert.rejects(U.remoteNotes('../x'), /inválida/);
  assert.strictEqual(pkg.build.publish.repo, U.REPO.split('/')[1]);
  console.log('updater OK');
})().catch(e => { console.error(e); process.exit(1); });
