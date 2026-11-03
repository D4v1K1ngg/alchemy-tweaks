// Leituras reais (nada e escrito) + todos os blocos de escrita precisam parsear + entradas invalidas sao recusadas.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), { execFileSync } = require('child_process');
const h = require('../src/housekeeping'), engine = require('../src/engine');
(async () => {
  const m = await h.memStatus(); assert(m.total > 0, 'memStatus');
  const gb = x => (x / 2 ** 30).toFixed(1);
  console.log(`memoria: standby ${gb(m.standby)} GB · livre ${gb(m.free)} GB · modificada ${gb(m.modified)} GB · total ${gb(m.total)} GB`);
  const su = await h.startupList(); console.log(`inicializacao: ${su.length} item(ns): ${su.map(i => `${i.name}${i.disabled ? ' (desativado)' : ''}`).join(', ')}`);
  const ap = await h.bloatList(); console.log(`apps pre-instalados removiveis: ${ap.length}: ${ap.map(a => a.name).join(', ')}`);
  const hc = await h.health(); console.log('saude:\n' + hc.map(c => `  [${c.status}] ${c.title}: ${c.text}`).join('\n'));
  assert(hc.length >= 4, 'health');
  const items = [...h.memPurgeBlocks(), ...(su[0] ? [...h.startupBlocks(su[0].id, false), ...h.startupBlocks(su[0].id, true)] : []), ...(ap[0] ? h.bloatBlocks([ap[0].full]) : [])];
  const file = path.join(os.tmpdir(), 'alchemy-hk-check.ps1'); fs.writeFileSync(file, engine.buildBlocks(items), 'utf8');
  const err = execFileSync('powershell', ['-NoProfile', '-Command', `$e=$null;$t=$null;[void][System.Management.Automation.Language.Parser]::ParseFile('${file}',[ref]$t,[ref]$e);$e|%{"$($_.Extent.StartLineNumber): $($_.Message)"}`], { encoding: 'utf8' }).trim();
  assert.strictEqual(err, '', err); console.log(`parse OK (${items.length} blocos)`);
  assert.throws(() => h.startupBlocks('Run|Usuário|inexistente', false), /desconhecido/);
  assert.throws(() => h.bloatBlocks(['Fake.App_1.0_x64__abc']), /Nenhum app válido/);
  console.log('entradas invalidas recusadas');
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
