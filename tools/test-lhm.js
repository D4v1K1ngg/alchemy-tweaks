// Sensores avancados: resumo de uma leitura de exemplo (CPU AMD + GPU NVIDIA + GPU AMD + placa-mae) e degradacao sem a DLL.
const assert = require('assert');
const lhm = require('../src/lhm');

const raw = [
  { hw: 'AMD Ryzen 7 7800X3D', type: 'Cpu', s: [{ t: 'Temperature', n: 'Core (Tctl/Tdie)', v: 61.5 }, { t: 'Temperature', n: 'CCD1 (Tdie)', v: 55 }, { t: 'Temperature', n: 'Core #1', v: 50 }, { t: 'Temperature', n: 'Core #2', v: 58.5 },
    { t: 'Power', n: 'Package', v: 48.2 }, { t: 'Load', n: 'CPU Total', v: 12 }] },
  { hw: 'NVIDIA GeForce RTX 3060 Ti', type: 'GpuNvidia', s: [{ t: 'Temperature', n: 'GPU Core', v: 54 }, { t: 'Load', n: 'GPU Core', v: 3 }, { t: 'Clock', n: 'GPU Core', v: 1695 }, { t: 'Power', n: 'GPU Package', v: 62 }, { t: 'Control', n: 'GPU Fan', v: 0 }] },
  { hw: 'AMD Radeon RX 7800 XT', type: 'GpuAmd', s: [{ t: 'Temperature', n: 'GPU Core', v: 71 }, { t: 'Load', n: 'GPU Core', v: 88 }, { t: 'Fan', n: 'GPU Fan', v: 1450 }] },
  { hw: 'Gigabyte X670', type: 'Motherboard', s: [] },
  { hw: 'Nuvoton NCT6798D', type: 'SuperIO', s: [{ t: 'Fan', n: 'Fan #1', v: 820 }, { t: 'Fan', n: 'Fan #2', v: 1100 }, { t: 'Temperature', n: 'System', v: 36 }, { t: 'Temperature', n: 'VRM MOS', v: 49 }] },
];
const r = lhm.summarize(raw);
assert.strictEqual(r.cpu.temp, 61.5); assert.strictEqual(r.cpu.tempName, 'Core (Tctl/Tdie)'); assert.strictEqual(r.cpu.hottestCore, 58.5);
assert.strictEqual(r.cpu.power, 48.2); assert.strictEqual(r.cpu.load, 12);
assert.deepStrictEqual(r.gpus.map(g => [g.vendor, g.temp, g.util]), [['Nvidia', 54, 3], ['Amd', 71, 88]]);
assert.strictEqual(r.gpus[1].fanRpm, 1450);
assert.deepStrictEqual(r.fans.map(f => f.rpm), [820, 1100], 'ventoinhas da GPU nao entram na lista da placa-mae');
assert.deepStrictEqual(r.board.map(b => b.name), ['System', 'VRM MOS']);
// CPU Intel: prefere "CPU Package"
assert.strictEqual(lhm.summarize([{ hw: 'Intel Core i7', type: 'Cpu', s: [{ t: 'Temperature', n: 'Core #1', v: 70 }, { t: 'Temperature', n: 'CPU Package', v: 75 }] }]).cpu.temp, 75);
assert.deepStrictEqual(lhm.summarize(null), { cpu: null, gpus: [], fans: [], board: [] });
// parse: erro do PowerShell vira mensagem util; lixo vira "nao responderam"
assert(/Falha ao iniciar/.test(lhm.parse('{"error":"Could not load file"}').reason));
assert.strictEqual(lhm.parse('lixo').available, false);
assert.strictEqual(lhm.parse(JSON.stringify(raw)).available, true);
console.log('resumo e parse OK');

(async () => {
  console.log('instalado:', lhm.installed(), lhm.installed() ? JSON.stringify(lhm.info()) : '(rode npm run get-sensors -- --yes para instalar)');
  const o = await lhm.readOnce();
  console.log('leitura real:', o.available ? `CPU ${o.cpu?.temp} °C · ${o.fans.length} ventoinha(s) · ${o.gpus.length} GPU(s)` : o.reason);
  if (!lhm.installed()) { assert.strictEqual(o.available, false); assert(/get-sensors/.test(o.reason)); assert.strictEqual(lhm.current().available, false); }
  console.log('OK');
})().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
