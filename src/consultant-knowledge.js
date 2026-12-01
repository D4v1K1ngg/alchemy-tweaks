// O que a IA recebe além do diagnóstico: capturas, ajustes aplicados, histórico, catálogo de ajustes e dicas por jogo.
// Cada trecho tem uma etiqueta que a resposta cita. Capturas, aplicados e histórico vão sempre; ajustes e jogos
// entram só os mais ligados à pergunta (por significado, se o assistente estiver instalado; senão por palavras).
const guide = require('./consultant-guide');
const details = require('./tweak-details');
const BOUND = { gpu: 'a placa de vídeo é o limite', cpu: 'o processador é o limite', cap: 'há um teto de FPS (V-Sync ou limitador)', balanced: 'processador e placa equilibrados' };
const date = v => new Date(v).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const STATUS = { none: 'sem efeito comprovado', harmful: 'NÃO RECOMENDADO', small: 'ganho pequeno' };

// a comparacao e calculada aqui: o modelo trocava a ordem ao comparar sozinho
const change = (label, before, now, unit = '') => (before == null || now == null ? null : before === now ? `${label} ficou em ${now}${unit}` : `${label} ${now > before ? 'subiu' : 'caiu'} de ${before} para ${now}${unit}`);
function compare(now, before) {
  const temp = c => c.sensorSummary?.temp?.max, st = c => c.eventCount ?? c.stutters;
  const parts = [change('FPS médio', before.fpsAvg, now.fpsAvg), change('1% low', before.fps1Low, now.fps1Low), change('o número de travadinhas', st(before), st(now)), change('a temperatura máxima da placa', temp(before), temp(now), ' °C')].filter(Boolean);
  return `Comparação já calculada, da captura anterior (${date(before.at)}) para a mais recente (${date(now.at)}): ${parts.join('; ')}.`;
}

// como uma captura é citada numa pergunta (o botão "Analisar com IA" escreve exatamente isto)
const captureRef = c => `captura "${c.name || c.process}" de ${date(c.at)}`;

// o que a captura mostra sobre a causa de um quadro lento: calculado aqui, o modelo culpava o gargalo geral
function cause({ ft, cpuBusy: c, gpuBusy: g }) {
  if (c == null || g == null) return '';
  const who = g >= ft * 0.7 ? 'a placa de vídeo ocupou quase todo esse tempo' : c >= ft * 0.7 ? 'o processador ocupou quase todo esse tempo' : 'nem CPU nem placa explicam esse tempo; a captura não mostra a causa';
  return ` (CPU ${c} ms, GPU ${g} ms: ${who})`;
}

function captureDocs(captures = [], question = '') {
  const asked = captures.find(c => question.includes(captureRef(c)));
  const last = asked ? [asked] : [...captures].reverse().slice(0, 3);
  const earlier = last[0] && !asked ? [...captures].reverse().slice(1).find(c => c.process === last[0].process) : null;
  return last.map((c, i) => {
    const s = c.eventCount ?? c.stutters;
    const parts = [`programa ${c.process}`, `${date(c.at)}`, c.seconds != null && `${c.seconds} s`, `FPS médio ${c.fpsAvg} FPS`, c.fps1Low != null && `1% low ${c.fps1Low} FPS`, c.fps01Low != null && `0,1% low ${c.fps01Low} FPS`, s != null && `${s} travadinhas`,
      BOUND[c.bound] && `análise: ${BOUND[c.bound]}`, c.sensorSummary?.temp && `temperatura máxima da placa durante esta captura ${c.sensorSummary.temp.max} °C`, c.sensorSummary?.limited && `placa limitada em ${c.sensorSummary.limited.pct}% do tempo (${c.sensorSummary.limited.main})`, c.ftP99 != null && `99% dos quadros levaram até ${c.ftP99} ms`, c.cpuBusy != null && c.gpuBusy != null && `por quadro, CPU ocupada ${c.cpuBusy} ms e GPU ocupada ${c.gpuBusy} ms`, c.note && `observação do usuário: ${c.note}`];
    const worst = i === 0 ? [...(c.events || [])].sort((a, b) => b.ft - a.ft).slice(0, 3).map(e => `aos ${e.t} s um quadro levou ${e.ft} ms${cause(e)}`) : [];
    if (worst.length) parts.push(`piores travadinhas: ${worst.join(', ')}`);
    return { tag: `C${i + 1}`, title: `Captura ${c.name || c.process}`, text: `${asked ? 'Captura PEDIDA pelo dono (fale só desta)' : i === 0 ? 'Captura MAIS RECENTE (use esta, salvo se pedirem comparação)' : 'Captura ANTIGA'}: ${parts.filter(Boolean).join('; ')}.${c.advice?.length ? ` Conclusão do analisador: ${c.advice.join(' ')}` : ''}${i === 0 && earlier ? ` ${compare(c, earlier)}` : ''}`, go: ['game'] };
  });
}

