// O que a IA recebe além do diagnóstico: capturas, ajustes aplicados, histórico, catálogo de ajustes e dicas por jogo.
// Cada trecho tem uma etiqueta que a resposta cita. Capturas, aplicados e histórico vão sempre; ajustes e jogos
// entram só os mais ligados à pergunta (por significado, se o assistente estiver instalado; senão por palavras).
const BOUND = { gpu: 'a placa de vídeo é o limite', cpu: 'o processador é o limite', cap: 'há um teto de FPS (V-Sync ou limitador)', balanced: 'processador e placa equilibrados' };
const date = v => new Date(v).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const STATUS = { none: 'sem efeito comprovado', harmful: 'NÃO RECOMENDADO', small: 'ganho pequeno' };

// a comparacao e calculada aqui: o modelo trocava a ordem ao comparar sozinho
const change = (label, before, now, unit = '') => (before == null || now == null ? null : before === now ? `${label} ficou em ${now}${unit}` : `${label} ${now > before ? 'subiu' : 'caiu'} de ${before} para ${now}${unit}`);
function compare(now, before) {
  const temp = c => c.sensorSummary?.temp?.max, st = c => c.eventCount ?? c.stutters;
  const parts = [change('FPS médio', before.fpsAvg, now.fpsAvg), change('1% low', before.fps1Low, now.fps1Low), change('o número de travadinhas', st(before), st(now)), change('a temperatura máxima da placa', temp(before), temp(now), ' °C')].filter(Boolean);
  return `Comparação já calculada, da captura anterior (${date(before.at)}) para a mais recente (${date(now.at)}): ${parts.join('; ')}.${before.process !== now.process ? ' Atenção: são programas diferentes.' : ''}`;
}

function captureDocs(captures = []) {
  const last = [...captures].reverse().slice(0, 3);
  return last.map((c, i) => {
    const s = c.eventCount ?? c.stutters;
    const parts = [`programa ${c.process}`, `${date(c.at)}`, c.seconds != null && `${c.seconds} s`, `FPS médio ${c.fpsAvg}`, c.fps1Low != null && `1% low ${c.fps1Low}`, c.fps01Low != null && `0,1% low ${c.fps01Low}`, s != null && `${s} travadinhas`,
      BOUND[c.bound] && `análise: ${BOUND[c.bound]}`, c.sensorSummary?.temp && `temperatura máxima da placa durante esta captura ${c.sensorSummary.temp.max} °C`, c.sensorSummary?.limited && `placa limitada em ${c.sensorSummary.limited.pct}% do tempo (${c.sensorSummary.limited.main})`, c.note && `observação do usuário: ${c.note}`];
    return { tag: `C${i + 1}`, title: `Captura ${c.name || c.process}`, text: `${i === 0 ? 'Captura MAIS RECENTE (use esta, salvo se pedirem comparação)' : 'Captura ANTIGA'}: ${parts.filter(Boolean).join('; ')}.${c.advice?.length ? ` Conclusão do analisador: ${c.advice.join(' ')}` : ''}${i === 0 && last[1] ? ` ${compare(c, last[1])}` : ''}`, go: ['game'] };
  });
}

function fixedDocs({ captures, applied = {}, history = [] }, byId) {
  const out = captureDocs(captures);
  if (!out.length) out.push({ tag: 'C0', title: 'Capturas', text: 'Nenhuma captura de jogo registrada. Para medir FPS e travadas é preciso usar o Analisador de jogo.', go: ['game'] });
  const ids = Object.keys(applied).filter(id => byId.has(id)).sort((a, b) => applied[b] - applied[a]);
  out.push({ tag: 'A1', title: 'Ajustes aplicados', go: ['tweaks'], text: ids.length ? `${ids.length} ajuste(s) aplicados pelo app, do mais recente ao mais antigo: ${ids.slice(0, 12).map(id => `#${id} ${byId.get(id).nome} (${date(applied[id])})`).join('; ')}.` : 'Nenhum ajuste aplicado pelo app.' });
  if (history.length) {
    const l = [...history].reverse().slice(0, 5), [now, prev] = l, first = l.at(-1);
    const trend = prev ? ` Comparação já calculada: em relação ao anterior, ${change('a nota', prev.overall, now.overall)}${l.length > 2 ? `; em relação ao mais antigo desta lista (${date(first.at)}), ${change('a nota', first.overall, now.overall)}` : ''}.` : '';
    out.push({ tag: 'H1', title: 'Histórico de diagnósticos', go: ['diag'], text: `Diagnósticos, do mais recente ao mais antigo: ${l.map(h => `${date(h.at)} nota ${h.overall} (${h.critical} crítico(s), ${h.warn} alerta(s))`).join('; ')}.${trend}` });
  }
  return out;
}

// documentos que passam pela busca
function searchable({ games = [] }, tweaks) {
  return [
    ...tweaks.filter(t => !t.dup).map(t => ({ tag: `T${t.id}`, title: t.nome, evidence: t.desc, go: ['tweaks', t.id],
      text: `Ajuste #${t.id} ${t.nome}: ${t.desc}. Risco ${t.risk.toLowerCase()}: ${t.riskMsg}${STATUS[t.evidence] ? ` Avaliação: ${STATUS[t.evidence]}.` : ''}${t.remove?.trim() ? ' Tem o botão Reverter.' : ' Não tem como desfazer.'}` })),
    ...games.map((g, i) => ({ tag: `J${i + 1}`, title: g.name, evidence: `jogo instalado, ${g.kindLabel || ''}: configurações e dicas`, go: ['games'], game: g.name,
      text: `Jogo instalado: ${g.name}${g.kindLabel ? ` (${g.kindLabel})` : ''}. Dicas do app: ${(g.tips || []).join(' ')}` })),
  ];
}

const STOP = new Set('como para meu minha que uma dos das com sem nao quero posso esta isso qual quais fazer faz jogo ajuste tweak sobre'.split(' '));
function keywordRank(question, docs, n) {
  const words = [...new Set(norm(question).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP.has(w)))].map(w => w.slice(0, 6));
  return docs.map(d => ({ d, s: words.reduce((a, w) => a + (norm(d.title).includes(w) ? 3 : 0) + (norm(d.evidence).includes(w) ? 1 : 0), 0) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.d.tag);
}

// citados pelo numero ou pelo nome do jogo entram sempre; o resto vem da busca
async function select(questions, data, tweaks, rank) {
  const byId = new Map(tweaks.map(t => [t.id, t])), docs = searchable(data, tweaks), q = questions.join('\n'), n = norm(q);
  const tags = new Set([...q.matchAll(/#\s?(\d{1,3})\b/g)].map(m => `T${m[1].padStart(2, '0')}`));
  docs.filter(d => d.game && (n.includes(norm(d.game)) || n.includes(norm(d.game.split(':')[0])))).forEach(d => tags.add(d.tag));
  for (const question of questions.slice(-2).reverse()) {
    const found = (rank && await rank(question, docs, 4)) || keywordRank(question, docs, 4);
    found.forEach(t => tags.size < 7 && tags.add(t));
  }
  return [...fixedDocs(data, byId), ...docs.filter(d => tags.has(d.tag))].map(({ tag, title, text, go }) => ({ tag, title, text, go }));
}

module.exports = { select, captureDocs, fixedDocs, searchable, keywordRank };
