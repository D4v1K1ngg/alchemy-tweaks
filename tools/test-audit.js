// Auditorias: parsers com amostras (pt-BR e en), regras de achados e leituras reais SOMENTE LEITURA.
// Uso: node tools/test-audit.js            (rapido: nada pesado)
//      node tools/test-audit.js --winhealth (tambem roda de verdade DISM CheckHealth, em ~30 s)
const assert = require('assert');
const a = require('../src/audit'), w = require('../src/winhealth');

// ---- powercfg ----
assert.deepStrictEqual(a.parseIndexes('Possible Setting Index: 000\n  Current AC Power Setting Index: 0x00000064\n  Current DC Power Setting Index: 0x00000032'), { ac: 100, dc: 50 });
assert.deepStrictEqual(a.parseIndexes('    Índice de Configuração de Energia CA Atual: 0x0000000a\n    Índice de Configuração de Energia CC Atual: 0x00000000'), { ac: 10, dc: 0 });
assert.strictEqual(a.parseIndexes('sem valores'), null);
const reqs = a.parseRequests('DISPLAY:\nNone.\n\nSYSTEM:\n[PROCESS] \\Device\\HarddiskVolume3\\Program Files\\Mozilla Firefox\\firefox.exe\nAudio stream in use\n\nEXECUTION:\n[DRIVER] Realtek HD Audio\n');
assert.deepStrictEqual(reqs.map(r => [r.section, r.kind, r.who]), [['SYSTEM', 'PROCESS', 'firefox.exe'], ['EXECUTION', 'DRIVER', 'Realtek HD Audio']]);
const pf = (values, extra = {}, mach = {}) => a.powerFindings({ active: { name: 'Equilibrado' }, values, requests: [], timers: 'Nenhum.', ...extra }, mach);
assert(pf({ procMax: { ac: 80, dc: 80 } }).some(x => x.id === 'pwr.procmax' && x.sev === 'warn'), 'CPU limitada a 80%');
assert(pf({ procMax: { ac: 100, dc: 100 }, boost: { ac: 0, dc: 0 } }).some(x => x.id === 'pwr.boost'), 'boost desativado');
assert(pf({ usb: { ac: 1, dc: 1 } }).some(x => x.id === 'pwr.usb' && x.fix.id === '144'), 'USB no desktop');
assert(!pf({ usb: { ac: 1, dc: 1 } }, {}, { laptop: true }).some(x => x.id === 'pwr.usb'), 'USB em notebook nao e problema');
assert(pf({ procMax: { ac: 100, dc: 100 }, boost: { ac: 2, dc: 2 } }).some(x => x.id === 'pwr.plan' && x.sev === 'ok'), 'plano saudavel');
assert(!pf({ procMax: { ac: 100, dc: 100 } }).some(x => x.sev === 'warn'), 'Equilibrado normal nao gera alerta');
assert(pf({}, { requests: reqs }).some(x => x.id === 'pwr.requests'));

// ---- memoria ----
const base = { faults: 5, committed: 8 * 2 ** 30, limit: 40 * 2 ** 30, avail: 20 * 2 ** 30, comp: 0, sticks: [{ cap: 16 * 2 ** 30, speed: 6000 }, { cap: 16 * 2 ** 30, speed: 6000 }], pf: [{ size: 4096, use: 100, peak: 900 }] };
const mf = (o, m) => a.memoryFindings({ ...base, ...o }, m);
assert(mf({}).every(x => x.sev === 'ok'), 'memoria saudavel: ' + mf({}).map(x => x.id + ':' + x.sev));
assert(mf({ sticks: [{ cap: 16 * 2 ** 30, speed: 6000 }] }).find(x => x.id === 'mem.channels').sev === 'warn', 'canal unico em desktop');
assert(mf({ sticks: [{ cap: 16 * 2 ** 30, speed: 6000 }] }, { laptop: true }).find(x => x.id === 'mem.channels').sev === 'info', 'um modulo em notebook so informa');
assert(mf({ committed: 38 * 2 ** 30 }).find(x => x.id === 'mem.commit').sev === 'critical');
assert(mf({ faults: 500, avail: 1 * 2 ** 30 }).find(x => x.id === 'mem.faults').sev === 'warn');
assert(mf({ faults: 500 }).find(x => x.id === 'mem.faults').sev === 'info', 'com memoria sobrando nao e falta de RAM');
assert(mf({ pf: [] }).find(x => x.id === 'mem.pagefile').fix.id === '114');
assert(mf({ comp: 3 * 2 ** 30 }).some(x => x.id === 'mem.compress'));

