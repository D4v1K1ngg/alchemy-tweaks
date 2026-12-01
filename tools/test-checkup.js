// Check-up: plano, limpeza (só em pastas falsas), execução e desfazer com motores falsos. Nada toca no Windows.
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
const C = require('../src/checkup'), junk = require('../src/junk'), eng = require('../src/engine'), { recommend } = require('../src/recommend');

(async () => {
  // ---- plano com o catálogo de verdade ----
  const F = (id, sev, fix) => ({ id, sev, title: id, evidence: `evidência ${id}`, fix });
  const findings = [F('perf.gamemode', 'warn', { type: 'tweak', id: '140' }), F('win.image', 'warn'), F('sec.uac', 'warn', { type: 'manual', text: 'Religue o UAC.' }), F('disk.free.E', 'critical', { type: 'open', uri: 'ms-settings:storagesense' }), F('stab.crash', 'ok')];
  const machine = { laptop: false, ramGB: 32, gpuVendor: 'NVIDIA', build: 26000, sysMedia: 'SSD' };
  const report = { at: '2026-01-01', overall: 80, findings, recommendation: recommend(machine, findings) };
  const p = C.plan({ report, applied: { 141: 1 }, tweaks: eng.tweaks,
    startup: [{ id: 'Run|Usuário|X', name: 'X', cmd: 'x.exe', disabled: false }, { id: 'Run|Usuário|Y', name: 'Y', disabled: true }],
    bloat: [{ name: 'Microsoft.BingNews', full: 'Microsoft.BingNews_1' }], apps: [{ id: 'A.B', name: 'AB', version: '1', available: '2' }],
    junk: [{ id: 'temp', title: 'Temporários', why: 'x', files: 3, bytes: 50 * 2 ** 20 }, { id: 'errors', title: 'Erros', why: 'x', files: 1, bytes: 1000 }], advice: ['Disco cheio.', 'Disco cheio.'] });
  const checked = p.items.filter(i => i.checked);
  assert(checked.length > 0, 'algo seguro vem marcado');
  for (const i of checked) { const t = eng.byId.get(i.ref); assert(i.kind === 'tweak' && C.SAFE.has(i.ref) && t.risk === 'BAIXO RISCO' && i.undo !== 'none' && t.evidence !== 'harmful', i.key); }
  for (const id of C.SAFE) { const t = eng.byId.get(id); assert(t && t.risk === 'BAIXO RISCO' && t.evidence === 'real' && C.undoOf(t) !== 'none', `seguro ${id}`); }
  assert(!p.items.some(i => i.ref === '141'), 'o que já foi aplicado não volta');
  assert(p.items.every(i => i.kind !== 'tweak' || !['Aparência', 'Limpeza'].includes(eng.byId.get(i.ref).cat)));
  assert.deepStrictEqual(p.items.filter(i => i.kind !== 'tweak').map(i => i.key), ['clean:temp', 'startup:Run|Usuário|X', 'appx:Microsoft.BingNews_1', 'app:A.B', 'repair:image', 'repair:files']);
  assert(p.items.filter(i => i.kind !== 'tweak').every(i => !i.checked));
  assert.deepStrictEqual(p.manual.map(m => m.title), ['disk.free.E', 'sec.uac', 'Jogos']);

  // ---- texto da IA: a ordem e os números vêm do código ----
  const ai = require('../src/checkup-ai');
  const shown = { score: 80, items: p.items, manual: p.manual, failed: [{ label: 'Atualizações de programas' }] };
  const order = ai.priorities(shown);
  assert(/^disk\.free\.E \(crítico/.test(order[0]) && /Reparar o Windows/.test(order[1]) && /^sec\.uac/.test(order[2]) && /recomendados/.test(order[3]), order.join(' | '));
  const many = ai.priorities({ ...shown, manual: Array.from({ length: 8 }, (_, i) => ({ sev: 'warn', title: `w${i}`, why: 'x' })) });
  assert(many.length === 5 && /recomendados/.test(many[4]), many.join(' | '));
  const pf = ai.planFacts(shown);
  assert(/nota 80 de 100; 1 item\(ns\) crítico\(s\) e 1 de atenção/.test(pf) && /NÃO conseguiu verificar: Atualizações/.test(pf) && /apagar não tem volta/.test(pf) && pf.length < 6000);
  assert(/NÃO dá para desfazer/.test(ai.itemFacts(p.items.find(i => i.key === 'clean:temp'), null, machine)));
  assert(/O que faz: .*Pontos bons: .*Riscos e pontos ruins: .*Voltar atrás: /.test(ai.itemFacts(checked[0], eng.byId.get(checked[0].ref), machine)));
  const rf = ai.resultFacts({ results: [{ title: 'A', ok: true }, { title: 'B', ok: false, msg: 'x' }], compare: { score: [80, 80], critical: [1, 1], warn: [1, 1], resolved: [], added: [], bench: [{ label: 'CPU', verdict: 'same' }] }, manual: p.manual, notes: [], freed: 0 });
  assert(/1 falharam: B/.test(rf) && /Nenhuma pendência do diagnóstico foi resolvida/.test(rf) && /CPU praticamente igual/.test(rf));
  const K = require('../src/consultant-knowledge');
  const docs = await K.select(['Explique o meu último check-up'], { games: [], checkup: pf }, eng.tweaks, null);
  assert(docs[0].tag === 'K1' && K.relevantFacts(['Explique o meu último check-up'], [], docs).some(d => d.tag === 'K1'));

  // ---- antes e depois ----
  const snap = (score, f, bench) => ({ score, critical: 0, warn: 0, findings: f, bench });
  const cmp = C.compare(snap(80, [['a', 'warn', 'A']], { cpu: 100, mem: 10, write: 100, timer: 10 }), snap(90, [['b', 'warn', 'B']], { cpu: 101, mem: 12, write: 80, timer: 5 }));
  assert.deepStrictEqual(cmp.bench.map(b => b.verdict), ['same', 'better', 'worse', 'better']);
  assert(cmp.resolved[0].id === 'a' && cmp.added[0].id === 'b');

  // ---- limpeza em pasta falsa: idade, junção e pasta raiz ----
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cu-')), temp = path.join(d, 'temp'), fora = path.join(d, 'documentos');
  const w = f => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, 'x'.repeat(10)); };
  w(path.join(temp, 'velho.tmp')); w(path.join(temp, 'sub', 'outro.tmp')); w(path.join(fora, 'importante.txt'));
  fs.symlinkSync(fora, path.join(temp, 'atalho'), 'junction');
  const later = Date.now() + 2 * 86400000;   // a data de criação é de agora: simula dois dias depois
  assert.strictEqual((await junk.walk([temp])).files, 0, 'arquivo recém-criado fica');
  const m = await junk.walk([temp], { now: later }); assert(m.files === 2 && m.bytes === 20, JSON.stringify(m));
  assert(fs.existsSync(path.join(temp, 'velho.tmp')), 'medir não apaga');
  const r = await junk.walk([temp], { now: later, remove: true }); assert(r.files === 2);
  assert(fs.existsSync(temp) && !fs.existsSync(path.join(temp, 'velho.tmp')) && !fs.existsSync(path.join(temp, 'sub')) && fs.existsSync(path.join(fora, 'importante.txt')), 'a junção não é seguida');
  assert.strictEqual((await junk.walk([path.join(temp, 'atalho')], { now: later, remove: true })).files, 0, 'raiz que é junção também não');
  assert(fs.existsSync(path.join(fora, 'importante.txt')));
  for (const c of junk.categories({ SystemRoot: 'C:\\Windows', LOCALAPPDATA: 'C:\\Users\\x\\AppData\\Local', TEMP: 'C:\\' })) assert(c.dirs.every(x => path.parse(x).root !== x), `nunca a raiz do disco (${c.id})`);
  assert.deepStrictEqual(junk.categories({ SystemRoot: 'C:\\Windows', TEMP: 'C:\\Users\\x\\Documents' })[0].dirs, ['C:\\Windows\\Temp'], 'TEMP estranho é ignorado');
  assert.strictEqual(junk.categories({ SystemRoot: 'C:\\Windows', TEMP: 'C:\\Users\\x\\AppData\\Local\\Temp\\2' })[0].dirs.length, 2);
  assert.throws(() => junk.clean('nada'));

  // ---- execução e desfazer com motores falsos ----
  const calls = [], applied = {};
  const engine = { tweaks: eng.tweaks,
    createRestorePoint: async () => (calls.push('restore'), { ok: true }),
    run: async (ids, action, on) => { calls.push(`${action}:${ids.join(',')}`); for (const id of ids) on({ type: 'result', id, ok: !(action === 'apply' && id === '143'), error: 'x' }); },
    runBlocks: async (b, on) => { calls.push(b[0].id); on({ type: 'result', ok: true }); } };
  let n = 0;
  const cu = C.createCheckup({ file: path.join(d, 'checkup.json'), engine, isAdmin: () => true, backup: () => calls.push('backup'), applied: () => ({ ...applied }),
    saveApplied: a => { for (const k of Object.keys(applied)) delete applied[k]; Object.assign(applied, a); },
    diag: async () => ({ ...report, overall: 80 + n++ }), bench: async () => ({ latest: { cpu: 1, mem: 1, write: 1, latency: { avg: 1 } } }), advice: async () => [],
    hk: { startupList: async () => (calls.push('startupList'), [{ id: 'Run|Usuário|X', name: 'X', disabled: false }]), bloatList: async () => [], startupBlocks: (id, on) => [{ id: `startup:${on}` }], bloatBlocks: () => [] },
    junk: { measure: async () => [{ id: 'temp', title: 'T', why: '', files: 1, bytes: 9 * 2 ** 20 }], clean: async id => (calls.push(`clean:${id}`), { bytes: 123, failed: 0 }) },
    apps: { scan: async () => ({ error: 'sem winget' }), update: async () => ({ results: [] }) }, winhealth: { repair: async () => ({ ok: true }) }, net: {} });
  assert((await cu.run(['clean:temp'], {}, () => {})).error, 'sem análise não corrige');
  const view = await cu.scan('quick', () => {});
  assert(view.items.length && view.failed[0].id === 'apps' && !('ref' in view.items[0]));
  assert((await cu.run(['tweak:999', 'clean:nada'], {}, () => {})).error, 'chave de fora do plano é ignorada');
  assert(/Ordem de prioridade/.test(cu.facts('plan')) && /Item: /.test(cu.facts('item', view.items[0].key)) && cu.facts('item', 'x') === null && cu.facts('result') === null);
  assert.strictEqual(calls.filter(c => /apply|clean|restore/.test(c)).length, 0);
  const keys = ['tweak:140', 'tweak:143', 'startup:Run|Usuário|X', 'clean:temp'];
  assert(keys.every(k => view.items.some(i => i.key === k)), view.items.map(i => i.key).join());
  calls.length = 0;
  let midway = null;   // o desfazer já está gravado antes de o check-up terminar
  const s = await cu.run(keys, { restorePoint: true }, ev => { if (ev.type === 'item' && ev.key === 'clean:temp') midway = JSON.parse(fs.readFileSync(path.join(d, 'checkup.json'), 'utf8')).at(-1); });
  assert(midway && midway.stopped && midway.results.filter(x => x.undo).length === 2);
  assert(!s.stopped && JSON.parse(fs.readFileSync(path.join(d, 'checkup.json'), 'utf8')).length === 1);
  assert.deepStrictEqual(calls, ['backup', 'restore', 'apply:140,143', 'startup:false', 'clean:temp']);
  assert(s.results.length === 4 && !s.results.find(x => x.key === 'tweak:143').ok && s.freed === 123 && applied['140'] && !applied['143']);
  assert(s.compare.score[1] > s.compare.score[0] && cu.state().undoable === 2 && cu.state().plan === null);
  calls.length = 0;
  const u = await cu.undo(() => {});
  assert(u.ok === 2 && u.fail === 0 && calls.includes('remove:140') && calls.includes('startup:true') && calls.indexOf('startupList') < calls.indexOf('startup:true'));
  assert(!applied['140'] && cu.state().undoable === 0 && (await cu.undo(() => {})).error);
  fs.rmSync(d, { recursive: true, force: true });
  console.log('checkup OK');
})().catch(e => { console.error(e); process.exit(1); });
