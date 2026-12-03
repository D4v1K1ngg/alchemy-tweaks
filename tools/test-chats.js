// Histórico das conversas: guarda, atualiza, apaga, limita e não devolve cartão sem resposta.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const H = require('../src/chats');
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'alchemy-chats-')), f = path.join(d, 'chats.json');
try {
  assert.deepStrictEqual(H.list(f), []);
  assert.strictEqual(H.save(f, { messages: [{ role: 'user', content: 'sem resposta ainda' }] }), null);
  const msgs = [{ role: 'user', content: 'Como  reduzir\ntravadas?' }, { role: 'assistant', content: 'Assim.', facts: [{ tag: 'C1', title: 'Captura', text: 'x'.repeat(900), extra: 1 }], proposals: [{ kind: 'apply', id: '140' }, { kind: 'diag', state: 'done' }], actions: [{ type: 'go' }], segredo: 'x' }];
  const id = H.save(f, { messages: msgs }, 1000);
  const c = H.get(f, id);
  assert.strictEqual(c.title, 'Como reduzir travadas?');
  assert.deepStrictEqual(c.messages[1].proposals.map(p => p.kind), ['diag']);   // o cartão sem resposta não volta
  assert(c.messages[1].facts[0].text.length === 600 && !('segredo' in c.messages[1]) && !('actions' in c.messages[1]) && c.messages[1].done);
  // atualizar a mesma conversa não cria outra
  assert.strictEqual(H.save(f, { id, messages: [...msgs, { role: 'user', content: 'e agora?' }, { role: 'assistant', content: 'Isso.' }] }, 2000), id);
  assert.deepStrictEqual(H.list(f).map(x => [x.id, x.count, x.at, x.updated]), [[id, 2, 1000, 2000]]);
  for (let i = 0; i < H.MAX_CHATS + 5; i++) H.save(f, { messages: msgs }, 3000 + i);
  assert.strictEqual(H.list(f).length, H.MAX_CHATS);
  assert(!H.get(f, id), 'as mais antigas saem primeiro');
  const one = H.list(f)[0].id;
  assert(!H.remove(f, one).some(x => x.id === one));
  assert.deepStrictEqual(H.clear(f), []);
  fs.writeFileSync(f, '{estragado'); assert.deepStrictEqual(H.list(f), []);
  console.log('chats OK');
} finally { fs.rmSync(d, { recursive: true, force: true }); }
