// Capturas da tela Configurar PC (home, exportar). Uso: node tools/shot-setup.js [pasta]
const { spawn } = require('child_process'); const path = require('path'), os = require('os'), fs = require('fs');
const out = process.argv[2] || path.join(os.tmpdir(), 'alchemy-setup'); fs.mkdirSync(out, { recursive: true });
const shots = [{ js: "go('setup')", wait: 800, file: path.join(out, 's1.png') }, { js: "document.querySelector('#st-export').click()", wait: 12000, file: path.join(out, 's2.png') }];
spawn(require('electron'), [path.join(__dirname, '..')], { env: { ...process.env, ALCHEMY_NO_LHM: '1', ALCHEMY_SHOTS: JSON.stringify(shots) }, stdio: 'ignore' }).on('close', () => console.log(out));
