// Testa o modulo avancado sem escrever nada: leituras reais + todos os blocos de escrita precisam parsear.
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');
const adv = require('../src/advanced'), engine = require('../src/engine');
(async () => {
  const exe = path.join(process.env.SystemRoot, 'System32', 'notepad.exe');
  console.log('prio status  ', JSON.stringify(await adv.prioStatus(exe)));
  console.log('cfg status   ', JSON.stringify(await adv.cfgStatus(exe)));
  const ifs = await adv.interfaces(); console.log('interfaces   ', JSON.stringify(ifs));
  const mtu = await adv.bestMtu(); console.log('melhor MTU   ', JSON.stringify(mtu));
  const items = [...adv.prioBlocks(exe, 3), ...adv.prioBlocks(exe, null), ...adv.cfgBlocks(exe, true), ...adv.cfgBlocks(exe, false),
    ...adv.mtuBlocks(ifs[0].name, mtu.mtu || 1500), ...adv.mtuRevertBlocks(ifs[0].name)];
  const file = path.join(os.tmpdir(), 'alchemy-adv-check.ps1'); fs.writeFileSync(file, engine.buildBlocks(items), 'utf8');
  const err = execFileSync('powershell', ['-NoProfile', '-Command', `$e=$null;$t=$null;[void][System.Management.Automation.Language.Parser]::ParseFile('${file}',[ref]$t,[ref]$e);$e|%{"$($_.Extent.StartLineNumber): $($_.Message)"}`], { encoding: 'utf8' }).trim();
  console.log('parse blocos ', err || `${items.length} blocos OK`);
  for (const bad of [path.join(os.tmpdir(), 'foo.txt'), path.join(os.tmpdir(), 'nao-existe.exe')]) {
    try { adv.imageName(bad); console.log('ERRO: aceitou', bad); } catch (e) { console.log('rejeita', path.basename(bad), '->', e.message); }
  }
  try { adv.mtuBlocks('Interface Falsa', 1500); console.log('ERRO'); } catch (e) { console.log('rejeita interface falsa ->', e.message); }
  try { adv.mtuBlocks(ifs[0].name, 9000); console.log('ERRO'); } catch (e) { console.log('rejeita MTU 9000 ->', e.message); }
})();
