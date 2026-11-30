// Check-up completo: varre (só leitura), monta o plano, corrige o que o dono marcar, compara antes/depois e desfaz.
// O código decide e executa; nada roda sem ter sido marcado no plano desta sessão. As dependências entram de fora
// para os testes rodarem sem tocar no Windows.
const fs = require('fs');
const diagmod = require('./diagnostics');
const ai = require('./checkup-ai');

// só estes vêm marcados: baixo risco, ganho comprovado, reversíveis e sem mudar o jeito de usar o PC
const SAFE = new Set(['18', '101', '140', '141', '143', '144', '146']);
const KEEP = 10;
const gb = b => (b >= 2 ** 30 ? `${(b / 2 ** 30).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 2 ** 20))} MB`);

const undoOf = t => (!String(t.remove || '').trim() ? 'none' : /Get-TweakRollbackSnapshot|StartupApproved/.test(t.remove) ? 'previous' : 'default');

// ---------- plano (função pura) ----------
function plan({ report, applied = {}, tweaks, startup = [], bloat = [], apps = [], junk = [], verify = null, advice = [] }) {
  const byId = new Map(tweaks.map(t => [t.id, t])), items = [], manual = [];
  const add = i => items.push({ checked: false, risk: null, ...i });

  const wanted = new Map();
  for (const r of report.recommendation?.include || []) wanted.set(r.id, r.why);
  for (const f of report.findings) if (f.sev !== 'ok' && f.fix?.type === 'tweak') wanted.set(f.fix.id, `${f.title}: ${f.evidence}`);
  for (const [id, why] of wanted) {
    const t = byId.get(id);
    if (!t || applied[id] || t.dup || t.evidence === 'none' || t.evidence === 'harmful') continue;
    if (t.cat === 'Aparência' || t.cat === 'Limpeza') continue;   // gosto pessoal fica nos Tweaks; limpeza tem a própria seção
    const undo = undoOf(t), safe = SAFE.has(id) && t.risk === 'BAIXO RISCO' && undo !== 'none';
    add({ key: `tweak:${id}`, kind: 'tweak', ref: id, section: safe ? 'safe' : 'tweaks', title: t.nome, why: why && !/^Faz parte do perfil/.test(why) ? why : t.desc, risk: t.risk, undo, checked: safe });
  }
  for (const c of junk) if (c.bytes >= 5 * 2 ** 20) add({ key: `clean:${c.id}`, kind: 'clean', ref: c.id, section: 'clean', title: `${c.title}: ${c.partial ? 'pelo menos ' : ''}${gb(c.bytes)}`, why: `${c.why} ${c.files} arquivo(s) parados há mais de um dia.`, undo: 'none', bytes: c.bytes });
  for (const s of startup) if (!s.disabled) add({ key: `startup:${s.id}`, kind: 'startup', ref: s.id, section: 'startup', title: `Não iniciar com o Windows: ${s.name}`, why: String(s.cmd || '').slice(0, 160), undo: 'previous' });
  for (const a of bloat) add({ key: `appx:${a.full}`, kind: 'bloat', ref: a.full, section: 'bloat', title: `Remover ${a.name}`, why: 'App que veio com o Windows. Para voltar é preciso instalar pela Microsoft Store.', undo: 'none' });
  for (const p of apps) add({ key: `app:${p.id}`, kind: 'app', ref: p.id, section: 'apps', title: `Atualizar ${p.name}`, why: `${p.version} → ${p.available}`, undo: 'none' });

  const broken = report.findings.some(f => f.id === 'win.image' && f.sev !== 'ok'), sfc = (verify?.results || []).find(r => r.id === 'sfc' && r.status && r.status !== 'ok');
  if (broken) add({ key: 'repair:image', kind: 'repair', ref: 'image', section: 'repair', title: 'Reparar a imagem do Windows (DISM)', why: 'A verificação encontrou corrupção. Leva de 5 a 30 minutos e precisa de internet.', undo: 'none' });
  if (broken || sfc) add({ key: 'repair:files', kind: 'repair', ref: 'files', section: 'repair', title: 'Reparar arquivos protegidos (SFC)', why: sfc?.text || 'Recomendado depois de reparar a imagem. Leva de 5 a 15 minutos.', undo: 'none' });

  // o que o app não faz sozinho: só ensina e abre o lugar certo
  const fixed = new Set(items.filter(i => i.kind === 'tweak').map(i => i.ref));
  for (const f of report.findings) {
    if (f.sev === 'ok' || (f.fix?.type === 'tweak' && (fixed.has(f.fix.id) || applied[f.fix.id])) || f.id === 'win.image' || f.id === 'win.temp') continue;
    if (f.sev === 'info' && !f.fix) continue;
    manual.push({ sev: f.sev, title: f.title, why: f.evidence, how: f.fix?.text || f.how || '', action: ['open', 'nav'].includes(f.fix?.type) ? f.fix : null });
  }
  for (const text of new Set(advice)) manual.push({ sev: 'info', title: 'Jogos', why: text, how: '', action: { type: 'nav', page: 'games' } });
  const rank = { critical: 0, warn: 1, info: 2 };
  return { items, manual: manual.sort((a, b) => rank[a.sev] - rank[b.sev]) };
}

