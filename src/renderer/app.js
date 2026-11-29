// Shell: navegacao, logs, banner de admin e metricas ao vivo.
let current = null;
const SECTIONS = [
  ['Início', 'home', ['home']], ['IA', 'spark', ['consult']], ['Diagnóstico', 'diag', ['diag']], ['Tweaks', 'tweaks', ['tweaks']],
  ['Jogos', 'joy', ['games', 'gamemode', 'overlay']], ['Desempenho', 'fps', ['game', 'lab', 'bench', 'hardware']],
  ['Rede e USB', 'net', ['network', 'usb', 'advanced']], ['Manutenção', 'clean', ['cleanup', 'winhealth', 'apps', 'setup']], ['Ajuda', 'docs', ['docs']],
];
const lastTab = {};   // cada secao volta na ultima aba aberta
function drawTabs(name) {
  const sec = SECTIONS.find(s => s[2].includes(name)), bar = $('#tabs');
  document.querySelectorAll('.nav-item[data-sec]').forEach(b => b.classList.toggle('active', b.dataset.sec === sec?.[0]));
  if (sec) lastTab[sec[0]] = name;
  bar.hidden = !sec || sec[2].length < 2;
  bar.replaceChildren(...(bar.hidden ? [] : sec[2].map(n => { const b = el('button', 'tab' + (n === name ? ' active' : ''), esc(Pages[n].title)); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', n === name); b.onclick = () => go(n); return b; })));
}
const drawSoon = () => go('network');

go = (name, params) => {
  if (!Pages[name]) return;
  Pages[current]?.destroy?.();
  current = name;
  drawTabs(name);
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

  $('#nav').append(...SECTIONS.map(([title, ic, pages]) => {
    const b = el('button', 'nav-item', `${icon(ic)}<span>${title}</span>`);
    b.dataset.sec = title; b.onclick = () => go(lastTab[title] || pages[0]); return b;
  }));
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

  // fase de captura: o botão da IA fica dentro de cartões clicáveis, que não devem reagir a ele
  addEventListener('click', e => { const b = e.target.closest?.('[data-ai]'); if (!b) return; e.stopPropagation(); go('consult', { ask: b.dataset.ai }); }, true);

  S.logs.forEach(l => { const m = l.match(/\] \[(\w+)\]/); $('#logText').append(el('span', m ? 'l-' + m[1] : '', esc(l) + '\n')); });
  window.api.onLog(l => { addLog(l); if (current === 'home') Pages.home.render($('#page .page-in'), {}); });
  window.api.onLive(l => { S.live = l; if (current === 'home') Pages.home.onLive(); });
  window.api.hk.health().then(h => { S.health = h; if (current === 'home') Pages.home.render($('#page .page-in'), {}); });
  window.api.sysinfo().then(s => { S.sys = s; if (current === 'home') Pages.home.render($('#page .page-in'), {}); });

  go(new URLSearchParams(location.search).get('page') || (d.resume ? 'setup' : 'home'));
})();
