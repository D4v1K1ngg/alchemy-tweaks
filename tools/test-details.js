// Fichas dos ajustes: todos têm a sua, completas, coerentes com o catálogo, e chegam à IA.
const assert = require('assert');
const D = require('../src/tweak-details'), eng = require('../src/engine'), K = require('../src/consultant-knowledge'), C = require('../src/consultant-core');

(async () => {
  const all = D.all(), ids = eng.tweaks.map(t => t.id);
  assert.deepStrictEqual(ids.filter(id => !all[id]), [], 'ajustes sem ficha');
  assert.deepStrictEqual(Object.keys(all).filter(id => !eng.byId.has(id)), [], 'ficha de ajuste que não existe');
  for (const id of ids) for (const f of ['faz', 'bom', 'mal', 'quem']) assert(all[id][f] && all[id][f].length >= 8, `#${id} sem o campo ${f}`);
  // o que o catálogo marca como não recomendado a ficha não pode vender
  for (const t of eng.tweaks.filter(t => t.evidence === 'harmful')) assert(/NÃO RECOMENDADO|ningu[eé]m/i.test(all[t.id].quem), `#${t.id} (não recomendado): ${all[t.id].quem}`);
  // sem como desfazer, a ficha nunca promete volta
  for (const t of eng.tweaks.filter(t => D.undoOf(t) === 'none')) assert(/NÃO tem como desfazer/.test(D.text(t)), t.id);
  assert.strictEqual(D.parse('## 99\r\nFAZ: a\r\nBOM: b\r\nMAL: c\r\nPARA QUEM: d\r\n')['99'].quem, 'd');

  // na conversa: o citado pelo número vem com a ficha (inclusive repetido); o orçamento de texto é respeitado
  const x = await K.select(['o que o ajuste #28 e o #43 fazem?'], { games: [] }, eng.tweaks, null);
  for (const tag of ['T28', 'T43']) assert(/Ficha completa: O que faz: /.test(x.find(d => d.tag === tag).text), tag);
  assert(K.relevantFacts(['o que o ajuste #28 faz?'], [], x).every(f => !/Ficha completa/.test(f.text)));
  // "como aplico o que você falou?": o ajuste citado na resposta anterior volta, com o caminho certo na tela
  const follow = await K.select(['como aplicar o dns que voce falou ?'], { games: [] }, eng.tweaks, null, 'a gente pode aplicar o ajuste #147 aqui');
  assert(/Onde fica: menu Tweaks, categoria Rede; ligue o ajuste e clique em Aplicar na barra de baixo/.test(follow.find(d => d.tag === 'T147')?.text || ''));
  assert(!(await K.select(['como aplicar o dns que voce falou ?'], { games: [] }, eng.tweaks, null, 'ajuste #9999')).some(d => d.tag === 'T9999'));
  const many = await K.select(['#01 #02 #03 #05 #06 #07 #08 #09 #10'], { games: [] }, eng.tweaks, null);
  assert(many.filter(d => /Ficha completa/.test(d.text)).length <= 6);
  const report = { overall: 80, machine: { type: 'Desktop', cpu: 'x', gpu: 'y', ramGB: 16, sysMedia: 'SSD', build: 26000 }, findings: Array.from({ length: 50 }, (_, i) => ({ id: `f${i}`, sev: 'ok', title: 'Verificação', evidence: 'x'.repeat(80), area: 'perf' })) };
  const size = C.system(report, many).length;
  assert(size < 24000, `texto grande demais para o contexto: ${size}`);
  console.log('details OK', ids.length, 'fichas');
})().catch(e => { console.error(e); process.exit(1); });
