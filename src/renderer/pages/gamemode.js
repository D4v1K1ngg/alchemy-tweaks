(() => {
const G = { settings: null, status: null, defaults: { games: [], reduce: [] }, showDefaults: false };
let root, timerId;

const OPTIONS = [
  ['priority', 'Prioridade alta para o jogo', 'O Windows passa a dar preferência de CPU ao jogo enquanto ele estiver aberto.'],
  ['reduceBackground', 'Reduzir apps em segundo plano', 'Navegadores e sincronizadores da lista abaixo ficam com prioridade menor. Nada é fechado.'],
  ['powerPlan', 'Plano de energia de alto desempenho', 'Troca para “Alto desempenho” durante o jogo e volta ao plano anterior depois.'],
  ['purge', 'Limpar memória standby ao abrir', 'Libera o cache do Windows quando o jogo inicia (útil se ele costuma travar com a RAM cheia).'],
];
const fmtDur = s => (s >= 3600 ? `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min` : s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`);
const clock = ms => fmtDur(Math.max(0, Math.round((Date.now() - ms) / 1000)));

async function save(patch) { G.settings = await window.api.gm.set({ ...G.settings, ...patch }); G.status = (await window.api.gm.get()).status; paint(); }
const chip = (label, attr, val, x = true) => `<span class="gm-chip">${esc(label)}${x ? `<button ${attr}="${esc(val)}" title="Remover">×</button>` : ''}</span>`;

function paint() {
  if (!root?.isConnected || !G.settings) return;
  const s = G.settings, st = G.status, sess = st.session;
  $('#gm-status', root).innerHTML = `<div class="gm-hero ${sess ? 'on' : s.enabled ? 'wait' : ''}">
      <div class="gm-ico">${icon('game')}</div>
      <div class="gm-txt"><b>${sess ? `Jogo ativo: ${esc(sess.game)}` : s.enabled ? 'Aguardando um jogo…' : 'Modo Jogo desligado'}</b>
        <span>${sess ? `Rodando há ${clock(sess.startedAt)} · ${sess.actions.filter(a => a.type !== 'erro').length} ajuste(s) aplicado(s); tudo volta ao normal quando o jogo fechar.` : s.enabled ? 'Vigiando os jogos conhecidos a cada 3 s. Ao abrir um, os ajustes abaixo entram sozinhos.' : 'Ligue para o Alchemy detectar jogos e preparar o PC automaticamente.'}</span></div>
      <label class="gm-toggle"><span class="switch ${s.enabled ? 'on' : ''}" id="gm-on" role="switch" aria-checked="${s.enabled}"></span><em>${s.enabled ? 'Ligado' : 'Desligado'}</em></label></div>
    ${sess?.actions.length ? `<div class="gm-acts">${sess.actions.map(a => `<span class="badge ${a.type === 'erro' ? 'r-alto' : 'r-baixo'}">${esc({ priority: 'Prioridade alta no jogo', reduce: `Reduzido: ${a.name}`, power: 'Alto desempenho', purge: 'Standby limpa', erro: a.text }[a.type] || a.type)}</span>`).join('')}</div>` : ''}`;
  $('#gm-on', root).onclick = () => save({ enabled: !s.enabled });

  $('#gm-opts', root).innerHTML = OPTIONS.map(([k, t, d]) => `<div class="gm-opt"><div><b>${t}</b><span>${d}</span></div><span class="switch ${s[k] ? 'on' : ''}" data-opt="${k}" role="switch" aria-checked="${s[k]}"></span></div>`).join('');
  root.querySelectorAll('[data-opt]').forEach(el => (el.onclick = () => save({ [el.dataset.opt]: !s[el.dataset.opt] })));

  const ign = new Set(s.ignored.map(x => x.toLowerCase())), defaults = G.defaults.games.filter(g => !ign.has(g));
  $('#gm-games', root).innerHTML = `<div class="gm-chips">${s.games.length ? s.games.map(g => chip(g, 'data-rmgame', g)).join('') : '<span class="s">Nenhum jogo personalizado.</span>'}</div>
    <div class="btnrow"><button class="btn small" id="gm-add">Adicionar jogo (.exe)</button><button class="btn ghost small" id="gm-defs">${G.showDefaults ? 'Ocultar' : 'Ver'} ${defaults.length} jogos conhecidos</button></div>
    ${G.showDefaults ? `<div class="gm-chips gm-defaults">${defaults.map(g => chip(g, 'data-ignore', g)).join('')}</div><p class="s">Clique no × para ignorar um jogo conhecido.${s.ignored.length ? ` Ignorados: ${s.ignored.map(i => `<a href="#" data-unignore="${esc(i)}">${esc(i)}</a>`).join(', ')}` : ''}</p>` : ''}`;
  $('#gm-add', root).onclick = async () => { const n = await window.api.gm.pickGame(); if (n) save({ games: [...new Set([...s.games, n])], ignored: s.ignored.filter(i => i.toLowerCase() !== n.toLowerCase()) }); };
  $('#gm-defs', root).onclick = () => { G.showDefaults = !G.showDefaults; paint(); };
  root.querySelectorAll('[data-rmgame]').forEach(b => (b.onclick = () => save({ games: s.games.filter(g => g !== b.dataset.rmgame) })));
  root.querySelectorAll('[data-ignore]').forEach(b => (b.onclick = () => save({ ignored: [...s.ignored, b.dataset.ignore] })));
  root.querySelectorAll('[data-unignore]').forEach(a => (a.onclick = e => { e.preventDefault(); save({ ignored: s.ignored.filter(i => i !== a.dataset.unignore) }); }));

  $('#gm-reduce', root).innerHTML = `<div class="gm-chips">${s.reduce.map(r => chip(r, 'data-rmred', r)).join('') || '<span class="s">Lista vazia.</span>'}</div>
    <div class="btnrow"><input class="inp" id="gm-red-in" placeholder="Nome do processo (ex: discord)" maxlength="60" style="width:230px"><button class="btn small" id="gm-red-add">Adicionar</button><button class="btn ghost small" id="gm-red-reset">Restaurar padrão</button></div>
    <p class="s">Processos de sistema (explorer, svchost, antivírus…) são protegidos e não podem entrar na lista.</p>`;
  root.querySelectorAll('[data-rmred]').forEach(b => (b.onclick = () => save({ reduce: s.reduce.filter(r => r !== b.dataset.rmred) })));
  const add = () => { const v = $('#gm-red-in', root).value.trim().replace(/\.exe$/i, ''); if (!v) return; const before = s.reduce.length; save({ reduce: [...s.reduce, v] }).then(() => { if (G.settings.reduce.length === before) toast('Esse nome não é permitido (protegido ou inválido).'); }); };
  $('#gm-red-add', root).onclick = add; $('#gm-red-in', root).onkeydown = e => e.key === 'Enter' && add();
  $('#gm-red-reset', root).onclick = () => save({ reduce: G.defaults.reduce });

  const h = st.history;
  $('#gm-hist', root).innerHTML = h.length ? `<table class="tbl"><thead><tr><th>Jogo</th><th>Quando</th><th>Duração</th><th>Ajustes</th></tr></thead><tbody>${h.map(x => `<tr><td><b>${esc(x.game)}</b></td><td>${new Date(x.startedAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</td><td>${fmtDur(x.durationSec)}</td><td>${x.actions.filter(a => a.type !== 'erro').length}${x.actions.some(a => a.type === 'erro') ? ' <span class="badge r-mod">com avisos</span>' : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="muted-note">Nenhuma sessão ainda. Abra um jogo com o Modo Jogo ligado.</div>';
}

window.api.gm.onEvent(async () => { if (!root?.isConnected) return; G.status = (await window.api.gm.get()).status; G.settings = (await window.api.gm.get()).settings; paint(); });

Pages.gamemode = {
  title: 'Modo Jogo', icon: 'game',
  async render(r) {
    root = r;
    r.innerHTML = `<div class="nw"><div class="page-head"><h1>Modo Jogo automático</h1><span class="sub-note">Prepara o PC quando um jogo abre e devolve tudo quando ele fecha</span></div>
      <div class="panel" id="gm-status"></div>
      <div class="grid2" style="margin-top:14px"><div class="panel"><div class="panel-h"><h3>O que acontece quando um jogo abre</h3></div><div id="gm-opts"></div></div>
        <div class="panel"><div class="panel-h"><h3>Jogos monitorados</h3></div><div id="gm-games"></div></div></div>
      <div class="grid2" style="margin-top:14px"><div class="panel"><div class="panel-h"><h3>Apps de segundo plano com prioridade reduzida</h3></div><div id="gm-reduce"></div></div>
        <div class="panel"><div class="panel-h"><h3>Últimas sessões</h3></div><div id="gm-hist"></div></div></div></div>`;
    foldPage(r, 'cleanup', 'Limpar a memória agora', 'esvazia o cache de arquivos em standby', 'only-memory');
    const d = await window.api.gm.get(); G.settings = d.settings; G.status = d.status; G.defaults = d.defaults; paint();
    timerId = setInterval(() => G.status?.session && paint(), 1000);
  },
  destroy() { clearInterval(timerId); root = null; Pages.cleanup.destroy?.(); },
};
})();
