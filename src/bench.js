// Benchmark antes/depois: roda o worker, guarda o historico em JSON e compara com a primeira medicao (baseline).
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

let running = false;
const MAX_HISTORY = 30;

function read(file) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return []; } }

function run(emit) {
  if (running) return Promise.reject(new Error('Já existe um benchmark em andamento.'));
  running = true;
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [path.join(__dirname, 'bench-worker.js')], { env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' }, windowsHide: true });
    const result = {}; let buf = '';
    p.stdout.on('data', d => {
      buf += d; const parts = buf.split('\n'); buf = parts.pop();
      for (const l of parts) { try { const o = JSON.parse(l); emit(o); if (o.step !== 'done') Object.assign(result, o), delete result.step; } catch {} }
    });
    p.on('error', e => { running = false; reject(e); });
    p.on('close', code => { running = false; code === 0 && result.cpu != null ? resolve(result) : reject(new Error('O benchmark terminou com erro.')); });
  });
}

// Em metricas "maior e melhor" (cpu, mem, disco) delta% positivo = melhorou; em latencia, menor e melhor.
function compare(cur, base) {
  if (!base) return null;
  const pct = (a, b, lowerBetter) => (b ? Math.round(((lowerBetter ? b - a : a - b) / b) * 1000) / 10 : null);
  return { cpu: pct(cur.cpu, base.cpu), mem: pct(cur.mem, base.mem), write: pct(cur.write, base.write), read: pct(cur.read, base.read),
    latAvg: pct(cur.latency.avg, base.latency.avg, true), latP99: pct(cur.latency.p99, base.latency.p99, true) };
}

function save(file, label, result, appliedCount) {
  const hist = read(file);
  hist.push({ id: Date.now(), label: String(label || '').slice(0, 40) || `Medição ${hist.length + 1}`, at: new Date().toISOString(), applied: appliedCount, ...result });
  while (hist.length > MAX_HISTORY) hist.splice(hist[0].base ? 1 : 0, 1);   // nunca descarta a baseline
  if (hist.length === 1) hist[0].base = true;
  fs.writeFileSync(file, JSON.stringify(hist, null, 2));
  return hist;
}

const withDeltas = hist => { const base = hist.find(h => h.base) || hist[0]; return hist.map(h => ({ ...h, delta: h === base ? null : compare(h, base) })); };

module.exports = { run, read, save, compare, withDeltas };
