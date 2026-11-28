(() => {
const O = { st: null };
let root;
const GROUPS = { fps: 'Quadros (FPS)', gpu: 'Placa de vídeo (NVIDIA)', cpu: 'Processador', mem: 'Memória', other: 'Outros' };
const CORNER = { 'top-left': '↖', 'top-right': '↗', 'bottom-left': '↙', 'bottom-right': '↘' };
const key = h => h.replace('Control', 'Ctrl');

async function save(patch) { const y = $('#page')?.scrollTop; O.st = await window.api.overlay.set(patch); paint(); if (y != null) $('#page').scrollTop = y; }
const sw = on => `<span class="switch${on ? ' on' : ''}" role="switch" aria-checked="${on}"></span>`;
const select = (id, list, cur) => `<select id="${id}" class="select">${list.map(([v, l]) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${l}</option>`).join('')}</select>`;

// amostra com as cores e a fonte escolhidas (o overlay de verdade mostra os numeros ao vivo)
function preview(s, st) {
  const sample = { fps: '144', low1: '121', low01: '98', avg: '139', minmax: '88 / 165', ft: '6,9 ms', gpu: '97%', temp: '64 °C', gclock: '2760 MHz', mclock: '14001 MHz', fan: '42%', power: '255 W', powerpct: '85%', memutil: '48%', enc: '0%', limit: 'Potência', cpu: '38%', cpumax: '71%', ram: '14.2 / 32 GB', vram: '7.8 / 16 GB', clock: '21:30', session: '12:45' };
  const c = s.colors, n = parseInt(c.bg.slice(1), 16);
  const items = st.items.filter(([k]) => s.metrics[k] && k !== 'graph').map(([k, g, label]) => `<div class="ov-it${k === 'fps' ? ' big' : ''}"><span style="color:${c.label}">${esc(label)}</span><b style="color:${c[g]}">${sample[k]}</b></div>`).join('');
  return `<div class="ov-sample ${s.layout}${s.outline ? ' outline' : ''}" style="background:rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${s.opacity});font-family:'${st.fonts[s.font]}'">${items}${s.metrics.graph ? `<svg viewBox="0 0 170 36"><polyline fill="none" stroke="${c.graph}" stroke-width="1.5" points="0,28 14,27 28,29 42,26 56,28 70,10 84,27 98,28 112,25 126,28 140,27 154,29 170,27"/></svg>` : ''}</div>`;
}

function paint() {
  if (!root?.isConnected || !O.st) return;
  const st = O.st, s = st.settings, box = $('#ov-body', root);
  const preset = Object.entries(st.presets).find(([, p]) => Object.entries(p.colors).every(([k, v]) => s.colors[k] === v))?.[0] || '';
  box.innerHTML = `<div class="gm-hero ${st.active ? 'on' : ''}"><div class="gm-ico">${icon('overlay')}</div>
      <div class="gm-txt"><b>${st.active ? 'Overlay ligado' : 'Overlay desligado'}</b><span>Liga e desliga em qualquer jogo com ${esc(key(s.hotkey))} ou pelo ícone da bandeja. Com o overlay desligado, nada é medido.</span></div>
      <label class="gm-toggle"><span class="switch ${s.enabled ? 'on' : ''}" id="ov-on" role="switch" aria-checked="${s.enabled}"></span><em>${s.enabled ? 'Ligado' : 'Desligado'}</em></label></div>
    ${!st.hotkeyOk ? `<div class="notice err" style="margin-top:12px">O atalho ${esc(key(s.hotkey))} já está em uso por outro programa. Escolha outro abaixo.</div>` : ''}
    ${!st.presentmon ? '<div class="notice" style="margin-top:12px">Para o FPS, instale o PresentMon (<code>npm run get-presentmon -- --yes</code>). CPU, RAM e GPU funcionam sem ele.</div>' : !st.admin ? '<div class="notice" style="margin-top:12px">Sem administrador o FPS não aparece (o Windows exige para medir quadros). Os demais números funcionam.</div>' : ''}
    <div class="ov-grid" style="margin-top:14px">
      <div class="panel"><div class="panel-h"><h3>Posição e aparência</h3><span>monitor principal</span></div>
        <div class="ov-screen">${st.corners.map(c => `<button class="ov-pos ${s.corner === c ? 'active' : ''}" data-c="${c}" title="Colocar neste canto">${CORNER[c]}</button>`).join('')}<div class="ov-mid">${preview(s, st)}</div></div>
        <div class="ov-ctl">
          <label><span>Formato</span>${select('ov-layout', [['vertical', 'Lista (vertical)'], ['horizontal', 'Barra (horizontal)']], s.layout)}</label>
          <label><span>Tamanho</span><input type="range" id="ov-scale" min="0.8" max="1.8" step="0.1" value="${s.scale}"><b>${Math.round(s.scale * 100)}%</b></label>
          <label><span>Fundo</span><input type="range" id="ov-op" min="0" max="1" step="0.05" value="${s.opacity}"><b>${Math.round(s.opacity * 100)}%</b></label>
          <label><span>Fonte</span>${select('ov-font', Object.entries(st.fonts), s.font)}</label>
          <label><span>Atualização</span>${select('ov-int', st.intervals.map(v => [v, v < 1000 ? `${v} ms` : `${v / 1000} s`]), s.interval)}</label>
          <label><span>Atalho</span>${select('ov-key', st.hotkeys.map(h => [h, key(h)]), s.hotkey)}</label>
          <div class="st-row" data-b="outline">${sw(s.outline)}<span><b>Contorno nas letras</b><em> — ajuda a ler com o fundo transparente</em></span></div>
          <div class="st-row" data-b="warn">${sw(s.warn)}<span><b>Cores de alerta</b><em> — amarelo e vermelho quando temperatura ou uso ficam altos</em></span></div></div></div>
      <div class="panel"><div class="panel-h"><h3>Cores</h3></div>
        ${select('ov-preset', [['', 'Personalizado'], ...Object.entries(st.presets).map(([k, p]) => [k, p.name])], preset)}
        <div class="ov-colors">${Object.entries(st.colorKeys).map(([k, l]) => `<label><input type="color" data-color="${k}" value="${s.colors[k]}"><span>${l}</span></label>`).join('')}</div></div></div>
    <div class="ov-metrics">${Object.entries(GROUPS).map(([g, name]) => { const list = st.items.filter(i => i[1] === g), n = list.filter(i => s.metrics[i[0]]).length;
      return `<div class="panel"><div class="panel-h"><h3>${name}</h3><span>${n} de ${list.length}</span></div>${list.map(([k, , , t, d]) => `<div class="st-row" data-m="${k}">${sw(s.metrics[k])}<span><b>${esc(t)}</b>${d ? `<em> — ${esc(d)}</em>` : ''}</span></div>`).join('')}</div>`; }).join('')}</div>
    <div class="panel" style="margin-top:14px"><div class="panel-h"><h3>Rodar só na bandeja</h3><span>app usando agora: ${st.memory} MB</span></div>
      <p class="s">Com o overlay ligado, fechar a janela <b>destrói a tela principal</b> e deixa só o overlay e o ícone perto do relógio (menos processos e nenhuma tela sendo redesenhada; a memória cai pouco no começo).</p>
      <div class="btnrow"><button class="btn" id="ov-tray" ${s.enabled ? '' : 'disabled'}>Ir para a bandeja agora</button></div></div>
    <p class="s" style="margin-top:12px">Não injeta nada no jogo: é uma janela separada por cima, que deixa os cliques passarem. Em <b>tela cheia exclusiva</b> o Windows não mostra janelas por cima — use "tela cheia sem bordas". Voltagem e temperatura da CPU não aparecem: exigiriam um driver de kernel, que alguns anti-cheats não toleram.</p>`;
  $('#ov-on', box).onclick = () => save({ enabled: !s.enabled });
  box.querySelectorAll('.ov-pos').forEach(b => (b.onclick = () => save({ corner: b.dataset.c })));
  box.querySelectorAll('[data-m]').forEach(r => (r.onclick = () => save({ metrics: { [r.dataset.m]: !s.metrics[r.dataset.m] } })));
  box.querySelectorAll('[data-b]').forEach(r => (r.onclick = () => save({ [r.dataset.b]: !s[r.dataset.b] })));
  box.querySelectorAll('[data-color]').forEach(i => (i.onchange = () => save({ colors: { [i.dataset.color]: i.value } })));
  const on = (id, f) => ($(id, box).onchange = e => f(e.target.value));
  on('#ov-layout', v => save({ layout: v })); on('#ov-scale', v => save({ scale: +v })); on('#ov-op', v => save({ opacity: +v })); on('#ov-font', v => save({ font: v }));
  on('#ov-int', v => save({ interval: +v })); on('#ov-key', v => save({ hotkey: v })); on('#ov-preset', v => v && save({ preset: v }));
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
