const $ = id => document.getElementById(id);
const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
window.overlay.onBanner(s => {
  const rounds = s.rounds > 1 ? ` · rodada ${s.round} de ${s.rounds}` : '';
  const v = {
    countdown: () => [`Começando em ${s.left}…${rounds}`, '', 'Volte ao jogo', 0],
    recording: () => ['Capturando desempenho', s.duration ? `${mmss(s.elapsed)} / ${mmss(s.duration)}` : mmss(s.elapsed), `${s.duration ? 'Aperte o atalho para encerrar antes' : 'Aperte o atalho de novo para encerrar'}${rounds}`, s.duration ? s.elapsed / s.duration * 100 : 100],
    processing: () => ['Processando a captura…', '', 'Calculando percentis e travadinhas', 100],
    done: () => [`Captura salva · ${s.fpsAvg} FPS médios · 1% low ${s.fps1Low}`, '', 'Veja os detalhes no Analisador de jogo', 100],
    error: () => ['Não foi possível capturar', '', s.message, 0],
  }[s.phase];
  if (!v) return;
  const [title, time, sub, pct] = v();
  $('box').className = s.phase; $('title').textContent = title; $('time').textContent = time; $('sub').textContent = sub; $('sub').title = sub;
  $('fill').style.width = `${Math.min(100, pct)}%`; $('bar').hidden = s.phase !== 'recording';
});
