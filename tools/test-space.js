// Análise de espaço: só pastas de mentira. Confere somas, o que é "seu" e pode ir para a Lixeira, atalhos não
// seguidos e a limpeza segura (nunca fora das pastas da categoria).
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const S = require('../src/space');

// o que nunca pode ir para a Lixeira
for (const rel of ['Windows\\x.mp4', 'Program Files\\J\\video.mkv', 'ProgramData\\a.zip', 'pagefile.sys', 'hiberfil.sys', 'Users\\d\\AppData\\Local\\x.zip', 'SteamLibrary\\steamapps\\common\\J\\intro.mp4',
  'Jogos\\Epic Games\\J\\a.zip', 'Jogos\\MeuJogo\\data.pak', 'Jogos\\MeuJogo\\game.exe', 'VMs\\win.vhdx', 'Users\\d\\Downloads\\disco.vhdx', 'projeto\\node_modules\\x.zip', '$Recycle.Bin\\S-1\\a.mp4', 'Windows.old\\a.iso', 'dados\\banco.db'])
  assert(!S.canTrash(rel), rel);
for (const rel of ['Videos\\gravacao.mp4', 'Users\\d\\Downloads\\setup.exe', 'Users\\d\\Downloads\\qualquer.bin', 'isos\\win11.iso', 'backup\\fotos.zip']) assert(S.canTrash(rel), rel);
assert.strictEqual(S.zone('Windows\\System32'), 'sistema'); assert.strictEqual(S.zone('Users\\d\\AppData'), 'programa'); assert.strictEqual(S.zone('Filmes'), 'seu');

