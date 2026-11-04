// Recomendacao por hardware: notebook/desktop, HDD/SSD, pouca RAM, GPU e Windows 10 mudam o que e sugerido.
const assert = require('assert');
const { recommend } = require('../src/recommend'), { profiles, byId } = require('../src/engine');

const desk = { laptop: false, sysMedia: 'SSD', ramGB: 32, gpuVendor: 'NVIDIA', build: 26100 };
const a = recommend(desk, []);
assert.strictEqual(a.base, 'Agressivo');
assert(a.ids.includes('140') === true || profiles.Agressivo.includes('140'));
assert(!a.ids.includes('93'), 'desktop NVIDIA nao deve receber ajuste de shader AMD');
assert(a.ids.includes('146') && a.ids.includes('144'), 'desktop no cabo recebe EEE e USB');

const lap = recommend({ ...desk, laptop: true }, []);
assert.strictEqual(lap.base, 'Leve');
for (const id of ['06', '42', '144', '145']) assert(!lap.ids.includes(id), `notebook nao deve receber #${id}`);

const hdd = recommend({ ...desk, sysMedia: 'HDD' }, []);
for (const id of ['02', '99', '100', '18']) assert(!hdd.ids.includes(id), `HDD nao deve receber #${id}`);
assert(hdd.exclude.some(e => e.id === '02' && /HDD/.test(e.why)));

const low = recommend({ ...desk, ramGB: 8 }, []);
assert(!low.ids.includes('02') && !low.ids.includes('05'));

const w10 = recommend({ ...desk, build: 19045 }, []);
for (const id of ['35', '36', '37']) assert(!w10.ids.includes(id), `Windows 10 nao deve receber #${id}`);

const wifi = recommend(desk, [{ id: 'net.wifi', title: 'Conectado por Wi‑Fi', sev: 'info', evidence: '' }]);
assert(!wifi.ids.includes('146') && !wifi.ids.includes('144'), 'Wi-Fi nao recebe ajustes de Ethernet/USB-cabo');

const dns = recommend(desk, [{ id: 'net.dns', sev: 'info', evidence: 'x. O 1.1.1.1 responde 63% mais rápido que o seu.' }, { id: 'disk.trim', sev: 'warn' }, { id: 'win.temp', sev: 'info' }]);
for (const id of ['147', '18', '89']) assert(dns.ids.includes(id), `achado deveria sugerir #${id}`);

for (const r of [a, lap, hdd, low, w10, wifi, dns]) for (const id of r.ids) { const t = byId.get(id); assert(t && t.evidence !== 'none' && t.evidence !== 'harmful', `#${id} placebo/perigoso na recomendacao`); }
console.log(`ok: desktop=${a.ids.length} notebook=${lap.ids.length} hdd=${hdd.ids.length} ram8=${low.ids.length} win10=${w10.ids.length} wifi=${wifi.ids.length}`);
