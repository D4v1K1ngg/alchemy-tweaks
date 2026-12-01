// Texto da IA no Check-up. O código decide, calcula e ordena; o modelo só explica em linguagem simples o que
// recebe aqui. Parte sem efeitos: os fatos e as instruções (testáveis sem o modelo).
const details = require('./tweak-details');
const SECTION = { safe: 'recomendados', tweaks: 'ajustes que o dono decide', clean: 'limpeza', startup: 'programas na inicialização', bloat: 'apps pré-instalados', apps: 'atualizações de programas', repair: 'reparos do Windows' };
const UNDO = { previous: 'dá para desfazer (volta ao que era)', default: 'dá para reverter, mas volta ao padrão e não necessariamente ao valor antigo', none: 'NÃO dá para desfazer' };
const SEV = { critical: 'crítico', warn: 'atenção', info: 'informativo' };
const cut = (s, n = 220) => (String(s).length > n ? `${String(s).slice(0, n)}…` : String(s));
const names = (l, n) => `${l.slice(0, n).map(i => i.title).join('; ')}${l.length > n ? `; e mais ${l.length - n}` : ''}`;

// a ordem de prioridade é do código: o modelo errava ao escolher sozinho
function priorities(p) {
  const of = s => p.items.filter(i => i.section === s), out = [];
  for (const m of p.manual.filter(m => m.sev === 'critical')) out.push(`${m.title} (crítico; depende do dono). Medido: ${cut(m.why)}${m.how ? ` Como: ${cut(m.how)}` : ''}`);
  if (of('repair').length) out.push(`Reparar o Windows (o app faz; demorado e sem volta). Motivo: ${cut(of('repair')[0].why)}`);
  for (const m of p.manual.filter(m => m.sev === 'warn')) out.push(`${m.title} (atenção; depende do dono). Medido: ${cut(m.why)}${m.how ? ` Como: ${cut(m.how)}` : ''}`);
  const safe = of('safe').length;   // os recomendados nunca ficam de fora por causa de muitos avisos
  if (safe) out.splice(4);
  if (safe) out.push(`Aplicar os ${of('safe').length} ajustes recomendados, já marcados (o app faz; baixo risco e com volta): ${names(of('safe'), 8)}.`);
  return out.slice(0, 5);
}

function planFacts(p) {
  const by = {}; for (const i of p.items) (by[i.section] ||= []).push(i);
  const lines = [`Estado calculado pelo app: nota ${p.score} de 100; ${p.manual.filter(m => m.sev === 'critical').length} item(ns) crítico(s) e ${p.manual.filter(m => m.sev === 'warn').length} de atenção dependem do dono.`,
    'Ordem de prioridade calculada pelo app:', ...priorities(p).map((t, i) => `${i + 1}. ${t}`), 'Outras opções (nada marcado; o dono escolhe):'];
  for (const s of ['tweaks', 'clean', 'startup', 'bloat', 'apps']) if (by[s]) lines.push(`- ${by[s].length} em ${SECTION[s]}${s === 'clean' ? ` (apagar não tem volta): ${names(by[s], 6)}` : s === 'apps' ? ' (atualizar é opcional)' : ''}.`);
  const info = p.manual.filter(m => m.sev === 'info');
  if (info.length) lines.push(`Apenas informativo: ${names(info, 8)}.`);
  if (p.failed?.length) lines.push(`O app NÃO conseguiu verificar: ${p.failed.map(f => f.label).join('; ')}.`);
  return lines.join('\n');
}

