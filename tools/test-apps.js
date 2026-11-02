// Testa o parser do winget (amostra pt-BR) e faz um scan real (somente leitura). Uso: node tools/test-apps.js
const assert = require('assert');
const apps = require('../src/apps');

const sample = ['-', '\\', 'Nome                 Id                         Versão   Disponível  Origem',
  '---------------------------------------------------------------------------',
  'Git                  Git.Git                    2.44.0   2.47.1      winget',
  'Visual Studio Code   Microsoft.VisualStudioCode 1.90.0   1.95.0      winget',
  '2 atualizações disponíveis.'].join('\n');
const p = apps.parse(sample);
assert.deepStrictEqual(p.map(x => x.id), ['Git.Git', 'Microsoft.VisualStudioCode']);
assert.strictEqual(p[1].name, 'Visual Studio Code'); assert.strictEqual(p[0].available, '2.47.1');
console.log('parser OK');

apps.scan().then(r => {
  console.log(r.error || `winget ${r.version}: ${r.packages.length} atualização(ões)`);
  console.log(r.packages.slice(0, 5).map(x => `${x.name} | ${x.id} | ${x.version} -> ${x.available}`).join('\n'));
});
