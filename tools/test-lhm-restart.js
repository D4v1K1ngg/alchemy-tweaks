// Sensores: parar e ligar em seguida (trocar de tela) não pode deixar o processo novo sem script nem solto.
const assert = require('assert'), cp = require('child_process'), fs = require('fs'), path = require('path'), { EventEmitter } = require('events');
const made = [];
cp.spawn = (_c, args) => { const p = new EventEmitter(); p.stdout = new EventEmitter(); p.file = args.at(-1); p.killed = false; p.kill = () => (p.killed = true); made.push(p); return p; };
const DLL = path.join(__dirname, '..', 'vendor', 'lhm', 'LibreHardwareMonitorLib.dll'), exists = fs.existsSync;
fs.existsSync = f => (f === DLL ? true : exists(f)); delete process.env.ALCHEMY_NO_LHM;   // nada é carregado: o PowerShell é falso
const L = require('../src/lhm');
L.start(); L.stop(); L.start();
const [old, now] = made;
assert(old.killed && old.file !== now.file);
old.stdout.emit('data', 'lixo\n'); old.emit('close');
assert(exists(now.file), 'o processo antigo apagou o script do novo');
assert(L.current().pending, 'a saída do processo antigo foi usada');
now.stdout.emit('data', '[{"hw":"CPU","type":"Cpu","s":[{"t":"Temperature","n":"Core (Tctl/Tdie)","v":55}]}]\n');
assert.strictEqual(L.current().cpu.temp, 55);
L.stop(); assert(now.killed && L.current().pending);
now.emit('close'); fs.rmSync(old.file, { force: true }); fs.rmSync(now.file, { force: true });
console.log('lhm restart OK');
