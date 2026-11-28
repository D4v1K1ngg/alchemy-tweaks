// Captura todas as telas do app numa unica execucao (auditoria visual). Uso: node tools/screens.js [pasta-de-saida] [pagina ...]
// O app abre uma janela por alguns segundos; as paginas que leem o sistema esperam o scan terminar antes da captura.
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');

const out = process.argv[2] || path.join(os.tmpdir(), 'alchemy-shots');
fs.mkdirSync(out, { recursive: true });
const WAIT = { home: 6000, setup: 2500, diag: 1500, hardware: 4500, gamemode: 2500, game: 3500, games: 3500, overlay: 2000, lab: 2500, tweaks: 2500, network: 9000, usb: 8000, apps: 25000, cleanup: 8000, winhealth: 2500, advanced: 3500, bench: 2500, docs: 2500 };
const only = process.argv.slice(3), pages = Object.keys(WAIT).filter(p => !only.length || only.includes(p));
const shots = pages.map(p => ({ js: `go('${p}')`, wait: WAIT[p], file: path.join(out, p + '.png') }));
const electron = require('electron');
const child = spawn(electron, [path.join(__dirname, '..'), `--user-data-dir=${path.join(out, 'ud')}`], { env: { ...process.env, ALCHEMY_SHOTS: JSON.stringify(shots) }, stdio: ['ignore', 'ignore', 'pipe'] });
child.stderr.on('data', d => { const t = String(d); if (/SHOT-ERR/.test(t)) process.stderr.write(t); });
child.on('close', () => console.log(pages.map(p => `${fs.existsSync(path.join(out, p + '.png')) ? 'ok' : 'FALTOU'} ${p}`).join('\n') + `\n${out}`));
