// Capturas da tela Configurar PC: exportar, checklist de backup e relatorio antes/depois (simulado). Uso: node tools/shot-setup.js [pasta]
const { spawn } = require('child_process'); const path = require('path'), os = require('os'), fs = require('fs');
const out = process.argv[2] || path.join(os.tmpdir(), 'alchemy-setup'); fs.mkdirSync(out, { recursive: true });
const f = n => path.join(out, n);
const rep = "const P=Pages.setup.state; const ar=n=>['Desempenho','Armazenamento','Windows'].map((x,i)=>({name:x,score:n+i*5})); P.profile={tweaks:[],apps:[]}; P.plan={notes:[],from:null,steps:[{id:'tweaks',label:'Aplicar tweaks',items:[{id:'89',nome:'Limpar Temp',on:true}]}]}; P.report={before:{overall:78,areas:ar(60)},after:{overall:84,areas:ar(66)},changes:{resolved:[{title:'Modo de Jogo desligado'}],added:[]},pm:{process:'cs2.exe',fpsAvg:310,fps1Low:190}}; P.mode='plan'; go('setup')";
const shots = [{ js: "go('setup')", wait: 800, file: f('s1.png') }, { js: "document.querySelector('#st-backup').click()", wait: 22000, file: f('s3.png') }, { js: rep, wait: 1200, file: f('s4.png') }];
spawn(require('electron'), [path.join(__dirname, '..')], { env: { ...process.env, ALCHEMY_NO_LHM: '1', ALCHEMY_SHOTS: JSON.stringify(shots) }, stdio: 'ignore' }).on('close', () => console.log(out));
