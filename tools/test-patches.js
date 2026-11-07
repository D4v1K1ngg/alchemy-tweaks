// Garante as correcoes: perfis sem placebo/perigosos, reversoes seguras e novos tweaks completos.
const assert = require('assert');
const e = require('../src/engine'), { EVIDENCE } = require('../src/patches');
const bad = new Set([...EVIDENCE.none, ...EVIDENCE.harmful, '10', '27', '34', '99', '100', '102', '103', '107', '108', '113', '119', '120', '121']);
for (const [name, ids] of Object.entries(e.profiles)) {
  assert(ids.every(id => e.byId.has(id)), `${name}: id inexistente`);
  assert(ids.every(id => !bad.has(id)), `${name}: contem tweak placebo/perigoso/manual`);
}
assert(e.tweaks.length === 151, 'esperava 151 tweaks');
for (const id of ['17', '46']) assert(/autotuninglevel=normal/.test(e.byId.get(id).remove) && !/autotuninglevel=disabled/.test(e.byId.get(id).remove), `#${id} deve restaurar autotuning=normal`);
for (const id of ['80', '110', '140', '141', '142', '143', '144', '145', '146', '147', '148', '149', '150', '151']) {
  const t = e.byId.get(id);
  assert(t.apply.trim() && t.remove.trim(), `#${id} sem apply/remove`);
  assert(/Get-TweakRollbackSnapshot/.test(t.apply + t.remove), `#${id} sem snapshot`);
  assert(t.risk && t.riskMsg && t.benefit && t.evidence, `#${id} sem metadados`);
}
assert(/MTU 1500 nao passa/.test(e.byId.get('80').apply), '#80 deve recusar quando 1500 nao passa');
assert(e.byId.get('28').evidence === 'harmful' && e.byId.get('28').risk === 'ALTO RISCO');
console.log(`ok: ${e.tweaks.length} tweaks; perfis ${Object.entries(e.profiles).map(([k, v]) => `${k}=${v.length}`).join(' ')}`);