const VERDICT = { same: 'praticamente igual', better: 'melhor', worse: 'pior' };
function resultFacts(s) {
  const ok = s.results.filter(r => r.ok), bad = s.results.filter(r => !r.ok), c = s.compare, lines = [];
  lines.push(`${ok.length} item(ns) concluído(s)${ok.length ? `: ${names(ok, 15)}` : ''}.`, bad.length ? `${bad.length} falharam: ${bad.map(r => `${r.title} (${cut(r.msg, 100)})`).slice(0, 8).join('; ')}.` : 'Nenhum item falhou.');
  if (s.stopped) lines.push('O check-up foi interrompido antes do fim.');
  if (c) {
    lines.push(`Nota: antes ${c.score[0]}, depois ${c.score[1]}. Críticos: ${c.critical[0]} para ${c.critical[1]}. Alertas: ${c.warn[0]} para ${c.warn[1]}.`,
      c.resolved.length ? `Pendências resolvidas: ${names(c.resolved, 8)}.` : 'Nenhuma pendência do diagnóstico foi resolvida.', c.added.length ? `Pendências novas: ${names(c.added, 8)}.` : 'Nenhuma pendência nova.');
    if (c.bench.length) lines.push(`Medição de desempenho (comparação já calculada): ${c.bench.map(b => `${b.label} ${VERDICT[b.verdict]}`).join('; ')}. Uma medição só não prova efeito de ajuste.`);
  } else lines.push('Não houve medição depois: não dá para comparar.');
  if (s.freed) lines.push(`Espaço liberado: ${Math.round(s.freed / 2 ** 20)} MB.`);
  for (const n of s.notes || []) lines.push(`Aviso: ${n}`);
  const left = (s.manual || []).filter(m => m.sev !== 'info');
  lines.push(left.length ? `Ainda depende do dono: ${names(left, 8)}.` : 'Nada grave ficou dependendo do dono.');
  return lines.join('\n');
}

function itemFacts(item, tweak, machine) {
  const lines = [`Item: ${item.title}`, `Grupo no plano: ${SECTION[item.section] || item.section}. ${item.checked ? 'O app já o deixa marcado.' : 'Não vem marcado: o dono decide.'}`, `Desfazer: ${UNDO[item.undo]}.`, `Motivo apontado pelo app: ${cut(item.why, 400)}`];
  const full = tweak && details.text(tweak);
  if (full) lines.push(`Risco ${tweak.risk.toLowerCase()}. ${full}`, tweak.evidence === 'real' ? 'Evidência: efeito comprovado.' : tweak.evidence === 'small' ? 'Evidência: ganho pequeno.' : 'Evidência: sem efeito comprovado ou não recomendado.');
  else if (tweak) lines.push(`O que faz: ${tweak.desc}`, `Benefício esperado: ${tweak.benefit}`, `Risco ${tweak.risk.toLowerCase()}: ${tweak.riskMsg}`, tweak.evidenceNote ? `Evidência: ${tweak.evidenceNote}` : tweak.evidence === 'small' ? 'Evidência: ganho pequeno.' : 'Evidência: efeito comprovado.');
  if (item.section === 'repair') lines.push('Vale a pena neste caso: SIM. A verificação encontrou o problema e este reparo é a correção indicada pelo app.');
  if (item.section === 'safe') lines.push('Vale a pena neste caso: o app recomenda, por ser de baixo risco, com ganho comprovado e com volta.');
  if (machine) lines.push(`Este PC: ${machine.type}; ${String(machine.cpu).trim()}; ${machine.gpu}; ${machine.ramGB} GB de RAM; sistema em ${machine.sysMedia}.`);
  return lines.join('\n');
}

const RULES = `Você é o assistente do Alchemy Tweaks e escreve para o dono do PC, em português do Brasil, em linguagem simples.
Regras:
- Use SOMENTE os dados abaixo. Não invente números, ganhos de FPS, programas, menus, causas ou passos que não estejam neles.
- Não diga que o PC está bom ou ruim além do que a nota e a contagem mostram. Não prometa melhora de desempenho.
- Quando algo não dá para desfazer, diga isso.
- Nunca ensine a desligar antivírus, firewall, UAC, Windows Update ou proteções, nem a editar o registro.
- Você não executa nada: quem aplica é o dono, pelo botão da tela.
- Sem títulos e sem etiquetas entre colchetes.`;
const TASK = {
  plan: 'Escreva o relatório da análise: um parágrafo curto com o estado calculado; depois os itens da ordem de prioridade, numerados na MESMA ordem, no formato "1. **Título curto**: o que foi medido e o que fazer"; termine com uma frase sobre as opções restantes. No máximo 220 palavras.',
  result: 'Escreva o relatório do que aconteceu: o que foi feito, o que falhou, o que mudou de antes para depois (dizendo quando ficou igual) e o que ainda depende do dono. 2 ou 3 parágrafos curtos, no máximo 160 palavras.',
  item: 'Explique este item em 2 parágrafos curtos: o que ele muda e se vale a pena neste caso, citando o risco e se dá para desfazer. Se os dados não disserem se vale a pena neste PC, diga isso. No máximo 110 palavras.',
};
const messages = (what, facts) => [{ role: 'system', content: RULES }, { role: 'user', content: `${TASK[what]}\n\nDADOS:\n${facts}` }];

module.exports = { priorities, planFacts, resultFacts, itemFacts, messages };
