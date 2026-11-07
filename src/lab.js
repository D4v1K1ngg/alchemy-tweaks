// Laboratorio A/B: compara medicoes ANTES e DEPOIS de aplicar tweaks e diz se a diferenca esta acima do ruido.
// Aqui so ha estatistica e o historico das sessoes; as medicoes vem do benchmark do app ou do PresentMon.
const fs = require('fs');

// metricas por modo: [chave, rotulo, unidade, menorEhMelhor]
const METRICS = {
  bench: [['cpu', 'CPU (SHA-256, 1 núcleo)', 'MB/s', false], ['mem', 'Cópia de memória', 'GB/s', false], ['write', 'Escrita em disco', 'MB/s', false], ['latAvg', 'Precisão do timer (média)', 'ms', true], ['latP99', 'Precisão do timer (p99)', 'ms', true]],
  game: [['fpsAvg', 'FPS médio', 'FPS', false], ['fps1Low', '1% low', 'FPS', false], ['ftP99', 'Frametime p99', 'ms', true]],
};
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const sd = a => (a.length < 2 ? 0 : Math.sqrt(a.reduce((s, v) => s + (v - mean(a)) ** 2, 0) / (a.length - 1)));
const r2 = x => Math.round(x * 100) / 100;

// uma metrica: melhora so conta se passar de 2 erros-padrao E de 2% (o que for maior)
function compareMetric(before, after, lowerBetter, minPct = 2) {
  const a = before.filter(Number.isFinite), b = after.filter(Number.isFinite);
  if (a.length < 2 || b.length < 2) return { verdict: 'poucos', n: [a.length, b.length] };
  const ma = mean(a), mb = mean(b), se = Math.sqrt(sd(a) ** 2 / a.length + sd(b) ** 2 / b.length);
  const diff = lowerBetter ? ma - mb : mb - ma, limit = Math.max(2 * se, Math.abs(ma) * minPct / 100);
  const verdict = diff > limit ? 'melhor' : diff < -limit ? 'pior' : 'igual';
  return { verdict, before: { mean: r2(ma), sd: r2(sd(a)) }, after: { mean: r2(mb), sd: r2(sd(b)) }, deltaPct: ma ? r2(diff / Math.abs(ma) * 100) : null, noisePct: ma ? r2(se / Math.abs(ma) * 100) : null };
}

function analyze(mode, before, after) {
  const rows = METRICS[mode].map(([k, label, unit, low]) => ({ key: k, label, unit, lowerBetter: low, ...compareMetric(before.map(s => s[k]), after.map(s => s[k]), low) }));
  const ok = rows.filter(r => r.verdict !== 'poucos'), up = ok.filter(r => r.verdict === 'melhor').length, down = ok.filter(r => r.verdict === 'pior').length;
  const noisy = ok.some(r => r.noisePct > 5);
  const overall = !ok.length ? 'poucos' : up && !down ? 'melhor' : down && !up ? 'pior' : up && down ? 'misto' : 'igual';
  const text = {
    melhor: 'Melhora medida: a diferença passou do ruído da medição.',
    pior: 'Piorou: a diferença passou do ruído, para pior. Considere reverter.',
    misto: 'Resultado misto: algumas métricas melhoraram e outras pioraram.',
    igual: noisy ? 'Inconclusivo: a medição oscilou muito (feche outros programas e repita).' : 'Sem diferença mensurável nesta medição. O ajuste pode ajudar de formas que estas métricas não captam, mas não há prova de ganho.',
    poucos: 'Medições insuficientes: faça pelo menos 2 rodadas antes e depois.',
  }[overall];
  return { overall, text, rows };
}

const read = f => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return { current: null, history: [] }; } };
const write = (f, d) => fs.writeFileSync(f, JSON.stringify({ current: d.current, history: (d.history || []).slice(-20) }, null, 2));

module.exports = { METRICS, compareMetric, analyze, read, write };
