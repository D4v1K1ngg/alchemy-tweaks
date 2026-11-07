// Roda o DISM /ScanHealth de verdade (somente leitura, varios minutos) pelo modulo e mostra o progresso real em porcentagem.
// Uso: node tools/test-winhealth-dism.js   (como administrador)
const w = require('../src/winhealth');
const t0 = Date.now(); let last = -1, n = 0;
w.verify('full', ev => {
  if (ev.type === 'progress') { n++; if (Math.floor(ev.pct) !== last) { last = Math.floor(ev.pct); console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${ev.label}: geral ${ev.pct}% · etapa ${ev.stagePct}%`); } }
  else console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${ev.type} ${ev.id} ${ev.status || ''} ${ev.text || ''}`);
}).then(r => { console.log('\nRESULTADO:', JSON.stringify(r.results.map(x => [x.id, x.status, x.seconds + 's']))); console.log('eventos de progresso:', n); process.exit(n > 0 ? 0 : 1); })
  .catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
