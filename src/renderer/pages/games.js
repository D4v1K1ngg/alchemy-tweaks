(() => {
// Meus jogos: jogos detectados (Steam, Epic, Riot) com um perfil por jogo. Todas as ações são reversíveis e individuais.
const M = { data: null, sel: null, busy: false };
let root;
const EV = { real: ['r-baixo', 'real'], small: ['r-mod', 'pequeno'] };
const sw = on => `<span class="switch${on ? ' on' : ''}" role="switch"></span>`;
const cur = () => M.data?.games.find(g => g.id === M.sel);

function detail(g) {
  const launch = g.launch === null ? `<p class="s">Este jogo abre pelo ${esc(g.launcher)}, que não usa opções de linha de comando. Nada a configurar aqui.</p>`
    : g.launch === '' ? '<p class="s">Nenhuma opção de inicialização é recomendada para este jogo: as conhecidas não trazem ganho comprovado.</p>'
    : `<div class="gm-code"><code id="gm-launch">${esc(g.launch)}</code><button class="btn small" id="gm-copy">Copiar</button></div><p class="s">${esc(g.launchNote)} No Steam: Biblioteca → botão direito no jogo → Propriedades → <b>Opções de inicialização</b> → cole. O Alchemy não edita o Steam.</p>`;
  return `<div class="panel gm-detail"><div class="panel-h"><div><h3>${esc(g.name)}</h3><div class="s">${esc(g.launcher)} · ${esc(g.kindLabel)}${g.exePath ? ` · ${esc(g.exePath)}` : ''}</div></div>${g.custom ? '<button class="btn ghost small" id="gm-remove">Remover da lista</button>' : ''}</div>
    <h4>Ações para este jogo</h4>
    <div class="st-row" data-act="gm">${sw(g.inGameMode)}<span><b>Modo Jogo automático</b><em> — ao abrir ${esc(g.exeName)}, o Alchemy sobe a prioridade do jogo, baixa a de apps de fundo e usa o plano de alto desempenho. Tudo volta ao fechar.</em></span></div>
    <div class="st-row${g.exePath ? '' : ' disabled'}" data-act="gpu">${sw(g.gpuHigh)}<span><b>GPU de alto desempenho (Windows)</b><em> — ${g.exePath ? 'grava a preferência em Configurações › Sistema › Tela › Elementos gráficos. Faz diferença em notebooks e PCs com vídeo integrado; em um desktop com uma só placa não muda nada.' : 'não encontrei o executável deste jogo na pasta de instalação.'}</em></span></div>
    <h4>Opções de inicialização</h4>${launch}
    <h4>Tweaks recomendados para ${esc(g.kindLabel)}</h4>
    <div class="gm-tw">${g.tweaks.map(t => `<span class="badge ${EV[t.evidence]?.[0] || ''}" title="${esc(t.nome)}">#${esc(t.id)} ${esc(t.nome)}</span>`).join('')}</div>
    <div class="btnrow" style="margin-top:8px"><button class="btn small" id="gm-tw">Revisar no Tweaks</button><button class="btn small" id="gm-lab" ${g.exeName ? '' : 'disabled'}>Provar no Laboratório A/B</button><button class="btn small" id="gm-meas" ${g.exeName ? '' : 'disabled'}>Medir no Analisador de jogo</button></div>
    <h4>Dicas dentro do jogo</h4><ul class="gm-tips">${g.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
}

function paint() {
  if (!root?.isConnected) return;
  const box = $('#gm-body', root), d = M.data;
  if (!d) { box.innerHTML = '<div class="muted-note" style="padding:24px">Procurando jogos instalados (Steam, Epic, Riot)…</div>'; return; }
  if (!d.games.length) { box.innerHTML = `<div class="panel dgs-idle" style="padding:40px"><h2 style="margin:0 0 8px">Nenhum jogo conhecido encontrado</h2><p>Procurei na Steam, na Epic Games e no Riot Client. Se o seu jogo está em outro lugar, adicione o executável à mão.</p><button class="btn primary" id="gm-add">Adicionar jogo…</button></div>`; $('#gm-add', root).onclick = add; return; }
  const g = cur() || d.games[0]; M.sel = g.id;
  box.innerHTML = `<div class="gm-grid"><div class="gm-list">${d.games.map(x => `<button class="gm-item${x.id === M.sel ? ' active' : ''}" data-id="${esc(x.id)}"><span class="gm-ico">${esc(x.name.slice(0, 1).toUpperCase())}</span><span><b>${esc(x.name)}</b><em>${esc(x.launcher)}</em></span><span class="gm-chips">${x.inGameMode ? '<i title="Modo Jogo ligado">M</i>' : ''}${x.gpuHigh ? '<i title="GPU de alto desempenho">G</i>' : ''}</span></button>`).join('')}
    <button class="btn ghost small" id="gm-add" style="margin-top:8px">Adicionar jogo…</button>${d.unknownSteam ? `<p class="s" style="margin-top:8px">${d.unknownSteam} outro(s) jogo(s) da Steam sem perfil específico: adicione o executável à mão para usar o Modo Jogo neles.</p>` : ''}</div>${detail(g)}</div>`;
  const on = (id, f) => { const b = $(id, box); if (b) b.onclick = f; };
  box.querySelectorAll('.gm-item').forEach(b => (b.onclick = () => { M.sel = b.dataset.id; paint(); }));
  on('#gm-add', add); on('#gm-remove', async () => { await window.api.games.remove(g.id); M.sel = null; load(); });
  on('#gm-copy', async () => { try { await navigator.clipboard.writeText(g.launch); toast('Opções copiadas.'); } catch { toast('Não consegui copiar: selecione o texto e use Ctrl+C.'); } });
  on('#gm-tw', () => go('tweaks', { select: g.tweaks.map(t => t.id) })); on('#gm-lab', () => go('lab', { pick: g.tweaks.map(t => t.id), mode: 'game', proc: g.exeName })); on('#gm-meas', () => go('game', { proc: g.exeName }));
  box.querySelectorAll('[data-act]').forEach(r => (r.onclick = () => (r.dataset.act === 'gm' ? toggleGm(g) : toggleGpu(g))));
}

async function toggleGm(g) {
  const { settings } = await window.api.gm.get(), key = g.exeName.toLowerCase(), has = settings.games.some(x => x.toLowerCase() === key);
  await window.api.gm.set({ ...settings, games: has ? settings.games.filter(x => x.toLowerCase() !== key) : [...settings.games, g.exeName] });
  toast(has ? `Modo Jogo removido de ${g.name}.` : settings.enabled ? `${g.name} entrou no Modo Jogo automático.` : `${g.name} foi adicionado, mas o Modo Jogo automático está desligado: ligue-o na aba Modo Jogo.`); load();
}
async function toggleGpu(g) {
  if (!g.exePath) return;
  const r = await window.api.games.gpu({ exe: g.exePath, on: !g.gpuHigh }); if (r.error) return toast(r.error);
  toast(g.gpuHigh ? 'Preferência de GPU restaurada.' : 'GPU de alto desempenho definida para este jogo.'); load();
}
async function add() { const r = await window.api.games.add(); if (r.error) toast(r.error); else if (r.ok) { toast('Jogo adicionado.'); load(); } }
async function load() { M.data = await window.api.games.scan(); paint(); }

Pages.games = {
  title: 'Meus jogos', icon: 'joy',
  render(r) {
    root = r;
    r.innerHTML = '<div class="nw"><div class="page-head"><h1>Meus jogos</h1><span class="sub-note">Um perfil para cada jogo: ações reversíveis, opções de inicialização e dicas</span><button class="btn small" id="gm-refresh">Atualizar</button></div><div id="gm-body"></div></div>';
    $('#gm-refresh', r).onclick = load; paint(); load();
  },
  destroy() { root = null; },
};
})();
