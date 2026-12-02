// O que a conversa pode oferecer para fazer (cartões Sim/Não): quem decide é o código, com limites.
const assert = require('assert');
const G = require('../src/consultant-guide'), eng = require('../src/engine'), { undoOf } = require('../src/tweak-details'), P = require('../src/pcinfo');

const of = (q, a, applied = {}, actions) => G.proposals(q, a, { tweaks: eng.tweaks, applied, undoOf, actions });
const kinds = l => l.map(p => `${p.kind}:${p.id || p.test || ''}`).join(',');
assert.strictEqual(kinds(of('o que recomenda?', 'Você pode aplicar o ajuste #140 na aba Tweaks.')), 'apply:140');
assert.strictEqual(kinds(of('o que recomenda?', 'Aplique o #87.')), 'view:87');   // sem volta: não aplica daqui
assert.strictEqual(kinds(of('o que recomenda?', 'Aplique o #114.')), 'apply:114');   // passou a ter volta
assert.strictEqual(kinds(of('aplica o ajuste 147 pra mim', 'Claro, confirme abaixo.')), 'apply:147');
assert.strictEqual(kinds(of('o que recomenda?', 'Veja o #147.', { 147: 1 })), '');          // já aplicado: não oferece de novo
assert.strictEqual(kinds(of('reverte o #147', 'Certo.', { 147: 1 })), 'revert:147');
// não recomendado, sem efeito, de alto risco, sem volta ou inexistente: nunca com um clique
const never = eng.tweaks.filter(t => t.evidence === 'harmful' || t.evidence === 'none' || t.risk === 'ALTO RISCO' || t.risk === 'EXPERIMENTAL' || undoOf(t) === 'none');
assert(never.length > 20);
for (const t of never) assert(of(`aplique o ajuste #${t.id}`, `Ajuste #${t.id}.`).every(p => p.kind === 'view' && !['harmful', 'none'].includes(t.evidence)), t.id);
assert.strictEqual(of('e ai', 'Os ajustes #114, #140, #141 e #143 ajudam.').length, 2);
assert.strictEqual(kinds(of('e ai', 'Depois vale fazer um novo diagnóstico.')), 'diag:');
assert.strictEqual(kinds(of('e ai', 'Quer fazer um teste de internet?')), 'test:net');
assert.strictEqual(kinds(of('faça um teste de internet', 'Posso testar.', {}, G.actions('faça um teste de internet'))), 'test:net');
assert.strictEqual(of('oi', 'Tudo bem! O diagnóstico mostrou nota 84.').length, 0);

// ficha do PC: texto montado só com o que veio, sem inventar
const s = P.text({ board: 'ASUS B650', bios: '3222', biosDate: '2025-03-04', os: 'Windows 11 Pro', build: '26300', uptimeH: 3, cpu: 'Ryzen', cores: 8, threads: 16,
  gpus: { name: 'NVIDIA GeForce RTX', driver: '32.0.15.6094', w: 2560, h: 1440, hz: 165 }, memory: [{ gb: 16, speed: 6000, maker: 'X', part: 'Y', slot: 'DIMM 1' }], events: [{ id: 41, at: '2026-12-01 10:00', code: '159', source: 'k' }] });
assert(/driver 560\.94/.test(s) && /2560x1440 a 165 Hz/.test(s) && /BugcheckCode 159, ou seja 0x9F/.test(s), s);
assert(/não registrou telas azuis/.test(P.text({ events: [] })) && P.text(null) === '');
assert(!/SerialNumber|UserName|IPAddress|MACAddress/i.test(P.SCRIPT), 'a ficha não pode ler dados que identificam');
console.log('actions OK');
