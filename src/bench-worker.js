// Executa os micro-benchmarks num processo Node separado (ELECTRON_RUN_AS_NODE) para nao travar a interface.
// Cada linha de saida: {"step":"cpu","value":..., ...}. Nada fora da pasta temporaria e tocado.
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');

const out = o => process.stdout.write(JSON.stringify(o) + '\n');
const now = () => Number(process.hrtime.bigint()) / 1e6;   // ms
const r1 = x => Math.round(x * 10) / 10;
const r2 = x => Math.round(x * 100) / 100;

function cpu() {            // throughput de SHA-256 em 1 nucleo (MB/s) por ~2 s
  const buf = Buffer.alloc(4 * 1024 * 1024, 7); let bytes = 0; const t0 = now();
  while (now() - t0 < 2000) { crypto.createHash('sha256').update(buf).digest(); bytes += buf.length; }
  return r1(bytes / 1048576 / ((now() - t0) / 1000));
}

function mem() {            // copia de memoria (GB/s): 64 MB x varias passadas, ~1.5 s
  const a = Buffer.alloc(64 * 1024 * 1024, 1), b = Buffer.alloc(a.length); let bytes = 0; const t0 = now();
  while (now() - t0 < 1500) { a.copy(b); bytes += a.length; }
  return r1(bytes / 1073741824 / ((now() - t0) / 1000));
}

function disk() {           // escrita sequencial com fsync + leitura (a leitura pode vir do cache do SO)
  const file = path.join(os.tmpdir(), `alchemy-bench-${process.pid}.bin`), chunk = Buffer.alloc(1024 * 1024, 5), total = 256;
  try {
    const fd = fs.openSync(file, 'w'); const t0 = now();
    for (let i = 0; i < total; i++) fs.writeSync(fd, chunk);
    fs.fsyncSync(fd); fs.closeSync(fd);
    const write = total / ((now() - t0) / 1000);
    const fr = fs.openSync(file, 'r'); const t1 = now(); const rb = Buffer.alloc(chunk.length);
    while (fs.readSync(fr, rb, 0, rb.length, null) > 0);
    fs.closeSync(fr);
    return { write: r1(write), read: r1(total / ((now() - t1) / 1000)) };
  } finally { try { fs.unlinkSync(file); } catch {} }
}

async function latency() {  // atraso real de setTimeout(1): mede a precisao do timer/escalonador (ms)
  const s = []; const end = now() + 4000;
  while (now() < end) { const t = now(); await new Promise(r => setTimeout(r, 1)); s.push(now() - t); }
  s.sort((x, y) => x - y);
  return { avg: r2(s.reduce((a, b) => a + b, 0) / s.length), p99: r2(s[Math.floor(s.length * 0.99)]), max: r2(s.at(-1)), samples: s.length };
}

(async () => {
  out({ step: 'cpu', cpu: cpu() });
  out({ step: 'mem', mem: mem() });
  out({ step: 'disk', ...disk() });
  out({ step: 'latency', latency: await latency() });
  out({ step: 'done' });
})();
