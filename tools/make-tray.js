// Gera assets/tray.png (32x32) e build/icon.png (256x256, icone do executavel): a mesma marca do app (gradiente dourado/violeta com miolo escuro). Uso: node tools/make-tray.js
const zlib = require('zlib'), fs = require('fs'), path = require('path');
function gen(N, file) {
const px = Buffer.alloc(N * N * 4), k = N / 32;
const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const cx = (x + 0.5) / k - 16, cy = (y + 0.5) / k - 16, r = Math.max(Math.abs(cx), Math.abs(cy));
  const rr = Math.hypot(Math.max(0, Math.abs(cx) - 8), Math.max(0, Math.abs(cy) - 8));       // quadrado arredondado
  const i = (y * N + x) * 4; let c = [0, 0, 0, 0];
  if (rr <= 7.5 && r <= 15.7) {
    const t = (x + y) / (2 * N), g = t < 0.5 ? mix([246, 212, 122], [232, 182, 76], t * 2) : mix([232, 182, 76], [124, 108, 240], (t - 0.5) * 2);
    c = [...g, 255];
    if (Math.hypot(Math.max(0, Math.abs(cx) - 3), Math.max(0, Math.abs(cy) - 3)) <= 4.5) c = [11, 14, 20, 255];   // miolo
  }
  px.set(c, i);
}
const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc = b => { let c = -1; for (const v of b) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
const raw = Buffer.concat(Array.from({ length: N }, (_, y) => Buffer.concat([Buffer.from([0]), px.subarray(y * N * 4, (y + 1) * N * 4)])));
const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(N, 0); ihdr.writeUInt32BE(N, 4); ihdr[8] = 8; ihdr[9] = 6;
fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
console.log(file, 'gerado');
}
fs.mkdirSync(path.join(__dirname, '..', 'build'), { recursive: true });
gen(32, path.join(__dirname, '..', 'assets', 'tray.png'));
gen(256, path.join(__dirname, '..', 'build', 'icon.png'));
