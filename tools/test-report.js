// Relatório de problema: nada pessoal passa, e o texto cabe numa mensagem do Discord.
const assert = require('assert');
const R = require('../src/report');
const names = ['joana', 'PC-DA-SALA', 'Jo Silva'];

const dirty = [
  'Falha em C:\\Users\\joana\\Documentos pessoais\\imposto 2025.pdf',
  'caminho "D:/Fotos da familia/a.jpg" e \\\\servidor\\casa\\b.txt',
  'joana@exemplo.com.br no PC-DA-SALA, Jo Silva, SID S-1-5-21-111-222-333-1001',
  'IP 192.168.0.15, fe80::1ff:fe23:4567:890a, MAC AA-BB-CC-11-22-33',
].join('\n');
const clean = R.sanitize(dirty, names);
for (const leak of ['joana', 'imposto', 'familia', 'servidor', 'exemplo.com', 'PC-DA-SALA', 'Silva', '111-222', '192.168', 'fe80', 'BB-CC']) assert(!clean.toLowerCase().includes(leak.toLowerCase()), `vazou ${leak}: ${clean}`);

// o que ajuda a resolver continua lá
const keep = 'HKLM:\\SOFTWARE\\Policies [2026-12-04 12:30:45] versão 5.21.0 driver 566.36 build 10.0.26300';
assert.strictEqual(R.sanitize(keep, names), keep);

const line = (level, msg) => `[2026-12-04 12:00:00] [${level}] ${msg}`;
const text = R.build({
  version: '5.21.0', hardware: 'Windows 11. ' + 'x'.repeat(2000), names,
  logs: [[line('ERROR', 'Falha em 130 Barra: Acesso negado'), line('WARN', 'Espaço: Fotos\\segredo.jpg ficou: em uso')],
    [line('OK', 'Espaço: enviado para a Lixeira: C:\\x\\segredo.mp4'), ...Array.from({ length: 40 }, (_, i) => line('INFO', `passo ${i} ` + 'y'.repeat(300)))]],
});
assert(text.length <= R.LIMIT, String(text.length));
assert(/Alchemy Tweaks 5\.21\.0/.test(text) && /Acesso negado/.test(text) && /passo 39/.test(text) && !/segredo/.test(text), text);
assert(/Sem falhas no log/.test(R.build({ version: '1', logs: [] })));
console.log('report OK');
