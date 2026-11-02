// Teste ponta a ponta do motor com um tweak reversivel (31 = MenuShowDelay). Uso: node tools/t31.js
const { execFileSync } = require('child_process');
const e = require('../src/engine');
const rd = () => execFileSync('powershell', ['-NoProfile', '-Command', '(Get-ItemProperty "HKCU:\\Control Panel\\Desktop").MenuShowDelay'], { encoding: 'utf8' }).trim();
(async () => {
  const before = rd();
  console.log('antes     ', before);
  console.log(JSON.stringify(await e.run(['31'], 'apply', ev => ev.type !== 'result' && console.log(ev.msg))));
  console.log('apos apply', rd());
  console.log(JSON.stringify(await e.run(['31'], 'remove', () => {})));
  const after = rd();
  console.log('apos remov', after);
  process.exit(after === before ? 0 : 1);
})();
