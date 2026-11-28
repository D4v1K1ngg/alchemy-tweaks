// Shell: navegacao, logs, banner de admin e metricas ao vivo.
let current = null;
const drawSoon = () => go('network');

go = (name, params) => {
  if (!Pages[name]) return;
  Pages[current]?.destroy?.();
  current = name;
  document.querySelectorAll('.nav-item[data-page]').forEach(b => b.classList.toggle('active', b.dataset.page === name));
  const page = $('#page'); page.replaceChildren();
  const root = el('div', 'page-in'); page.append(root);
  Pages[name].render(root, params);
};

function addLog(line) {
  S.logs.push(line); if (S.logs.length > 500) S.logs.shift();
  const pre = $('#logText'); const m = line.match(/\] \[(\w+)\]/);
  pre.append(el('span', m ? 'l-' + m[1] : '', esc(line) + '\n'));
  if (pre.childNodes.length > 2000) pre.firstChild.remove();
  pre.scrollTop = pre.scrollHeight;
}

(async function init() {
  const d = await window.api.init();
  S.resume = d.resume; Object.assign(S, { tweaks: d.tweaks, profiles: d.profiles, applied: d.applied, admin: d.admin, version: d.version });
  S.logs = d.logs || [];

  const GROUPS = [['Visão geral', ['home', 'setup', 'diag', 'hardware']], ['Otimizar', ['tweaks', 'games', 'gamemode', 'overlay', 'game', 'lab', 'network', 'usb', 'advanced']], ['Manutenção', ['apps', 'cleanup', 'winhealth', 'bench']], ['Ajuda', ['docs']]];
  $('#nav').append(...GROUPS.flatMap(([label, pages]) => [el('div', 'nav-group', esc(label)), ...pages.map(n => {
    const b = el('button', 'nav-item', `${icon(Pages[n].icon)}<span>${Pages[n].title}</span>`);
    b.dataset.page = n; b.onclick = () => go(n); return b;
  })]));
  $('#adminChip').className = 'chip ' + (d.admin ? 'ok' : 'warn');
  $('#adminChip').textContent = d.admin ? 'Administrador' : 'Sem administrador';
  $('#adminBanner').hidden = d.admin;
  $('#btnAdmin').onclick = () => window.api.relaunchAdmin();
  $('#btnTheme').onclick = () => { Theme.toggle(); window.api.syncTitlebar(); $('#themeLabel').textContent = Theme.current() === 'light' ? 'Tema escuro' : 'Tema claro'; if (current === 'network') drawSoon(); };
  $('#themeLabel').textContent = Theme.current() === 'light' ? 'Tema escuro' : 'Tema claro';
  $('#btnLogs').onclick = () => ($('#logPanel').hidden = !$('#logPanel').hidden);
  $('#btnCloseLogs').onclick = () => ($('#logPanel').hidden = true);
  $('#btnOpenLogs').onclick = () => window.api.openLogs();
  addEventListener('keydown', e => {
    if (e.ctrlKey && e.key.toLowerCase() === 'k') { e.preventDefault(); if (current !== 'tweaks') go('tweaks'); Pages.tweaks.focusSearch(); }
  });

  S.logs.forEach(l => { const m = l.match(/\] \[(\w+)\]/); $('#logText').append(el('span', m ? 'l-' + m[1] : '', esc(l) + '\n')); });
  window.api.onLog(l => { addLog(l); if (current === 'home') Pages.home.render($('#page .page-in'), {}); });
  window.api.onLive(l => { S.live = l; if (current === 'home') Pages.home.onLive(); });
  window.api.hk.health().then(h => { S.health = h; if (current === 'home') Pages.home.render($('#page .page-in'), {}); });
  window.api.sysinfo().then(s => { S.sys = s; if (current === 'home') Pages.home.render($('#page .page-in'), {}); });

  go(new URLSearchParams(location.search).get('page') || (d.resume ? 'setup' : 'home'));
})();
