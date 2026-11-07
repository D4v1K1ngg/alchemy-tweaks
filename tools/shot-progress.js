// Captura a tela de progresso simulada (andamento e resumo com falhas) sem aplicar nada. Uso: node tools/shot-progress.js [pasta]
const { spawn } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');
const out = process.argv[2] || path.join(os.tmpdir(), 'alchemy-progress'); fs.mkdirSync(out, { recursive: true });
const start = `Progress.open({ title: 'Aplicando 12 tweaks', total: 12, unit: 'Tweaks' }); Progress.set({ pct: 0, restartClock: true, label: 'Aplicando tweaks…' });
  [1, 2, 3, 4, 5].forEach(i => setTimeout(() => { Progress.log('#0' + i + ' Tweak de exemplo ' + i, i !== 3, i === 3 ? 'Acesso negado ao registro' : ''); Progress.set({ done: i, label: 'Aplicando: Tweak de exemplo ' + (i + 1), sub: 'Tweak ' + (i + 1) + ' de 12 · #0' + (i + 1) }); }, i * 900));`;
const shots = [
  { js: start, wait: 6200, file: path.join(out, 'andamento.png') },
  { js: "Progress.finish({ ok: false, title: 'Aplicação concluída', text: '11 concluído(s), 1 com falha', rows: [{ text: '#03 Tweak de exemplo 3', detail: 'Acesso negado ao registro' }] })", wait: 800, file: path.join(out, 'resumo.png') },
  { js: "Progress.close(); Progress.open({ title: 'Reparando a imagem do Windows', unit: 'Etapas' }); Progress.set({ label: 'DISM /RestoreHealth', sub: 'Pode levar de 5 a 30 min' })", wait: 1500, file: path.join(out, 'indeterminado.png') },
];
const child = spawn(require('electron'), [path.join(__dirname, '..')], { env: { ...process.env, ALCHEMY_SHOTS: JSON.stringify(shots) }, stdio: 'ignore' });
child.on('close', () => console.log(shots.map(s => `${fs.existsSync(s.file) ? 'ok' : 'FALTOU'} ${path.basename(s.file)}`).join('\n') + '\n' + out));
