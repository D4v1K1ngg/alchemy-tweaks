// Descrição detalhada de cada ajuste (data/details/*.md). Não aparece nas telas: é o que a IA lê para saber o que
// cada um faz, o que pode trazer de bom e de ruim, para quem vale e como voltar atrás.
const fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', 'data', 'details');
const FIELDS = [['FAZ', 'faz'], ['BOM', 'bom'], ['MAL', 'mal'], ['PARA QUEM', 'quem']];

function parse(text) {
  const out = {};
  for (const block of String(text).replace(/\r/g, '').split(/^## /m).slice(1)) {
    const [head, ...lines] = block.split('\n'), d = {};
    for (const line of lines) { const m = line.match(/^(FAZ|BOM|MAL|PARA QUEM): (.+)$/); if (m) d[FIELDS.find(f => f[0] === m[1])[1]] = m[2].trim(); }
    out[head.trim()] = d;
  }
  return out;
}
let cache = null;
const all = () => (cache ||= Object.assign({}, ...fs.readdirSync(DIR).filter(f => f.endsWith('.md')).sort().map(f => parse(fs.readFileSync(path.join(DIR, f), 'utf8')))));

// como voltar atrás: o app guarda o valor anterior (data/capture.ps1), menos no que estes ajustes mudam por fora disso
// (netsh de TCP, TRIM pelo fsutil e remoção de app)
const PARTIAL = new Set(['17', '18', '46', '64', '72', '104']);
const UNDO = { previous: 'o botão Reverter devolve o valor que existia antes (se foi aplicado antes da versão 5.15, volta ao padrão)', default: 'o botão Reverter não recupera tudo: parte volta ao padrão, não necessariamente ao que você tinha', none: 'NÃO tem como desfazer pelo app' };
const undoOf = t => (!String(t.remove || '').trim() ? 'none' : PARTIAL.has(t.id) ? 'default' : 'previous');

function text(t) {
  const d = all()[t.id]; if (!d) return '';
  return `O que faz: ${d.faz} Pontos bons: ${d.bom} Riscos e pontos ruins: ${d.mal} Para quem: ${d.quem} Voltar atrás: ${UNDO[undoOf(t)]}.`;
}

module.exports = { parse, all, text, undoOf };
