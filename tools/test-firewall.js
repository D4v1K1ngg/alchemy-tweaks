// Firewall/QoS: leitura real + validacao de entradas + todos os blocos de escrita precisam parsear (nada e gravado).
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert'), { execFileSync } = require('child_process');
const fw = require('../src/firewall'), engine = require('../src/engine');
(async () => {
  const st = await fw.status();
  console.log(`regras Alchemy_FW_*: ${st.fw.length} · politicas QoS Alchemy: ${st.qos.length} · jogos: ${Object.keys(st.games).join(', ')}`);
  for (const [g, p] of Object.entries(fw.GAMES)) { fw.ports(p.tcp, 'TCP'); fw.ports(p.udp, 'UDP'); }
  for (const bad of ['0', '70000', '10-5', 'abc', '80;calc']) assert.throws(() => fw.ports(bad, 'Portas'), /inválidas/, bad);
  assert.throws(() => fw.fwBlocks("x'; calc; '", '80', ''), /Nome inválido/);
  assert.throws(() => fw.fwBlocks('ok', '', ''), /ao menos uma porta/);
  assert.throws(() => fw.qosBlocks('ok', 'virus.bat'), /\.exe/);
  assert.throws(() => fw.qosBlocks('a/b', 'cs2.exe'), /Nome inválido/);
  console.log('validacoes OK (portas, nomes e executaveis rejeitam entradas ruins)');
  const items = [...fw.fwBlocks('CS2', fw.GAMES.CS2.tcp, fw.GAMES.CS2.udp), ...fw.fwRemoveBlocks(), ...fw.qosBlocks('CS2', fw.GAMES.CS2.exe), ...fw.qosRemoveBlocks()];
  const file = path.join(os.tmpdir(), 'alchemy-fw-check.ps1'); fs.writeFileSync(file, engine.buildBlocks(items), 'utf8');
  const err = execFileSync('powershell', ['-NoProfile', '-Command', `$e=$null;$t=$null;[void][System.Management.Automation.Language.Parser]::ParseFile('${file}',[ref]$t,[ref]$e);$e|%{"$($_.Extent.StartLineNumber): $($_.Message)"}`], { encoding: 'utf8' }).trim();
  assert.strictEqual(err, ''); console.log(`parse OK (${items.length} blocos)`);
})();
