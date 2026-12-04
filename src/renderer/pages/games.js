(() => {
// Biblioteca: os jogos detectados (Steam, Epic, Riot) em capas; cada um abre um perfil. Todas as ações são reversíveis e individuais.
const M = { data: null, sel: null, showHidden: false };
let root;
const EV = { real: ['r-baixo', 'real'], small: ['r-mod', 'pequeno'] };
const sw = on => `<span class="switch${on ? ' on' : ''}" role="switch"></span>`;
const cur = () => M.data?.games.find(g => g.id === M.sel);

const gbs = b => (b ? `${(b / 2 ** 30).toFixed(b < 10 * 2 ** 30 ? 1 : 0).replace('.', ',')} GB` : '—');
const day = v => (v ? new Date(v).toLocaleDateString('pt-BR') : '—');
const art = g => (g.art ? `<img src="${g.art.src}" alt="" class="${g.art.icon ? 'gm-art-ico' : ''}">` : `<span class="gm-art-letter">${esc(g.name.slice(0, 1).toUpperCase())}</span>`);

function card(g) {
  const chips = [g.disk?.media && `<i>${g.disk.media === 'SSD' ? 'SSD' : 'HD'}</i>`, g.inGameMode && '<i title="Modo Jogo ligado">Modo Jogo</i>', g.advice.some(a => a.sev === 'warn') && '<i class="warn" title="Há um ponto de atenção">Atenção</i>'].filter(Boolean).join('');
  return `<button class="gm-card" data-id="${esc(g.id)}"><span class="gm-art">${art(g)}<span class="gm-badges">${chips}</span></span><b>${esc(g.name)}</b><em>${esc(g.launcher)}${g.size ? ` · ${gbs(g.size)}` : ''}</em></button>`;
}

function grid(d) {
  const shown = d.games.filter(g => !g.hidden), hidden = d.games.filter(g => g.hidden);
  return `<div class="gm-lib">${shown.map(card).join('')}<button class="gm-card gm-new" id="gm-add"><span class="gm-art"><span class="gm-art-letter">+</span></span><b>Adicionar jogo…</b><em>Instalado fora das lojas</em></button></div>
    ${hidden.length ? `<button class="link" id="gm-hidden">${M.showHidden ? 'Esconder os ocultos' : `${hidden.length} oculto(s): mostrar`}</button>${M.showHidden ? `<div class="gm-lib gm-off">${hidden.map(card).join('')}</div>` : ''}` : ''}`;
}

function detail(g) {
  const launch = g.launch === null ? `<p class="s">Este jogo abre pelo ${esc(g.launcher)}, que não usa opções de linha de comando. Nada a configurar aqui.</p>`
    : g.launch === '' ? `<p class="s">Nenhuma opção de inicialização é recomendada para este jogo${g.generic ? ': o Alchemy ainda não tem um perfil específico dele' : ': as conhecidas não trazem ganho comprovado'}.</p>`
    : `<div class="gm-code"><code id="gm-launch">${esc(g.launch)}</code><button class="btn small" id="gm-copy">Copiar</button></div><p class="s">${esc(g.launchNote)} No Steam: Biblioteca → botão direito no jogo → Propriedades → <b>Opções de inicialização</b> → cole. O Alchemy não edita o Steam.</p>`;
  const info = [['Tamanho', gbs(g.size)], ['Disco', g.disk ? `${g.disk.letter}: ${g.disk.media === 'SSD' ? 'SSD' : g.disk.media === 'HDD' ? 'HD' : ''}` : '—'], ['Livre no disco', gbs(g.disk?.free)], ['Jogado em', day(g.lastPlayed && g.lastPlayed * 1000)], ['Capturas', g.captures || 'nenhuma'], ['Última captura', g.lastCapture ? `${g.lastCapture.fpsAvg} FPS` : '—']];
  const exe = !g.exeName ? '<div class="notice">Não encontrei o executável. <button class="btn small" id="gm-pick">Escolher o executável…</button></div>'
    : g.exeGuess ? `<div class="notice">Executável provável: <b>${esc(g.exeName)}</b>. Confira antes de usar o Modo Jogo ou medir. <span class="btnrow"><button class="btn small" id="gm-ok">É esse</button><button class="btn small ghost" id="gm-pick">Escolher outro…</button></span></div>` : '';
  return `<button class="link" id="gm-back">‹ Biblioteca</button><div class="panel gm-detail"><div class="gm-head"><span class="gm-art">${art(g)}</span><div class="gm-head-txt"><h2>${esc(g.name)}</h2><div class="s">${esc(g.launcher)} · ${esc(g.kindLabel)}${g.exePath ? ` · ${esc(g.exePath)}` : ''}</div>
      <div class="cp-tiles">${info.map(([k, v]) => `<div><small>${k}</small><b>${esc(String(v))}</b></div>`).join('')}</div>
      <div class="btnrow">${aiButton(`Analise o jogo ${g.name}: o que vale a pena fazer?`)}${g.custom ? '<button class="btn ghost small" id="gm-remove">Remover da lista</button>' : `<button class="btn ghost small" id="gm-hide">${g.hidden ? 'Mostrar na biblioteca' : 'Não é um jogo: ocultar'}</button>`}</div></div></div>
    <h4>O que vale a pena</h4><ul class="gm-tips gm-advice">${g.advice.map(a => `<li class="${a.sev}">${esc(a.text)}</li>`).join('')}</ul>${exe}
    <h4>Ações para este jogo</h4>
    <div class="st-row${g.exeName ? '' : ' disabled'}" data-act="gm">${sw(g.inGameMode)}<span><b>Modo Jogo automático</b><em> — ao abrir ${esc(g.exeName || 'o jogo')}, o Alchemy sobe a prioridade do jogo, baixa a de apps de fundo e usa o plano de alto desempenho. Tudo volta ao fechar.</em></span></div>
    <div class="st-row${g.exePath ? '' : ' disabled'}" data-act="gpu">${sw(g.gpuHigh)}<span><b>GPU de alto desempenho (Windows)</b><em> — ${g.exePath ? 'grava a preferência em Configurações › Sistema › Tela › Elementos gráficos. Faz diferença em notebooks e PCs com vídeo integrado; em um desktop com uma só placa não muda nada.' : 'não encontrei o executável deste jogo na pasta de instalação.'}</em></span></div>
    <h4>Opções de inicialização</h4>${launch}
    <h4>Tweaks recomendados para ${esc(g.kindLabel)}</h4>
    <div class="gm-tw">${g.tweaks.map(t => `<span class="badge ${EV[t.evidence]?.[0] || ''}" title="${esc(t.nome)}">#${esc(t.id)} ${esc(t.nome)}</span>`).join('')}</div>
    <div class="btnrow" style="margin-top:8px"><button class="btn small" id="gm-tw">Revisar no Tweaks</button><button class="btn small" id="gm-lab" ${g.exeName ? '' : 'disabled'}>Medir antes e depois</button><button class="btn small" id="gm-meas" ${g.exeName ? '' : 'disabled'}>Medir no Analisador de jogo</button></div>
    <div class="btnrow" style="margin-top:6px"><button class="link" id="gm-adv">Avançado: prioridade, proteção CFG e firewall do jogo ›</button></div>
    <h4>Dicas dentro do jogo</h4><ul class="gm-tips">${g.tips.map(t => `<li>${esc(t)}</li>`).join('')}</ul></div>`;
}

function paint() {
  if (!root?.isConnected) return;
  const box = $('#gm-body', root), d = M.data;
  if (!d) { box.innerHTML = '<div class="muted-note" style="padding:24px">Procurando jogos instalados (Steam, Epic, Riot)…</div>'; return; }
  const g = cur();
  box.innerHTML = g ? detail(g) : grid(d);
  const on = (id, f) => { const b = $(id, box); if (b) b.onclick = f; };
  const open = id => { M.sel = id; paint(); $('#page').scrollTop = 0; };
  box.querySelectorAll('.gm-card[data-id]').forEach(b => (b.onclick = () => open(b.dataset.id)));
  on('#gm-add', add); on('#gm-hidden', () => { M.showHidden = !M.showHidden; paint(); });
  if (!g) return;
  on('#gm-back', () => open(null));
  on('#gm-remove', async () => { await window.api.games.remove(g.id); M.sel = null; load(); });
  on('#gm-hide', async () => { await window.api.games.hide({ id: g.id, on: !g.hidden }); M.sel = null; load(); });
  on('#gm-ok', () => setExe(g, false)); on('#gm-pick', () => setExe(g, true));
  on('#gm-copy', async () => { try { await navigator.clipboard.writeText(g.launch); toast('Opções copiadas.'); } catch { toast('Não consegui copiar: selecione o texto e use Ctrl+C.'); } });
  on('#gm-tw', () => go('tweaks', { select: g.tweaks.map(t => t.id) })); on('#gm-adv', () => go('advanced')); on('#gm-lab', () => go('lab', { pick: g.tweaks.map(t => t.id), mode: 'game', proc: g.exeName })); on('#gm-meas', () => go('game', { proc: g.exeName }));
  box.querySelectorAll('[data-act]').forEach(r => (r.onclick = () => (r.dataset.act === 'gm' ? toggleGm(g) : toggleGpu(g))));
}

async function setExe(g, pick) { const r = await window.api.games.exe({ id: g.id, pick }); if (r.error) toast(r.error); else if (r.ok) { toast('Executável salvo.'); await load(); } }
// executável adivinhado não é usado sem o dono confirmar
async function sure(g) {
  if (!g.exeGuess) return true;
  if (!(await confirmModal('É este o executável?', `<p>O Alchemy deduziu que ${esc(g.name)} roda por:</p><p><b>${esc(g.exePath)}</b></p><p>Se não for, cancele e use "Escolher outro".</p>`, 'É esse'))) return false;
  const r = await window.api.games.exe({ id: g.id, pick: false }); if (r.error) { toast(r.error); return false; } return true;
}

async function toggleGm(g) {
  if (!g.exeName || !(await sure(g))) return;
  const { settings } = await window.api.gm.get(), key = g.exeName.toLowerCase(), has = settings.games.some(x => x.toLowerCase() === key);
  await window.api.gm.set({ ...settings, games: has ? settings.games.filter(x => x.toLowerCase() !== key) : [...settings.games, g.exeName] });
  toast(has ? `Modo Jogo removido de ${g.name}.` : settings.enabled ? `${g.name} entrou no Modo Jogo automático.` : `${g.name} foi adicionado, mas o Modo Jogo automático está desligado: ligue-o na aba Modo Jogo.`); load();
}
async function toggleGpu(g) {
  if (!g.exePath || !(await sure(g))) return;
  const r = await window.api.games.gpu({ exe: g.exePath, on: !g.gpuHigh }); if (r.error) return toast(r.error);
  toast(g.gpuHigh ? 'Preferência de GPU restaurada.' : 'GPU de alto desempenho definida para este jogo.'); load();
}
async function add() { const r = await window.api.games.add(); if (r.error) toast(r.error); else if (r.ok) { toast('Jogo adicionado.'); load(); } }
async function load() { M.data = await window.api.games.scan(); paint(); }

Pages.games = {
  title: 'Biblioteca', icon: 'joy',
  render(r) {
    root = r; M.sel = null;
    r.innerHTML = '<div class="nw"><div class="page-head"><h1>Meus jogos</h1><span class="sub-note">Os jogos encontrados neste PC: abra um para ver o que vale a pena fazer</span><button class="btn small" id="gm-refresh">Atualizar</button></div><div id="gm-body"></div></div>';
    $('#gm-refresh', r).onclick = load; paint(); load();
  },
  destroy() { root = null; },
};
})();
