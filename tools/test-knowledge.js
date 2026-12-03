// Base técnica: artigos completos, ligados a achados que existem, sem conselho proibido, achados pela busca por palavras.
const assert = require('assert'), fs = require('fs'), path = require('path');
const K = require('../src/knowledge-base'), C = require('../src/consultant-core');
const Q = require('./kb-questions.json');

(async () => {
  const all = K.all();
  assert(all.length >= 100 && new Set(all.map(a => a.tag)).size === all.length, 'artigos repetidos ou faltando');
  const diag = ['diagnostics.js', 'audit.js'].map(f => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8')).join('');
  for (const a of all) {
    assert(/^N\d{2,3}$/.test(a.tag) && a.title && a.words.length >= 2, a.tag);
    assert(/Como corrigir: /.test(a.body), `${a.tag} sem como corrigir`);
    assert(a.body.length >= 150 && a.body.length <= 700, `${a.tag}: ${a.body.length} letras`);
    assert(!a.source || /^https:\/\/([\w-]+\.)*(microsoft\.com|intel\.com|amd\.com|nvidia\.com|steampowered\.com)\//.test(a.source), `${a.tag}: fonte fora dos sites oficiais`);
    for (const id of a.findings) assert(diag.includes(id) || id === 'perf.ram', `${a.tag}: achado ${id} não existe no diagnóstico`);
    // o que a rede de segurança do app alertaria não pode estar na base
    assert(!C.risky(a.body.replace(/O que não fazer: [\s\S]*$/, '')), `${a.tag}: instrução arriscada`);
  }
  let hit = 0; const miss = [];
  for (const [q, want] of Q) { const got = await K.select([q]); if (got.some(x => want.split('|').includes(x.tag))) hit++; else miss.push(`${q} -> ${got.map(x => x.tag)} (esperava ${want})`); }
  assert(hit / Q.length >= 0.85, `busca por palavras: ${hit}/${Q.length}\n${miss.join('\n')}`);
  for (const q of ['oi, tudo bem?', 'qual jogo você recomenda?', 'obrigado!', 'me conta uma piada', 'qual a capital da França?']) assert.strictEqual((await K.select([q])).length, 0, q);
  // no máximo 2 por pergunta; o citado pelo número entra; o diagnóstico puxa o artigo do problema numa pergunta geral
  assert((await K.select(['tela azul, disco cheio, sem som e ping alto'])).length === K.MAX);
  assert.strictEqual((await K.select(['explique o N38']))[0].tag, 'N38');
  assert((await K.select(['o que eu faço?'], [{ id: 'disk.health.0', sev: 'critical' }])).some(x => x.tag === 'N35'));
  assert((await K.select(['sem som'], [], async () => null)).some(x => x.tag === 'N51'));
  console.log(`knowledge OK ${all.length} artigos, busca por palavras ${hit}/${Q.length}`);
  if (miss.length) console.log(miss.join('\n'));
})().catch(e => { console.error(e.message || e); process.exit(1); });
