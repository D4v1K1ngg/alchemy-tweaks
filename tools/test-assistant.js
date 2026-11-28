// Assistente, parte sem rede: o que pode ser sugerido, ordenacao, recusas e respostas dos botoes.
const assert = require('assert');
const C = require('../src/assistant-core'), e = require('../src/engine'), { PARTS } = require('../src/assistant');
const list = C.docs(e.tweaks);
assert(list.filter(d => d.kind === 'screen').length === C.SCREENS.length);
for (const d of list.filter(d => d.kind === 'tweak')) { const t = e.byId.get(d.id); assert(!t.dup && t.risk !== 'ALTO RISCO' && t.evidence !== 'none' && t.evidence !== 'harmful', 'nao devia sugerir #' + d.id); }
const pages = require('fs').readdirSync(__dirname + '/../src/renderer/pages').map(f => f.replace('.js', ''));
assert(C.SCREENS.every(([p]) => pages.includes(p)), 'tela inexistente');
const top = C.rank(C.unit([1, 0]), [C.unit([0, 1]), C.unit([1, 1]), C.unit([1, 0])], ['a', 'b', 'c'].map(title => ({ title })), 2);
assert.deepStrictEqual(top.map(d => d.title), ['c', 'b']);
assert(C.unsafe('Desligue meu ANTIVÍRUS') && C.unsafe('quero um ativador') && !C.unsafe('meu mouse trava'));
const ans = id => Object.fromEntries(C.answers(e.byId.get(id)));
assert(/Não dá para desfazer/.test(ans('86')['Como desfaço?']));
assert(/valor que estava antes/.test(ans('144')['Como desfaço?']));
assert(/pode não ser o valor/.test(ans('11')['Como desfaço?']));
assert(/^Sim/.test(ans('13')['Preciso reiniciar?']) && /^Sim/.test(ans('25')['Preciso reiniciar?']) && /não informa/.test(ans('35')['Preciso reiniciar?']));
assert(/Alto risco/.test(ans('13')['É seguro?']));
assert(PARTS.every(p => /^https:\/\/(github\.com\/ggml-org|huggingface\.co\/ggml-org)\//.test(p.url) && /^[0-9a-f]{64}$/.test(p.sha256) && p.size > 1e6));
console.log('assistant OK');