(async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'alchemy-space-')), outside = fs.mkdtempSync(path.join(os.tmpdir(), 'alchemy-fora-'));
  const file = (rel, size) => { const p = path.join(d, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.alloc(size)); return p; };
  try {
    file('Videos/2026/a.mp4', 5000); file('Videos/b.txt', 100); file('Jogos/x/data.pak', 3000); file('solto.zip', 2000);
    fs.writeFileSync(path.join(outside, 'grande.mp4'), Buffer.alloc(9000));
    try { fs.symlinkSync(outside, path.join(d, 'Videos', 'atalho'), 'junction'); } catch { /* sem permissão para criar atalho */ }
    const r = S.walk(d, { big: 1000 });
    // vídeo dentro de pasta de programa/jogo (há .dll na raiz dele) não é oferecido
    const g = fs.mkdtempSync(path.join(os.tmpdir(), 'alchemy-jogo-'));
    for (const [rel, n] of [['MeuJogo/engine.dll', 10], ['MeuJogo/Movies/intro.mp4', 4000], ['Filmes/ferias.mp4', 4000], ['Downloads/x/a.dll', 10], ['Downloads/x/video.mp4', 4000]]) { const p = path.join(g, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.alloc(n)); }
    const gm = S.walk(g, { big: 1000 }).big.map(f => [f.rel.split(String.fromCharCode(92)).join('/'), f.trash]).sort();
    fs.rmSync(g, { recursive: true, force: true });
    assert.deepStrictEqual(gm, [['Downloads/x/video.mp4', true], ['Filmes/ferias.mp4', true], ['MeuJogo/Movies/intro.mp4', false]]);
    assert(!S.canTrash(['Games', 'x', 'intro.mp4'].join(String.fromCharCode(92))) && !S.canTrash(['Jogos', 'a.mp4'].join(String.fromCharCode(92))));
    assert.strictEqual(r.bytes, 10100); assert.strictEqual(r.files, 4, 'atalho para fora não é seguido');
    assert.deepStrictEqual(r.folders.map(f => [f.rel, f.bytes]), [['Videos', 5100], ['Jogos', 3000]]);
    assert.deepStrictEqual(r.folders[0].children.map(c => c.rel), ['Videos\\2026']);
    assert.strictEqual(r.loose.bytes, 2000);
    assert.deepStrictEqual(r.big.map(f => [f.rel, f.trash]), [['Videos\\2026\\a.mp4', true], ['Jogos\\x\\data.pak', false], ['solto.zip', true]]);

    // o worker entrega o mesmo resultado
    const job = S.scan(d); const w = await job.promise; assert.strictEqual(w.bytes, 10100);

    // limpeza segura: só dentro das pastas da categoria e só o que está parado há mais de um dia
    const env = { LOCALAPPDATA: path.join(d, 'local'), TEMP: path.join(d, 'temp'), SystemRoot: path.join(d, 'win'), ProgramData: path.join(d, 'pd') };
    const old = new Date(Date.now() - 3 * 86400000);
    const cache = file('local/Google/Chrome/User Data/Default/Cache/f1', 3000000), cookies = file('local/Google/Chrome/User Data/Default/Network/Cookies', 500), fresh = file('temp/novo.tmp', 100), stale = file('temp/velho.tmp', 700);
    for (const p of [cache, cookies, stale]) fs.utimesSync(p, old, old);
    const birth = fs.statSync(stale).birthtimeMs;   // junk.js também olha a data de criação
    const later = Date.now() + 5 * 86400000;
    const root = path.parse(d).root, cats = S.safeCategories(env);
    assert(cats.some(c => c.id === 'browser' && c.dirs.every(x => /Cache|GPUCache/.test(x))));
    const junk = require('../src/junk');
    await junk.walk(cats.find(c => c.id === 'browser').dirs, { remove: true, now: later });
    await junk.walk([env.TEMP], { remove: true, now: Date.now() + 3600000 });
    assert(!fs.existsSync(cache) && fs.existsSync(cookies), 'o cache sai, os cookies ficam');
    assert(fs.existsSync(fresh), 'arquivo novo fica');
    assert(birth > 0);
    const measured = await S.measureSafe(root, { env });
    assert(measured.every(m => m.id !== 'recycle'));
    let emptied = null; await S.cleanSafe('recycle', root, { env, emptyRecycle: async x => { emptied = x; } }); assert.strictEqual(emptied, root);
    await assert.rejects(S.cleanSafe('inventada', root, { env }), /desconhecida/);
    const adv = S.advice(d, { 'pagefile.sys': 5 });
    assert.deepStrictEqual(adv.map(a => [a.title.split(' (')[0], a.bytes]), [['Arquivo de paginação', 5]]);
    // a IA: fatos e ordem saem do código; pasta desconhecida não ganha explicação inventada
    const ai = require('../src/space-ai'), bs = String.fromCharCode(92), G = 2 ** 30;
    const data = { letter: 'E', drive: { free: 2 * G, total: 48 * G }, safe: [{ id: 'temp', title: 'Arquivos temporários', bytes: G }, { id: 'recycle', title: 'Lixeira', bytes: 3 * G }, { id: 'errors', title: 'Relatórios', bytes: G }],
      big: [{ rel: ['backap', 'cel', 'v.mp4'].join(bs), size: 5 * G, mtime: Date.UTC(2020, 5, 1), kind: 'video', trash: true }, { rel: ['Jogos', 'x', 'd.pak'].join(bs), size: 9 * G, mtime: Date.now(), kind: 'outro', trash: false }],
      folders: [{ rel: 'Windows', zone: 'sistema', bytes: 20 * G, files: 10, children: [] }, { rel: 'backap', zone: 'seu', bytes: 6 * G, files: 3, children: [] }, { rel: 'Program Files', zone: 'sistema', bytes: 8 * G, files: 5, children: [] }], advice: [] };
    const f = ai.reportFacts(data);
    const at = s => f.indexOf(s);
    assert(at('1. Limpar o grupo') > 0 && at('2. Conferir e esvaziar a Lixeira') > at('1. Limpar') && at('3. Revisar') > 0 && at('4. Desinstalar') > 0, f);
    assert(/única cópia/.test(f) && /2020/.test(f) && /ganho seria de 4,0 GB: a unidade passaria a ter cerca de 6,0 GB livres/.test(f) && !/Relatórios/.test(f), f);
    assert(!/d\.pak/.test(f) && /O que é "Windows": o próprio Windows/.test(f) && !/O que é "backap"/.test(f));
    assert(/o app não apaga/.test(ai.folderFacts('Jogos', { folders: [{ rel: 'Jogos', zone: 'programa', bytes: 9 * G, files: 1, children: [] }], big: data.big })));
    assert.strictEqual(ai.folderFacts('nao existe', data), null);
    assert(!/Desinstalar/.test(ai.reportFacts({ ...data, folders: [{ rel: '$RECYCLE.BIN', zone: 'sistema', bytes: 5 * G, children: [] }, { rel: 'SteamLibrary', zone: 'programa', bytes: 1000, children: [] }] })), 'lixeira e pasta minúscula não viram passo');
    assert(/Não adivinhe pelo nome/.test(ai.messages('folder', 'x')[0].content));
    console.log('space OK');
  } finally { fs.rmSync(d, { recursive: true, force: true }); fs.rmSync(outside, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