function fixedDocs({ captures, applied = {}, history = [] }, byId, question = '') {
  const out = captureDocs(captures, question);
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

// resultados dos testes [R#]: quem compara é o código
const METRICS = [['CPU', h => h.cpu, 'MB/s'], ['memória', h => h.mem, 'GB/s'], ['escrita no disco', h => h.write, 'MB/s'], ['leitura (cache)', h => h.read, 'MB/s'], ['atraso médio do timer', h => h.latency?.avg, 'ms', true]];
function benchCompare(now, old, name) {
  const parts = METRICS.map(([label, get, unit, lower]) => {
    const a = get(now), b = get(old); if (a == null || !b) return null;
    const pct = Math.round((a - b) / b * 1000) / 10, same = Math.abs(pct) < 3;
    return `${label} ${same ? `praticamente igual (${b} para ${a} ${unit})` : `${(pct < 0) === !!lower ? 'melhorou' : 'piorou'} ${Math.abs(pct)}% (${b} para ${a} ${unit})`}`;
  }).filter(Boolean);
  return ` Comparação já calculada com ${name} (${date(old.at)}): ${parts.join('; ')}.`;
}
const RESULTS = [
  ['R1', 'Teste de internet', /internet|\brede\b|\bping\b|conexao|bufferbloat|\blag\b/, 'network', d => d.tests.net, (r, prev) => `nota ${r.grade} (${r.description}). Ping em repouso ${r.idle.avg} ms com variação de ${r.idle.jitter} ms; download ${r.mbps.down} Mbps, a latência sobe ${r.downloadBloat} ms; upload ${r.mbps.up} Mbps, a latência sobe ${r.uploadBloat} ms. Conclusão do app: ${r.analysis?.summary} ${(r.analysis?.fix || []).join(' ')} O resultado varia entre execuções: um teste só não é conclusivo.${prev ? ` Teste anterior (${date(prev.at)}): nota ${prev.grade}, ping ${prev.idle.avg} ms.` : ''}`],
  ['R2', 'Ping rápido', /internet|\brede\b|\bping\b|conexao|\blag\b/, 'network', d => d.tests.quick, r => `${(r.results || []).map(x => (x.ok ? `${x.label}: ${x.avg} ms, variação ${x.jitter} ms, perda ${x.loss}%` : `${x.label}: sem resposta`)).join('; ')}.`],
  ['R3', 'Benchmark', /benchmark|desempenho|mais rapido|mais lento/, 'bench', d => d.bench, (r, prev, all) => {
    const base = all.find(h => h.base) || all[0];
    return `medição "${r.label}": CPU ${r.cpu} MB/s, memória ${r.mem} GB/s, escrita no disco ${r.write} MB/s, leitura (cache) ${r.read} MB/s, timer ${r.latency?.avg} ms; ${r.applied ?? 0} ajuste(s) aplicado(s) na hora.${prev ? benchCompare(r, base, 'a primeira medição') : ' É a única medição, não há com o que comparar.'}${prev && prev !== base ? benchCompare(r, prev, 'a anterior') : ''} São micro-testes sem valor de referência: não dizem se o PC é bom ou ruim nem se XMP/EXPO está ligado; o disco medido é um só; o timer depende dos programas abertos e uma diferença não prova efeito de ajuste.`;
  }],
  ['R4', 'Estresse térmico da CPU', /temperatura|estresse|stress|termic|esquent|aquec/, 'hardware', d => d.tests.stress, r => r.text],
  ['R5', 'Latência do sistema', /latencia|\bdpc\b|picot|estal|pausas/, 'hardware', d => d.tests.latency, r => r.text],
  ['R6', 'Verificação do Windows', /corromp|repar|\bsfc\b|\bdism\b|saude do windows|arquivos do windows|imagem do windows/, 'winhealth', d => d.tests.win, r => (r.results || []).map(x => `${x.name}: ${x.text}`).join(' ')],
];
const ALL_RESULTS = /(ultimos?|meus|dos|os) (testes|resultados)|(testes|resultados) que (eu )?(fiz|rodei)|historico de testes/;

function testDocs(questions, data) {
  const d = { tests: data.tests || {}, bench: data.bench || [] };
  const q = norm([...questions].reverse().find(x => ALL_RESULTS.test(norm(x)) || RESULTS.some(r => r[2].test(norm(x)))) || '');
  const all = ALL_RESULTS.test(q);
  return RESULTS.flatMap(([tag, title, re, page, get, text]) => {
    if (!all && !re.test(q)) return [];
    const list = get(d) || [], r = list.at(-1);
    if (!r) return all ? [] : [{ tag, title, text: `${title}: nenhum resultado registrado ainda.`, go: [page] }];
    return [{ tag, title, text: `${title}, feito em ${date(r.at)}: ${text(r, list.at(-2), list)}`, go: [page] }];
  });
}

// documentos que passam pela busca
function searchable({ games = [], applied = {} }, tweaks) {
  return [
    ...tweaks.filter(t => !t.dup).map(t => ({ tag: `T${t.id}`, title: t.nome, evidence: t.desc, go: ['tweaks', t.id], tweak: t,
      text: `Ajuste do catálogo #${t.id} ${t.nome} (${applied[t.id] ? 'APLICADO neste PC' : 'NÃO aplicado neste PC'}): ${t.desc}. Risco ${t.risk.toLowerCase()}: ${t.riskMsg}${STATUS[t.evidence] ? ` Avaliação: ${STATUS[t.evidence]}.` : ''}${t.remove?.trim() ? ' Tem o botão Reverter.' : ' Não tem como desfazer.'} Onde fica: menu Tweaks, categoria ${t.cat}; ligue o ajuste e clique em Aplicar na barra de baixo (o botão Reverter fica na mesma barra, não no cartão).` })),
    ...games.map((g, i) => ({ tag: `J${i + 1}`, title: g.name, evidence: `jogo instalado, ${g.kindLabel || ''}: configurações e dicas`, go: ['games'], game: g.name,
      text: `Jogo instalado: ${g.name}${g.kindLabel ? ` (${g.kindLabel})` : ''}.${g.disk ? ` Instalado na unidade ${g.disk.letter}:${g.disk.media ? `, que é um ${g.disk.media === 'SSD' ? 'SSD' : 'HD'}` : ''}.` : ' O app não sabe em qual unidade está instalado.'}${g.size ? ` Ocupa ${Math.round(g.size / 2 ** 30)} GB.` : ''}${g.advice?.length ? ` O app concluiu: ${g.advice.join(' ')}` : ''} Dicas do app: ${(g.tips || []).join(' ') || 'nenhuma específica para este jogo.'}` })),
  ];
}

const STOP = new Set('como para meu minha que uma dos das com sem nao quero posso esta isso qual quais fazer faz jogo ajuste tweak sobre'.split(' '));
function keywordRank(question, docs, n) {
  const words = [...new Set(norm(question).split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP.has(w)))].map(w => w.slice(0, 6));
  return docs.map(d => ({ d, s: words.reduce((a, w) => a + (norm(d.title).includes(w) ? 3 : 0) + (norm(d.evidence).includes(w) ? 1 : 0), 0) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.d.tag);
}

// citados pelo numero ou pelo nome do jogo entram sempre; o resto vem da busca
async function select(questions, data, tweaks, rank, context = '') {
  const byId = new Map(tweaks.map(t => [t.id, t])), docs = searchable(data, tweaks), q = questions.join('\n'), n = norm(q);
  const tags = new Set([...`${q}\n${context}`.matchAll(/#\s?(\d{1,3})\b/g)].map(m => `T${m[1].padStart(2, '0')}`).filter(t => byId.has(t.slice(1)))), cited = new Set(tags);
  // um repetido citado pelo número também tem ficha
  for (const id of [...cited].map(t => t.slice(1))) { const t = byId.get(id); if (t?.dup) docs.push({ tag: `T${id}`, title: t.nome, evidence: t.desc, go: ['tweaks', id], tweak: t, text: `Ajuste do catálogo #${id} ${t.nome} (repetido do #${t.dup}). Risco ${t.risk.toLowerCase()}: ${t.riskMsg}` }); }
  docs.filter(d => d.game && (n.includes(norm(d.game)) || n.includes(norm(d.game.split(':')[0])))).forEach(d => tags.add(d.tag));
  for (const question of questions.slice(-2).reverse()) {
    const found = (rank && await rank(question, docs, 4)) || keywordRank(question, docs, 4);
    found.forEach(t => tags.size < 7 && tags.add(t));
  }
  // ficha completa: até 4 citados pelo número, mais os 2 primeiros que a busca trouxe (o contexto é limitado)
  const picked = [...tags].filter(t => t[0] === 'T'), full = new Set([...[...cited].slice(0, 4), ...picked.filter(t => !cited.has(t)).slice(0, 2)]);
  const check = /check[- ]?up/.test(norm(q)) ? [{ tag: 'K1', title: 'Check-up', go: ['checkup'], text: data.checkup || 'Nenhum check-up registrado ainda.' }] : [];
  return [...check, ...fixedDocs(data, byId, questions.at(-1) || ''), ...testDocs(questions, data), ...guide.docs(questions, tweaks), ...docs.filter(d => tags.has(d.tag))].map(({ tag, title, text, go, tweak }) => ({ tag, title, text: tweak && full.has(tag) && details.text(tweak) ? `${text} Ficha completa: ${details.text(tweak)}` : text, go }));
}

// quadro "o que foi medido sobre isso": escolhido por palavras, sem IA. [palavras da pergunta, ids de achados, trechos do app]
const TOPICS = [
  [/check[- ]?up/, [], ['K1']],
  [/desligou|desligando|reinici(ou|ando)|tela azul|apagou|travou o (pc|computador)/, ['stab.crash', 'stab.unexpected', 'stab.whea', 'stab.gpu', 'hw.cpu.temp']],
  [/esquent|aquec|quente|temperatura|termic|estresse/, ['hw.cpu.temp', 'hw.gpu.temp', 'hw.gpu.throttle', 'hw.fans'], ['R4', 'C1']],
  [/ventoinha|cooler|\bfans?\b|poeira/, ['hw.fans', 'hw.cpu.temp', 'hw.gpu.temp']],
  [/\bram\b|memoria|xmp|expo/, ['perf.ram', 'mem.commit', 'mem.channels']],
  [/\bssd\b|\bhd\b|disco|espaco|armazenamento/, ['disk.health', 'disk.free']],
  [/corromp|imagem do windows|arquivo.*(sistema|quebrad)|repar|\bsfc\b|\bdism\b/, ['win.image', 'win.reboot', 'stab.crash', 'disk.health'], ['R6']],
  [/monitor|\bhz\b|taxa de atualizacao/, ['drv.refresh']],
  [/driver/, ['drv.gpu', 'drv.errors', 'stab.gpu']],
  [/antivirus|defender|virus|firewall|\buac\b/, ['sec.av', 'sec.uac', 'sec.fw']],
  [/internet|\bping\b|\bdns\b|\brede\b|lag/, ['net.dns', 'net.wifi'], ['R1', 'R2']],
  [/jogo|\bfps\b|travad|travando|captura|pubg|valorant/, [], ['C1']],
  [/benchmark/, [], ['R3']],
  [/mais rapido|mais lento|(melhorou|piorou) (o )?desempenho/, [], ['R3', 'A1', 'C1']],
  [/latencia do sistema|\bdpc\b|picot|estal/, [], ['R5']],
  [ALL_RESULTS, [], ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'C1', 'H1']],
  [/apliquei|aplicad|mudei no/, [], ['A1']],
  [/melhorou|piorou|historico|ultimos diagnosticos/, [], ['H1']],
];
const GENERAL = /como (esta|ta) (o )?meu|analis|recomend|urgente|o que (eu )?(faco|fazer|devo)|melhorar/;
const MAX_FACTS = 5, MAX_RESULTS = 8;
// perguntas sobre o uso do app ou sobre um ajuste: o quadro mostra o próprio guia ou catálogo
const GUIDE_Q = /\bonde\b|como (eu )?(uso|usar|faco|abro|ativo|ligo|aplico|aplicar|reverto|reverter|desfaco|desfazer)|\babas?\b|\btelas?\b|\bmenu\b|categoria|tipos? de ajustes?|(quais|que) (ajustes|tweaks)/;
const TWEAK_Q = /(para que serve|o que faz|explic).*(ajuste|tweak)|(ajuste|tweak) d[eao] /;

// findings: achados ja etiquetados do diagnostico; docs: trechos do app desta pergunta
function relevantFacts(questions, findings, docs = []) {
  for (const q of [...questions].reverse()) {   // pergunta de continuacao sem assunto usa a anterior
    const n = norm(q), hits = TOPICS.filter(t => t[0].test(n)), out = [];
    const max = ALL_RESULTS.test(n) ? MAX_RESULTS : MAX_FACTS;
    const add = x => { if (x && out.length < max && !out.some(o => o.tag === x.tag)) out.push(x); };
    const finding = f => ({ tag: f.tag, title: f.title, text: f.evidence });
    const doc = d => add({ tag: d.tag, title: d.title, text: d.text.split(' Ficha completa: ')[0] });   // a ficha ja vai no texto do sistema: repetir estouraria o contexto
    const asked = [...q.matchAll(/#\s?(\d{1,3})\b/g)].map(m => `T${m[1].padStart(2, '0')}`);
    asked.forEach(t => docs.filter(d => d.tag === t).forEach(doc));
    if (GUIDE_Q.test(n)) docs.filter(d => d.tag[0] === 'G').forEach(doc);
    if (!out.length && TWEAK_Q.test(n) && !hits.length) docs.filter(d => d.tag[0] === 'T').slice(0, 3).forEach(doc);
    if (!out.length && !/captura/.test(n)) docs.filter(d => d.tag[0] === 'J' && n.includes(norm(d.title))).forEach(doc);
    if (out.length) return out;
    // um achado por id antes de repetir (ex.: varios discos), para o quadro cobrir o assunto
    const lists = hits.flatMap(([, ids]) => ids.map(id => findings.filter(f => f.id === id || String(f.id).startsWith(`${id}.`))));
    const mixed = Array.from({ length: findings.length }, (_, i) => lists.map(l => l[i]).filter(Boolean)).flat();
    // problemas nunca ficam de fora por causa de itens que estao bem (um disco cheio sumia atras dos saudaveis)
    const wanted = [...new Set(hits.flatMap(([, , tags = []]) => tags))].map(t => docs.find(x => x.tag === t)).filter(Boolean);
    wanted.filter(d => d.tag[0] === 'R').forEach(doc);
    mixed.sort((a, b) => (a.sev === 'ok') - (b.sev === 'ok')).forEach(f => add(finding(f)));
    wanted.forEach(doc);
    // "e o que eu faço?" continua o assunto anterior em vez de listar tudo
    if (!out.length && GENERAL.test(n) && !(questions.length > 1 && q === questions.at(-1) && /^e /.test(n))) findings.filter(f => f.sev === 'critical' || f.sev === 'warn').forEach(f => add(finding(f)));
    if (out.length) return out;
  }
  return [];
}

module.exports = { testDocs, relevantFacts, select, captureDocs, fixedDocs, searchable, keywordRank };
