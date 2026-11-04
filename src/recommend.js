// Recomendacao de tweaks adaptada ao PC: parte de um perfil-base (notebook x desktop), remove o que nao faz sentido
// para o hardware detectado e acrescenta correcoes ligadas aos achados do diagnostico. Cada decisao traz o motivo.
const { profiles, byId } = require('./engine');

function recommend(machine, findings = []) {
  const m = machine || {};
  const has = id => findings.some(f => f.id === id);
  const find = id => findings.find(f => f.id === id);
  const base = m.laptop ? 'Leve' : 'Agressivo';
  const notes = [];
  notes.push(m.laptop
    ? 'Notebook detectado: usei o perfil Leve. Os perfis mais agressivos mexem em energia e esquentam/gastam bateria.'
    : `Desktop detectado: usei o perfil ${base}. O perfil Competitivo não é recomendado (muitos ajustes experimentais empilhados).`);

  const include = new Map(), exclude = new Map();
  (profiles[base] || []).forEach(id => include.set(id, `Faz parte do perfil ${base}.`));
  const drop = (ids, why) => ids.forEach(id => { if (include.delete(id) || byId.has(id)) exclude.set(id, why); });
  const add = (id, why) => { if (byId.has(id) && !include.has(id)) { include.set(id, why); exclude.delete(id); } };

  // ---- adaptacao ao hardware ----
  if (m.laptop) drop(['06', '42', '144', '145'], 'Notebook: manter CPU/USB/PCIe sem economia de energia reduz a autonomia e esquenta.');
  if (m.sysMedia === 'HDD') drop(['02', '99', '100', '18'], 'Disco do sistema é HDD: SysMain/Prefetch ajudam muito em HDD e as otimizações de SSD não se aplicam.');
  if (m.ramGB && m.ramGB <= 8) drop(['02', '05'], `Só ${m.ramGB} GB de RAM: SysMain e apps em segundo plano ajudam a memória escassa; não desligue.`);
  if (m.gpuVendor && m.gpuVendor !== 'NVIDIA') drop(['92', '33'], 'Ajuste específico de GPU NVIDIA; a sua placa é de outro fabricante.');
  if (m.gpuVendor && m.gpuVendor !== 'AMD') drop(['93'], 'Ajuste específico de GPU AMD; a sua placa é de outro fabricante.');
  if (m.build && m.build < 22000) drop(['35', '36', '37'], 'Recurso exclusivo do Windows 11 (widgets/Copilot/menu Iniciar); seu Windows é o 10.');
  const wifi = find('net.wifi') && /Wi/.test(find('net.wifi').title);
  if (wifi) drop(['146', '84', '83'], 'Você está no Wi‑Fi: ajustes de placa Ethernet (EEE, moderação de interrupção, LSO) não têm efeito.');

  // ---- correcoes ligadas aos achados ----
  const g = find('perf.gamemode'); if (g && g.sev !== 'ok') add('140', 'Diagnóstico: Modo de Jogo desligado.');
  const p = find('perf.plan'); if (p && p.sev !== 'ok' && !m.laptop) add('42', 'Diagnóstico: plano de energia não é de alto desempenho (desktop).');
  const t = find('disk.trim'); if (t && t.sev === 'warn') add('18', 'Diagnóstico: TRIM desativado no SSD.');
  if (has('disk.pagefile')) add('114', 'Diagnóstico: pagefile fora do modo gerenciado pelo sistema.');
  if (has('win.temp')) add('89', 'Diagnóstico: pasta TEMP grande.');
  const d = find('net.dns');
  if (d && d.sev === 'info') {
    const best = (String(d.evidence).match(/O ([\d.]+) responde/) || [])[1];
    if (best === '1.1.1.1') add('147', 'Diagnóstico: o DNS Cloudflare responde bem mais rápido que o seu.');
    else if (best === '8.8.8.8') add('148', 'Diagnóstico: o DNS Google responde bem mais rápido que o seu.');
  }
  if (!m.laptop && !wifi && !has('net.wifi.none')) add('146', 'Desktop no cabo: EEE pode causar microcortes na placa de rede.');
  if (!m.laptop && !wifi) add('144', 'Desktop: evita atraso do mouse/teclado ao acordar a porta USB.');
  // nada de placebo/perigoso entra, mesmo vindo de achado
  for (const id of [...include.keys()]) { const tw = byId.get(id); if (!tw || tw.evidence === 'none' || tw.evidence === 'harmful') include.delete(id); }

  const ids = [...include.keys()].sort((a, b) => a - b);
  return {
    base, ids,
    include: ids.map(id => ({ id, nome: byId.get(id).nome, risk: byId.get(id).risk, why: include.get(id) })),
    exclude: [...exclude.entries()].filter(([id]) => !include.has(id)).sort((a, b) => a[0] - b[0]).map(([id, why]) => ({ id, nome: byId.get(id)?.nome, why })),
    notes,
  };
}

module.exports = { recommend };