// ---- PCIe / GPU ----
const csv = 'NVIDIA GeForce RTX 3060 Ti, 560.94, 1, 4, 16, 16, 2, 8192, 225.00, 225.00';
const bar = 'GPU 0\n    BAR1 Memory Usage\n        Total                             : 256 MiB\n        Used                              : 2 MiB';
const r1 = a.parseGpuLink(csv, bar);
assert.strictEqual(r1.genCur, 1); assert.strictEqual(r1.wMax, 16); assert.strictEqual(r1.bar1, 256);
let g = a.gpuLinkFindings(r1);
assert.strictEqual(g.find(x => x.id === 'hw.pcie').sev, 'info', 'Gen1 em repouso e normal'); assert(g.some(x => x.id === 'hw.rebar' && x.sev === 'info'));
g = a.gpuLinkFindings({ ...r1, util: 95 }); assert.strictEqual(g.find(x => x.id === 'hw.pcie').sev, 'warn', 'link reduzido sob carga e problema');
g = a.gpuLinkFindings({ ...r1, genCur: 4, bar1: 8192 }); assert.strictEqual(g.find(x => x.id === 'hw.pcie').sev, 'ok'); assert.strictEqual(g.find(x => x.id === 'hw.rebar').sev, 'ok');
assert.strictEqual(a.parseGpuLink('lixo', ''), null);

// ---- servicos ----
const sv = a.servicesFindings({ svc: [{ name: 'A', mem: 50 * 2 ** 20 }, { name: 'B', mem: 0 }], fail: ['Foo', 'Foo', 'Foo', 'Bar'], tasks: ['Updater'] });
assert(sv.find(x => x.id === 'svc.failures').sev === 'warn' && /Foo \(3×\)/.test(sv.find(x => x.id === 'svc.failures').evidence));
assert(sv.some(x => x.id === 'svc.third') && sv.some(x => x.id === 'svc.tasks'));
assert.strictEqual(a.servicesFindings({ svc: [], fail: ['X'], tasks: [] }).find(x => x.id === 'svc.failures').sev, 'ok');

// ---- saude do Windows: interpretacao ----
assert.strictEqual(w.interpretDism('Healthy').status, 'ok'); assert.strictEqual(w.interpretDism('Repairable').status, 'warn'); assert.strictEqual(w.interpretDism('NonRepairable').status, 'critical'); assert.strictEqual(w.interpretDism('???').status, 'unknown');
assert.strictEqual(w.interpretSfc('A Proteção de Recursos do Windows não encontrou nenhuma violação de integridade.').status, 'ok');
assert.strictEqual(w.interpretSfc('Windows Resource Protection did not find any integrity violations.').status, 'ok');
assert.strictEqual(w.interpretSfc('A Proteção de Recursos do Windows encontrou violações de integridade').status, 'warn');
assert.strictEqual(w.interpretSfc('Windows Resource Protection found integrity violations').status, 'warn');
assert.strictEqual(w.interpretSfc('Há um reparo do sistema pendente. Reinicie o computador').status, 'unknown');
assert.strictEqual(w.interpretChkdsk(0, '').status, 'ok'); assert.strictEqual(w.interpretChkdsk(1, '').status, 'warn'); assert.strictEqual(w.interpretChkdsk(3, 'O volume está bloqueado').status, 'unknown');
assert.strictEqual(w.decode(Buffer.from('ok\r\n', 'utf16le')), 'ok\r\n', 'decodifica UTF-16');
assert.strictEqual(w.lastPct('[==========================100.0%==========================]'), 100); assert.strictEqual(w.lastPct('[===  45,3%  ===]\r[====  62.0%  ====]'), 62);
assert.strictEqual(w.lastPct('Verificação 23% concluída.'), 23); assert.strictEqual(w.lastPct('sem numero'), null); assert.strictEqual(w.lastPct('prob 250% impossivel'), null);
assert(/ISO oficial/.test(w.explainDismError('Erro: 0x800f0915').text) && w.explainDismError('Error: 0x800f081f').code === '0x800f081f');
assert(/dism\.log/.test(w.explainDismError('falha 0x80041234').text) && /dism\.log/.test(w.explainDismError('sem codigo').text));
assert.strictEqual(w.decodeOem(Buffer.from([0x82, 0x87, 0xc6, 0xa0])), 'éçãá');
console.log('parsers e regras OK');

(async () => {
  const t = Date.now();
  const mach = { laptop: false };
  const [p, m, gl, sv2] = await Promise.all([a.powerAudit(mach), a.memoryAudit(mach), a.gpuLinkAudit(), a.servicesAudit()]);
  const show = (n, l) => console.log(`${n} (${l.length}):\n` + l.map(x => `  [${x.sev.padEnd(8)}] ${x.title} — ${String(x.evidence).slice(0, 120)}`).join('\n'));
  show('energia', p); show('memoria', m); show('pcie/gpu', gl); show('servicos', sv2);
  console.log(`${((Date.now() - t) / 1000).toFixed(1)} s`);
  assert(m.length >= 4, 'memoria deveria ter varios achados'); assert(m.some(x => x.id === 'mem.commit'));
  assert(sv2.some(x => x.id === 'svc.failures'), 'servicos');
  for (const x of [...p, ...m, ...gl, ...sv2]) assert(x.id && x.area && ['ok', 'info', 'warn', 'critical'].includes(x.sev) && x.title && x.evidence, 'achado invalido ' + JSON.stringify(x));
  if (process.argv.includes('--winhealth')) {
    const ev = []; const r = await w.verify('quick', e => ev.push(e.type + ':' + e.id));
    console.log('DISM CheckHealth real:', JSON.stringify(r.results.map(x => [x.id, x.status, x.seconds + 's', x.text.slice(0, 60)])), ev.join(','));
    assert.strictEqual(r.results.length, 1);
  }
  console.log('OK');
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
