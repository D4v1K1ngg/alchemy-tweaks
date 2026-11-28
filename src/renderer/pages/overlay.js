(() => {
const O = { st: null };
let root;
const NAMES = { fps: ['FPS', 'Quadros por segundo do jogo'], low1: ['1% low', 'Pior 1% dos quadros nos últimos 10 s'], graph: ['Gráfico de frametime', 'Mostra as travadinhas'], cpu: ['Uso de CPU', ''], ram: ['Memória RAM', ''], gpu: ['Uso de GPU', 'Placas NVIDIA'], temp: ['Temperatura da GPU', 'Placas NVIDIA'], power: ['Potência da GPU', 'Placas NVIDIA'], vram: ['Memória de vídeo', 'Placas NVIDIA'] };
const CORNER = { 'top-left': '↖', 'top-right': '↗', 'bottom-left': '↙', 'bottom-right': '↘' };
const key = h => h.replace('Control', 'Ctrl');

async function save(patch) { O.st = await window.api.overlay.set(patch); paint(); }

function paint() {
  if (!root?.isConnected || !O.st) return;
  const st = O.st, s = st.settings, box = $('#ov-body', root);
  box.innerHTML = `<div class="gm-hero ${st.active ? 'on' : ''}"><div class="gm-ico">${icon('overlay')}</div>
      <div class="gm-txt"><b>${st.active ? 'Overlay ligado' : 'Overlay desligado'}</b><span>Liga e desliga em qualquer jogo com ${esc(key(s.hotkey))} ou pelo ícone da bandeja. Com o overlay desligado, nada é medido.</span></div>
      <label class="gm-toggle"><span class="switch ${s.enabled ? 'on' : ''}" id="ov-on" role="switch" aria-checked="${s.enabled}"></span><em>${s.enabled ? 'Ligado' : 'Desligado'}</em></label></div>
    ${!st.hotkeyOk ? `<div class="notice err" style="margin-top:12px">O atalho ${esc(key(s.hotkey))} já está em uso por outro programa. Escolha outro abaixo.</div>` : ''}
    ${!st.presentmon ? '<div class="notice" style="margin-top:12px">Para o FPS, instale o PresentMon (<code>npm run get-presentmon -- --yes</code>). CPU, RAM e GPU funcionam sem ele.</div>' : !st.admin ? '<div class="notice" style="margin-top:12px">Sem administrador o FPS não aparece (o Windows exige para medir quadros). Os demais números funcionam.</div>' : ''}
    <div class="ov-grid" style="margin-top:14px">
      <div class="panel"><div class="panel-h"><h3>Posição e aparência</h3><span>monitor principal</span></div>
        <div class="ov-screen">${st.corners.map(c => `<button class="ov-pos ${s.corner === c ? 'active' : ''}" data-c="${c}" title="Colocar neste canto">${CORNER[c]}</button>`).join('')}</div>
        <div class="ov-ctl">
          <label><span>Tamanho</span><input type="range" id="ov-scale" min="0.8" max="1.6" step="0.1" value="${s.scale}"><b>${Math.round(s.scale * 100)}%</b></label>
          <label><span>Fundo</span><input type="range" id="ov-op" min="0.35" max="1" step="0.05" value="${s.opacity}"><b>${Math.round(s.opacity * 100)}%</b></label>
          <label><span>Atalho</span><select id="ov-key" class="select">${st.hotkeys.map(h => `<option value="${h}" ${h === s.hotkey ? 'selected' : ''}>${key(h)}</option>`).join('')}</select></label></div></div>
      <div class="panel"><div class="panel-h"><h3>O que mostrar</h3></div>${Object.entries(NAMES).map(([k, [t, d]]) => `<div class="st-row" data-m="${k}"><span class="switch${s.metrics[k] ? ' on' : ''}" role="switch"></span><span><b>${t}</b>${d ? `<em> — ${d}</em>` : ''}</span></div>`).join('')}</div></div>
    <div class="panel" style="margin-top:14px"><div class="panel-h"><h3>Rodar só na bandeja</h3><span>app usando agora: ${st.memory} MB</span></div>
      <p class="s">Com o overlay ligado, fechar a janela <b>destrói a tela principal</b> e deixa só o overlay e o ícone perto do relógio (menos processos e nenhuma tela sendo redesenhada; a memória cai pouco no começo). Clique no ícone para abrir o Alchemy de novo.</p>
      <div class="btnrow"><button class="btn" id="ov-tray" ${s.enabled ? '' : 'disabled'}>Ir para a bandeja agora</button></div></div>
    <p class="s" style="margin-top:12px">Não injeta nada no jogo: é uma janela separada por cima, que deixa os cliques passarem. Em <b>tela cheia exclusiva</b> o Windows não mostra janelas por cima — use "tela cheia sem bordas". Ter uma janela por cima pode somar um pouco de latência em alguns jogos; meça no Analisador de jogo se isso importar para você.</p>`;
  $('#ov-on', box).onclick = () => save({ enabled: !s.enabled });
  box.querySelectorAll('.ov-pos').forEach(b => (b.onclick = () => save({ corner: b.dataset.c })));
  box.querySelectorAll('[data-m]').forEach(r => (r.onclick = () => save({ metrics: { [r.dataset.m]: !s.metrics[r.dataset.m] } })));
  $('#ov-scale', box).onchange = e => save({ scale: +e.target.value }); $('#ov-op', box).onchange = e => save({ opacity: +e.target.value }); $('#ov-key', box).onchange = e => save({ hotkey: e.target.value });
  $('#ov-tray', box).onclick = () => window.api.overlay.toTray();
}

window.api.overlay.onChange(s => { if (O.st) { O.st = { ...O.st, ...s }; paint(); } });

Pages.overlay = {
  title: 'Overlay', icon: 'overlay',
  render(r) {
    root = r;
    r.innerHTML = '<div class="nw"><div class="page-head"><h1>Overlay no jogo</h1><span class="sub-note">FPS, temperatura e uso do PC por cima do jogo, controlado pela bandeja</span></div><div id="ov-body"></div></div>';
    window.api.overlay.get().then(s => { O.st = s; paint(); });
  },
  destroy() { root = null; },
};
})();
