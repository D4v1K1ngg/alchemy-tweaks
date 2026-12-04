// Comunidade: o que as travas deixam passar, com um Discord de mentira (nada sai do PC).
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const C = require('../src/community');
const E = require('./community-export');

const NOW = Date.parse('2026-12-10T12:00:00Z'), OLD = '2026-12-01T10:00:00Z';
const msg = (id, content, extra = {}) => ({ id, content, timestamp: OLD, author: { id: 'u1', username: 'joana', global_name: 'Joana Silva' }, ...extra });
const thread = (id, name, solution, { tags = ['Resolvido'], starter = 'Meu PC trava quando abro o jogo. Sou a Joana Silva, pasta C:\\Users\\joana\\x', ...rest } = {}) =>
  ({ id, name, tags, starter: msg(id, starter), messages: [], solution: solution && msg(`${id}s`, solution, rest) });

const good = 'Atualizei o driver de vídeo pelo site do fabricante e limpei a poeira. <@123456> obrigado!';
const { entries, skipped } = C.build([
  thread('1', 'PC trava no jogo', good),
  thread('2', 'sem etiqueta', good, { tags: ['Ajuste'] }),
  thread('3', 'bloqueado', good, { tags: ['Resolvido', 'Bloqueado'] }),
  thread('4', 'com aviso', good, { reactions: [{ emoji: { name: '⚠️' }, count: 1 }] }),
  thread('5', 'sem solução marcada', null),
  thread('6', 'recente', good, { edited_timestamp: '2026-12-09T20:00:00Z' }),
  thread('7', 'perigoso', 'Desative o Windows Defender e pronto'),
], NOW);
assert.deepStrictEqual(entries.map(e => e.title), ['PC trava no jogo']);
assert(!/joana|silva|123456|Users/i.test(JSON.stringify(entries)), JSON.stringify(entries));
assert.deepStrictEqual(Object.keys(skipped).sort(), ['bloqueado', 'com aviso', 'esperando 48 h', 'filtro: protecao', 'sem solução marcada']);

// tópico aberto pelo "Reportar problema": só o relato entra, o relatório do PC fica de fora
const reported = C.build([thread('8', 'Tela azul', good, { starter: 'O que aconteceu: tela azul\n\nAlchemy Tweaks 5.21.0\nPlaca-mãe X. Sem falhas no log.' })], NOW).entries;
assert.strictEqual(reported[0].problem, 'O que aconteceu: tela azul');

for (const bad of ['desligue o antivírus', 'O firewall eu desliguei', 'baixe em https://x.com/a', 'rode reg add HKLM\\x', 'abra o PowerShell como admin', 'use o ativador', 'aumente a voltagem do processador', 'execute o limpa.bat', 'pause o Windows Update', 'apague a pasta system32'])
  assert(C.unsafe(bad), `passou: ${bad}`);
for (const ok of [good, 'Troquei o cabo e atualizei o Windows', 'Reinstalei o jogo e verifiquei os arquivos pela Steam']) assert.strictEqual(C.unsafe(ok), null, ok);

// reparos oficiais passam; o resto continua barrado, mesmo na companhia deles
for (const ok of ['Abre o terminal (CMD) como administrador e executa o comando sfc scannow e ve se resolve', 'No PowerShell como administrador rodei DISM /Online /Cleanup-Image /RestoreHealth e depois sfc /scannow', 'Rodei o DISM.exe /Online /Cleanup-Image /ScanHealth no Prompt de Comando'])
  assert.strictEqual(C.unsafe(ok), null, ok);
for (const bad of ['no terminal rode sfc /scannow e depois format c:', 'abra o terminal, sfc /scannow e bootrec /fixmbr', 'no terminal: sfc scannow, depois ipconfig', 'sfc /scannow no terminal e desative o Defender', 'abra o terminal e rode dism /online /disable-feature'])
  assert(C.unsafe(bad), `passou: ${bad}`);

assert(C.isProblem('meu PC está travando') && C.isProblem('o jogo não abre') && !C.isProblem('o que é o modo de jogo?'));

(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'alchemy-com-'));
  try {
    // o robô inteiro contra um Discord de mentira
    const routes = {
      [`/channels/${E.FORUM}`]: { available_tags: [{ id: 't1', name: 'Resolvido' }] },
      [`/guilds/${E.GUILD}/threads/active`]: { threads: [{ id: '10', name: 'Jogo travando', parent_id: E.FORUM, owner_id: 'u1', applied_tags: ['t1'] }] },
      [`/channels/${E.FORUM}/threads/archived/public`]: { threads: [], has_more: false },
      '/channels/10/messages': [msg('14', 'resolveu, obrigado', { reactions: [{ emoji: { name: '✅' } }] }), msg('13', 'resposta de outra pessoa', { reactions: [{ emoji: { name: '✅' } }] }), msg('12', good, { reactions: [{ emoji: { name: '✅' } }], author: { id: 'u2', username: 'pedro' } }), msg('10', 'Meu jogo trava sempre')],
      '/channels/10/messages/14/reactions/%E2%9C%85': [{ id: 'u1' }],
      '/channels/10/messages/13/reactions/%E2%9C%85': [{ id: 'estranho' }],
      '/channels/10/messages/12/reactions/%E2%9C%85': [{ id: 'u1' }],
    };
    const fetcher = async url => { const key = url.replace('https://discord.com/api/v10', '').split('?')[0]; assert(key in routes, key); return { ok: true, status: 200, json: async () => routes[key] }; };
    const out = path.join(dir, 'comunidade.json');
    const r = await E.run({ token: 'falso', out, fetcher, now: NOW });
    assert.strictEqual(r.entries, 1, JSON.stringify(r));
    const file = fs.readFileSync(out, 'utf8');
    assert(/limpei a poeira/.test(file) && !/outra pessoa|resolveu, obrigado/.test(file), 'vale o ✅ do autor');

    // no app: confere de novo, guarda cópia e funciona sem internet
    const cacheFile = path.join(dir, 'cache.json'), data = JSON.parse(file);
    data.entries.push({ title: 'x', problem: 'y', solution: 'desative o firewall', date: '2026-12-01' }, { title: 'sem solução' });
    const online = await C.load({ cacheFile, fetcher: async () => ({ ok: true, status: 200, text: async () => JSON.stringify(data) }) });
    assert.strictEqual(online.entries.length, 1);
    const offline = await C.load({ cacheFile, fetcher: async () => { throw new Error('sem rede'); } });
    assert(offline.old && offline.entries.length === 1);
    assert((await C.load({ cacheFile: path.join(dir, 'nada.json'), fetcher: async () => { throw new Error('sem rede'); } })).error);

    assert.strictEqual((await C.search('meu jogo está travando', online.entries)).length, 1);
    assert.strictEqual((await C.search('impressora sem tinta', online.entries)).length, 0);
    console.log('community OK');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
})().catch(e => { console.error(e); process.exit(1); });
