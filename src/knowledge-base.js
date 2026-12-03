// Base de conhecimento técnico (data/knowledge/*.md): artigos curtos que só a IA lê. A busca escolhe poucos por pergunta
// (o contexto do modelo é pequeno) e o diagnóstico puxa o artigo do problema encontrado. A tela mostra título e fonte.
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', 'data', 'knowledge');
const SECTIONS = { SINTOMA: 'Sintoma', CAUSAS: 'Causas prováveis', CONFIRMAR: 'Como confirmar', CORRIGIR: 'Como corrigir', EVITAR: 'O que não fazer' };
const MAX = 2;

function parse(text) {
  return String(text).replace(/\r/g, '').split(/^## /m).slice(1).map(block => {
    const [head, ...lines] = block.split('\n'), [tag, title] = head.split('|').map(s => s.trim()), a = { tag, title, words: [], findings: [], source: '', body: [] };
    for (const line of lines) {
      const m = line.match(/^([A-Z]+): (.+)$/); if (!m) continue;
      const [, key, value] = m;
      if (key === 'PALAVRAS') a.words = value.split(',').map(s => s.trim()).filter(Boolean);
      else if (key === 'ACHADOS') a.findings = value.split(',').map(s => s.trim()).filter(Boolean);
      else if (key === 'FONTE') a.source = value.trim();
      else if (SECTIONS[key]) a.body.push(`${SECTIONS[key]}: ${value.trim()}`);
    }
    a.body = a.body.join(' ');
    return a;
  });
}
let cache = null;
const all = () => (cache ||= fs.readdirSync(DIR).filter(f => f.endsWith('.md')).sort().flatMap(f => parse(fs.readFileSync(path.join(DIR, f), 'utf8'))).sort((a, b) => a.tag.localeCompare(b.tag)));
const get = tag => all().find(a => a.tag === tag) || null;

const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const STOP = new Set('como para meu minha que uma dos das com sem nao quero posso esta isso qual quais fazer faz sobre meu pc computador windows quando depois muito pode ser estou ficou tem por mais ele ela voce acha jogo jogos recomenda'.split(' '));
const stems = s => [...new Set(norm(s).replace(/\bme conta(r)?\b/g, ' ').split(/[^a-z0-9]+/).filter(w => w.length > 2 && !STOP.has(w)).map(w => w.slice(0, 5)))];
// busca por palavras (sem o componente de busca): frase de PALAVRAS vale mais; exige um sinal claro, para não empurrar artigo à toa
function keywords(question, list = all()) {
  const q = norm(question), mine = stems(question);
  return list.map(a => {
    const phrases = a.words.filter(w => q.includes(norm(w))).length, title = stems(a.title), key = stems(a.words.join(' '));
    return { a, s: phrases * 5 + mine.filter(w => title.includes(w)).length * 2 + mine.filter(w => key.includes(w)).length };
  }).filter(x => x.s >= 3).sort((x, y) => y.s - x.s).map(x => x.a);
}

// o que o diagnóstico achou de errado, quando a pergunta é sobre o PC em geral
const GENERAL = /como (esta|ta|anda) (o )?meu|analis|o que (eu )?(faco|fazer|devo)|melhorar|problema|errado|resolver|corrigir|urgente/;
function fromFindings(question, findings = []) {
  if (!GENERAL.test(norm(question))) return [];
  const bad = findings.filter(f => f.sev === 'critical' || f.sev === 'warn').sort((a, b) => (b.sev === 'critical') - (a.sev === 'critical'));
  return bad.flatMap(f => all().filter(a => a.findings.some(id => String(f.id).startsWith(id))).slice(0, 1));
}

// rank(question, docs, n) é a busca por significado (opcional); devolve null quando não dá para usá-la
async function select(questions, findings = [], rank = null) {
  const out = [], add = a => { if (a && out.length < MAX && !out.includes(a)) out.push(a); };
  const last = questions.at(-1) || '';
  const cited = [...last.matchAll(/\bN(\d{2,3})\b/gi)].map(m => get(`N${m[1]}`));
  cited.forEach(add);
  // pergunta de continuação sem assunto usa a anterior
  for (const q of [...questions].reverse()) {
    const words = keywords(q);
    const meaning = rank && await rank(q, all().map(a => ({ tag: a.tag, title: a.title, evidence: `${a.words.join(', ')}. ${a.body.slice(0, 300)}` })), 3);
    // palavra exata do assunto vem primeiro; o significado completa
    words.slice(0, 1).forEach(add);
    (meaning || []).map(get).forEach(add);
    words.forEach(add);
    if (out.length) break;
  }
  fromFindings(last, findings).forEach(add);
  return out.map(a => ({ tag: a.tag, title: a.title, source: a.source, text: `${a.title}. ${a.body}${a.source ? '' : ' (Orientação geral, sem fonte conferida.)'}` }));
}

module.exports = { parse, all, get, select, keywords, MAX };