// ---------- antes e depois ----------
const snapshot = (report, bench) => ({ at: report.at, score: report.overall, critical: report.findings.filter(f => f.sev === 'critical').length, warn: report.findings.filter(f => f.sev === 'warn').length,
  findings: report.findings.map(f => [f.id, f.sev, f.title]), bench: bench && !bench.error ? { cpu: bench.cpu, mem: bench.mem, write: bench.write, timer: bench.latency?.avg ?? null } : null });

const BENCH = [['cpu', 'CPU', 'MB/s'], ['mem', 'Memória', 'GB/s'], ['write', 'Escrita no disco', 'MB/s'], ['timer', 'Atraso do timer', 'ms', true]];
function compare(before, after) {
  const d = diagmod.diff(before.findings, after.findings.map(([id, sev, title]) => ({ id, sev, title })));
  const bench = !before.bench || !after.bench ? [] : BENCH.flatMap(([k, label, unit, lower]) => {
    const a = before.bench[k], b = after.bench[k]; if (!a || b == null) return [];
    const pct = Math.round((b - a) / a * 1000) / 10;
    return [{ label, unit, before: a, after: b, pct, verdict: Math.abs(pct) < 3 ? 'same' : (pct < 0) === !!lower ? 'better' : 'worse' }];
  });
  return { score: [before.score, after.score], critical: [before.critical, after.critical], warn: [before.warn, after.warn], resolved: d.resolved, added: d.added, bench };
}

