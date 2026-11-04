// Roda o diagnostico completo de verdade (somente leitura) e confere a estrutura dos achados.
const assert = require('assert');
const d = require('../src/diagnostics'), eng = require('../src/engine');

// pontuacao: sem achados = 100; critico e alerta descontam
const s = d.score([{ area: 'disk', sev: 'critical' }, { area: 'disk', sev: 'warn' }, { area: 'net', sev: 'ok' }]);
assert.strictEqual(s.areas.find(a => a.id === 'disk').score, 45); assert.strictEqual(s.areas.find(a => a.id === 'net').score, 100);
assert.strictEqual(d.score([]).overall, 100);

(async () => {
  const t = Date.now(), r = await d.run(e => e.type === 'area' && console.log(`  ${e.area.padEnd(5)} ${e.findings.length} achado(s)`));
  console.log(`${((Date.now() - t) / 1000).toFixed(1)} s · nota ${r.overall} · ${r.machine.type} ${r.machine.cpuVendor}/${r.machine.gpuVendor}`);
  for (const f of r.findings) console.log(`[${f.sev.padEnd(8)}] ${f.area.padEnd(5)} ${f.title} — ${String(f.evidence).slice(0, 110)}${f.fix ? `  ⇒ ${f.fix.type}${f.fix.id ? ' #' + f.fix.id : ''}` : ''}`);
  const sevs = ['ok', 'info', 'warn', 'critical'];
  for (const f of r.findings) {
    assert(f.id && f.area in d.AREAS && sevs.includes(f.sev) && f.title && f.evidence, `achado invalido: ${JSON.stringify(f)}`);
    if (f.fix?.type === 'tweak') assert(eng.byId.has(f.fix.id), `fix aponta para tweak inexistente #${f.fix.id}`);
  }
  assert(r.areas.length >= 6, 'poucas areas com dados: ' + r.areas.map(a => a.id));
  assert(d.markdown(r).includes('Nota geral'));
  const h = d.html(r); assert(h.includes('<!doctype html>') && h.includes(String(r.overall)) && h.includes('Tweaks recomendados'), 'relatorio html');
  assert(r.recommendation && r.recommendation.ids.length > 20 && r.recommendation.ids.every(id => eng.byId.has(id)), 'recomendacao');
  assert(r.machine.ramGB > 0 && r.machine.build > 0 && r.machine.sysMedia, 'contexto da maquina: ' + JSON.stringify(r.machine));
  // comparacao entre analises: resolvido x novo
  const bad = r.findings.find(f => f.sev === 'warn' || f.sev === 'critical');
  const ch = d.diff([['antigo.resolvido', 'warn', 'Problema antigo'], ...(bad ? [] : [])], r.findings);
  assert(ch.resolved.some(x => x.id === 'antigo.resolvido') && Array.isArray(ch.added), 'diff');
  assert(d.diff(undefined, r.findings) === null);
  console.log('OK', r.areas.map(a => `${a.name} ${a.score}`).join(' · '));
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