// ---------- orquestração ----------
function createCheckup(deps) {
  const { file, engine, hk, apps, winhealth, junk, net, log = () => {} } = deps;
  let current = null, busy = false, stop = false;
  const read = () => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return []; } };
  const write = list => fs.writeFileSync(file, JSON.stringify(list.slice(-KEEP)));

  async function scan(mode, emit) {
    if (busy) return { error: 'Já existe um check-up em andamento.' };
    busy = true; stop = false; current = null;
    const deep = mode === 'full', failed = [];
    const steps = [
      ['diag', 'Diagnóstico do PC', () => deps.diag()],
      ['startup', 'Programas que iniciam com o Windows', () => hk.startupList()],
      ['bloat', 'Apps pré-instalados', () => hk.bloatList()],
      ['junk', 'Arquivos temporários', () => junk.measure({ cancelled: () => stop })],
      ['apps', 'Atualizações de programas', () => apps.scan()],
      ['games', 'Jogos', () => deps.advice()],
      ...(deep ? [['verify', 'Arquivos do Windows e disco (pode levar mais de 30 minutos)', () => winhealth.verify('full', ev => emit({ type: 'sub', id: 'verify', pct: ev.pct, label: ev.label }))], ['net', 'Internet sob carga', () => net.bufferbloat(() => {})]] : []),
      ['bench', 'Medição de desempenho (não use o PC)', () => deps.bench('Check-up: antes')],
    ];
    emit({ type: 'steps', steps: steps.map(([id, label]) => ({ id, label })) });
    const got = {};
    try {
      for (const [id, label, fn] of steps) {
        if (stop) return { cancelled: true };
        emit({ type: 'step', id, state: 'run' });
        try { got[id] = await fn(); if (got[id]?.error) throw new Error(got[id].error); emit({ type: 'step', id, state: 'done' }); }
        catch (e) { got[id] = null; failed.push({ id, label, error: e.message }); emit({ type: 'step', id, state: 'fail', error: e.message }); log('WARN', `Check-up: ${label} falhou: ${e.message}`); }
      }
      if (stop) return { cancelled: true };
      if (!got.diag) return { error: 'O diagnóstico falhou; sem ele não há plano.' };
      const p = plan({ report: got.diag, applied: deps.applied(), tweaks: engine.tweaks, startup: got.startup || [], bloat: got.bloat || [], apps: got.apps?.packages || [], junk: got.junk || [], verify: got.verify, advice: got.games || [] });
      current = { mode: deep ? 'full' : 'quick', machine: got.diag.machine, ...p, before: snapshot(got.diag, got.bench?.latest), failed };
      return view();
    } finally { busy = false; }
  }
  const view = () => current && { mode: current.mode, items: current.items.map(({ ref, ...i }) => i), manual: current.manual, failed: current.failed, score: current.before.score };

  async function run(keys, { restorePoint = true } = {}, emit) {
    if (busy) return { error: 'Já existe um check-up em andamento.' };
    if (!current) return { error: 'Faça a análise antes de corrigir.' };
    if (!deps.isAdmin()) return { error: 'Execute o Alchemy Tweaks como administrador.' };
    const wanted = new Set(Array.isArray(keys) ? keys : []), sel = current.items.filter(i => wanted.has(i.key));
    if (!sel.length) return { error: 'Marque pelo menos um item.' };
    busy = true; stop = false;
    const results = [], notes = [], of = kind => sel.filter(i => i.kind === kind);
    // o registro vai para o disco a cada item: se o app fechar no meio, o desfazer continua valendo
    const before = read(), session = { at: new Date().toISOString(), mode: current.mode, results, freed: 0, compare: null, notes, stopped: true, manual: current.manual, undone: false };
    const done = (item, ok, msg = '', extra = {}) => { results.push({ key: item.key, title: item.title, kind: item.kind, ok, msg, ...extra }); session.freed += extra.freed || 0; write([...before, session]); emit({ type: 'item', key: item.key, state: ok ? 'done' : 'fail', msg }); log(ok ? 'OK' : 'ERROR', `Check-up: ${item.title}${ok ? '' : ` — falhou: ${msg}`}`); };
    const begin = item => emit({ type: 'item', key: item.key, state: 'run' });
    try {
      emit({ type: 'steps', steps: sel.map(i => ({ id: i.key, label: i.title })) });
      deps.backup();
      if (restorePoint) {
        emit({ type: 'stage', label: 'Criando ponto de restauração do sistema…' });
        const r = await engine.createRestorePoint();
        if (!r.ok) notes.push('O Windows não criou o ponto de restauração (ele limita a um por dia ou pode estar desligado).');
      }
      const tw = of('tweak');
      if (tw.length && !stop) {
        emit({ type: 'stage', label: 'Aplicando ajustes…' });
        const applied = deps.applied(), byRef = new Map(tw.map(i => [i.ref, i])), seen = new Set();
        await engine.run(tw.map(i => i.ref), 'apply', ev => {
          const i = byRef.get(ev.id); if (!i) return;
          if (ev.type === 'begin') return begin(i);
          if (ev.type !== 'result') return;
          seen.add(ev.id);
          if (ev.ok) { applied[ev.id] = Date.now(); deps.saveApplied(applied); }
          done(i, ev.ok, ev.error, ev.ok && i.undo !== 'none' ? { undo: { type: 'tweak', id: ev.id } } : {});
        });
        for (const i of tw) if (!seen.has(i.ref)) done(i, false, 'o Windows não devolveu resultado');
      }
      for (const i of [...of('startup'), ...of('bloat')]) {
        if (stop) break; begin(i);
        try {
          const blocks = i.kind === 'startup' ? hk.startupBlocks(i.ref, false) : hk.bloatBlocks([i.ref]);
          let res = { ok: false, error: 'sem resultado' };
          await engine.runBlocks(blocks, ev => { if (ev.type === 'result') res = ev; });
          done(i, res.ok, res.ok ? '' : res.error, res.ok && i.kind === 'startup' ? { undo: { type: 'startup', id: i.ref } } : {});
        } catch (e) { done(i, false, e.message); }
      }
      for (const i of of('clean')) {
        if (stop) break; begin(i);
        try { const r = await junk.clean(i.ref, { cancelled: () => stop }); done(i, true, `${gb(r.bytes)} liberados${r.failed ? `; ${r.failed} arquivo(s) em uso ficaram` : ''}`, { freed: r.bytes }); }
        catch (e) { done(i, false, e.message); }
      }
      for (const i of of('app')) {
        if (stop) break; begin(i);
        try { const r = await apps.update([i.ref], () => {}), one = r.results?.[0]; done(i, !!one?.ok, one?.ok ? '' : one ? `o winget devolveu o código ${one.code}` : 'não atualizado'); }
        catch (e) { done(i, false, e.message); }
      }
      for (const i of of('repair').sort((a, b) => (a.ref === 'image' ? -1 : 1))) {
        if (stop) break; begin(i);
        try { const r = await winhealth.repair(i.ref, ev => emit({ type: 'sub', id: i.key, pct: ev.pct })); done(i, r.ok, r.text); }
        catch (e) { done(i, false, e.message); }
      }
      const stopped = stop;
      emit({ type: 'stage', label: 'Medindo de novo para comparar…' });
      let result = null;
      try { const report = await deps.diag(), b = await deps.bench('Check-up: depois'); result = compare(current.before, snapshot(report, b?.latest)); }
      catch (e) { notes.push(`Não consegui medir de novo: ${e.message}`); }
      Object.assign(session, { compare: result, stopped });
      write([...before, session]); current = null;
      return session;
    } finally { busy = false; }
  }

  // desfaz o que dá para desfazer do último check-up que mudou alguma coisa
  async function undo(emit) {
    if (busy) return { error: 'Já existe um check-up em andamento.' };
    if (!deps.isAdmin()) return { error: 'Execute o Alchemy Tweaks como administrador.' };
    const list = read(), session = [...list].reverse().find(s => !s.undone && s.results.some(r => r.undo));
    if (!session) return { error: 'Não há nada para desfazer.' };
    busy = true;
    try {
      deps.backup();
      const left = session.results.filter(r => r.undo), applied = deps.applied(); let ok = 0, fail = 0;
      emit({ type: 'steps', steps: left.map(r => ({ id: r.key, label: r.title })) });
      const back = (r, good, msg = '') => { if (good) { delete r.undo; ok++; } else fail++; emit({ type: 'item', key: r.key, state: good ? 'done' : 'fail', msg }); log(good ? 'OK' : 'ERROR', `Check-up desfeito: ${r.title}${good ? '' : ` — ${msg}`}`); };
      const tw = left.filter(r => r.undo.type === 'tweak');
      if (tw.length) {
        const byId = new Map(tw.map(r => [r.undo.id, r]));
        await engine.run([...byId.keys()].reverse(), 'remove', ev => {
          const r = byId.get(ev.id); if (!r || ev.type !== 'result') return;
          if (ev.ok) { delete applied[ev.id]; deps.saveApplied(applied); }
          back(r, ev.ok, ev.error);
        });
      }
      const st = left.filter(r => r.undo?.type === 'startup');
      if (st.length) await hk.startupList();   // a escrita só aceita itens de uma leitura atual
      for (const r of st) {
        try { let res = { ok: false, error: 'sem resultado' }; await engine.runBlocks(hk.startupBlocks(r.undo.id, true), ev => { if (ev.type === 'result') res = ev; }); back(r, res.ok, res.error); }
        catch (e) { back(r, false, e.message); }
      }
      session.undone = !session.results.some(r => r.undo);
      write(list);
      return { ok, fail };
    } finally { busy = false; }
  }

  // o que o texto da IA pode usar sobre o plano atual, o último resultado ou um item
  function facts(what, key) {
    if (what === 'plan') return current ? ai.planFacts({ ...view() }) : null;
    if (what === 'result') { const s = read().at(-1); return s ? ai.resultFacts(s) : null; }
    const item = current?.items.find(i => i.key === key);
    return item ? ai.itemFacts(item, item.kind === 'tweak' ? engine.tweaks.find(t => t.id === item.ref) : null, current.machine) : null;
  }

  const state = () => { const list = read(); return { busy, plan: view(), last: list.at(-1) || null, undoable: [...list].reverse().find(s => !s.undone && s.results.some(r => r.undo))?.results.filter(r => r.undo).length || 0 }; };
  const cancel = () => { if (!busy) return false; stop = true; winhealth.stopCurrent?.(); net.cancel?.(); apps.cancel?.(); return true; };

  return { scan, run, undo, state, facts, cancel, get busy() { return busy; } };
}

module.exports = { createCheckup, plan, compare, snapshot, undoOf, SAFE };
