// Shell: navegacao, logs, banner de admin e metricas ao vivo.
let current = null;
// [título, ícone, abas, telas sem aba (abertas por um botão dentro de outra)]
const SECTIONS = [
  ['Início', 'home', ['home']], ['IA', 'spark', ['consult']], ['Diagnóstico', 'diag', ['diag'], ['checkup']], ['Tweaks', 'tweaks', ['tweaks'], ['docs']],
  ['Jogos', 'joy', ['games', 'gamemode', 'overlay', 'game']], ['Desempenho', 'fps', ['lab', 'hardware'], ['bench']],
  ['Rede e USB', 'net', ['network', 'usb'], ['advanced']], ['Manutenção', 'clean', ['space', 'apps', 'winhealth', 'setup'], ['cleanup']], ['Atualizações', 'update', ['update']],
];
// uma tela inteira dentro de uma parte recolhida de outra: só é montada quando a pessoa abre
function foldPage(host, name, title, note, cls = '') {
  const d = el('details', `fold-page ${cls}`, `<summary><b>${esc(title)}</b><span>${esc(note)}</span></summary><div></div>`);
  d.ontoggle = () => { if (d.open && !d.dataset.on) { d.dataset.on = '1'; Pages[name].render(d.lastElementChild, {}); } };
  host.append(d); return d;
}
const lastTab = {};   // cada secao volta na ultima aba aberta
function drawTabs(name) {
  const sec = SECTIONS.find(s => s[2].includes(name) || s[3]?.includes(name)), bar = $('#tabs');
  document.querySelectorAll('.nav-item[data-sec]').forEach(b => b.classList.toggle('active', b.dataset.sec === sec?.[0]));
  if (sec && sec[2].includes(name)) lastTab[sec[0]] = name;
  bar.hidden = !sec || sec[2].length < 2;
  bar.replaceChildren(...(bar.hidden ? [] : sec[2].map(n => { const b = el('button', 'tab' + (n === name ? ' active' : ''), esc(Pages[n].title)); b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', n === name); b.onclick = () => go(n); return b; })));
}
const drawSoon = () => go('network');

// o mesmo fundo pontilhado dos cartões do Início, usado pelo CSS nas outras telas
function drawArt() {
  const color = Theme.current() === 'light' ? '#000' : '#fff';
  const svg = Dash.wave(1).replace('<svg ', `<svg xmlns="http://www.w3.org/2000/svg" fill="${color}" `).replace(' aria-hidden="true"', '');
  document.documentElement.style.setProperty('--ds-wave', `url("data:image/svg+xml,${encodeURIComponent(svg)}")`);
}

// cartão do menu com a última nota do diagnóstico
async function railScore() {
  const last = await window.api.diag.last(), r = last?.result, box = $('#railScore'); if (!box) return;
  const n = r?.overall, pend = r ? r.findings.filter(f => f.sev === 'critical' || f.sev === 'warn').length : 0;
  $('#railDot').hidden = !pend;
  box.innerHTML = `<div class="rail-score-top"><div><span>Nota do PC</span><b>${n ?? '—'}<small>${n == null ? '' : '/100'}</small></b></div><button class="rail-round" title="Abrir o Diagnóstico" aria-label="Abrir o Diagnóstico">${icon('diag')}</button></div>
    <p>${r ? (pend ? `Resolva ${pend} pendência(s) para subir a nota` : 'Nenhuma pendência no último diagnóstico') : 'Faça o diagnóstico para ver a nota'}</p>
    <div class="rail-meter"><i style="width:${Math.max(18, n || 0)}%"><b>${n == null ? '—' : n + '%'}</b></i></div>`;
  box.querySelector('button').onclick = () => go('diag');
}

go = (name, params) => {
  if (!Pages[name]) return;
  if (current && S.hist) railScore();
  Pages[current]?.destroy?.();
  current = name;
  drawTabs(name);
  const page = $('#page'); page.replaceChildren();
  const root = el('div', 'page-in'); page.append(root);
  Pages[name].render(root, params);
  const parent = SECTIONS.find(s => s[3]?.includes(name));
  if (parent) { const b = el('button', 'link page-back', `‹ ${esc(parent[0])}`); b.onclick = () => go(lastTab[parent[0]] || parent[2][0]); root.prepend(b); }
};

function addLog(line) {
  S.logs.push(line); if (S.logs.length > 500) S.logs.shift();
  const pre = $('#logText'); const m = line.match(/\] \[(\w+)\]/);
  pre.append(el('span', m ? 'l-' + m[1] : '', esc(line) + '\n'));
  if (pre.childNodes.length > 2000) pre.firstChild.remove();
  pre.scrollTop = pre.scrollHeight;
}

function showName(name) {
  S.name = name || '';
  const shown = S.name || S.user || 'Alchemy Tweaks';
  $('#railName').textContent = shown; $('#railAvatar').textContent = shown.slice(0, 1).toUpperCase();
}

const FEATURES = [
  ['diag', 'Diagnóstico e Check-up', 'mede o PC e mostra o que fazer primeiro, sem alterar nada na análise'],
  ['tweaks', 'Ajustes do Windows', 'cada um com risco e benefício; o app guarda o valor anterior para você reverter'],
  ['spark', 'IA no seu PC', 'conversa sobre as medições, roda sem internet e só age quando você clica em Sim'],
  ['bench', 'Desempenho e jogos', 'captura FPS, compara antes e depois e diz se um ajuste valeu a pena'],
];
// relatório para o suporte: a pessoa lê e edita antes; o app copia e abre o Discord, quem cola e envia é ela
async function reportProblem() {
  const asked = confirmModal('Reportar um problema', `<p>Peça ajuda no nosso Discord. O app monta o texto; <b>quem envia é você</b>.</p>
    <ol class="rp-steps"><li><b>Aqui:</b> conte o problema e confira os dados.</li><li><b>Copiar:</b> o botão abaixo copia tudo e abre o Discord.</li><li><b>No Discord:</b> cole no fórum <b>suporte</b> e publique.</li></ol>
    <label class="rp-label">O que aconteceu?<textarea id="rp-what" class="inp rp-box" rows="3" maxlength="400" placeholder="O que você fez, o que esperava e o que apareceu"></textarea></label>
    <label class="rp-label">Dados que vão junto <small>(pode apagar o que quiser)</small><textarea id="rp-data" class="inp rp-box rp-data" rows="7" maxlength="1550" readonly>Lendo o seu PC e o log…</textarea></label>
    <p class="s">Nomes, caminhos de pasta, e-mail e IP são retirados. O app não envia nada sozinho.</p>`, 'Copiar e abrir o Discord');
  const box = $('#rp-data'), what = $('#rp-what'), ok = $('#mOk');
  ok.disabled = true; what.focus();
  window.api.report.draft().catch(() => 'Não consegui ler os dados do PC.').then(t => { if (!box.isConnected) return; box.value = t; box.readOnly = false; ok.disabled = false; });
  const send = await asked; ok.disabled = false;
  if (!send) return;
  await window.api.report.send(`O que aconteceu: ${what.value.trim() || '(escreva aqui)'}\n\n${box.value}`);
  // fica na tela enquanto a pessoa está no Discord: um aviso rápido sumiria antes de ela chegar lá
  await confirmModal('Texto copiado. Agora, no Discord:', `<ol class="rp-steps"><li>Na primeira vez, aceite o convite para entrar no servidor.</li><li>Abra o fórum <b>suporte</b> e clique em <b>Nova postagem</b>.</li><li>Escreva um título curto, como “Tela azul ao abrir o jogo”.</li><li>Clique na caixa de mensagem, aperte <b>Ctrl+V</b> e publique.</li><li>Quando resolver, reaja com ✅ na resposta que resolveu e marque a etiqueta <b>Resolvido</b>.</li></ol>`, 'Entendi', true);
}

// boas-vindas: na primeira abertura, e de novo ao clicar no nome
async function welcome() {
  await confirmModal(S.name ? `Olá, ${S.name}!` : 'Bem-vindo ao Alchemy Tweaks', `<p>Um app para entender e otimizar o seu PC com medições, não com promessas.</p>
    <div class="wl-list">${FEATURES.map(([ic, t, s]) => `<div>${icon(ic)}<span><b>${t}</b><small>${s}</small></span></div>`).join('')}</div>
    <label class="wl-name">Como posso te chamar? <small>(opcional)</small><input id="wl-name" class="inp" maxlength="30" autocomplete="off" value="${esc(S.name || '')}" placeholder="Seu nome"></label>
    <p class="s">O nome e as medições ficam só neste PC. Nada é alterado sem a sua confirmação.</p>`, 'Começar', true);
  const p = await window.api.profile.set($('#wl-name')?.value || '');
  showName(p.name);
  if (current === 'home') go('home');
}

(async function init() {
  const d = await window.api.init();
  S.resume = d.resume; Object.assign(S, { tweaks: d.tweaks, profiles: d.profiles, applied: d.applied, admin: d.admin, version: d.version });
  S.logs = d.logs || [];

  $('#nav').append(...SECTIONS.map(([title, ic, pages]) => {
    const b = el('button', 'nav-item', `${icon(ic)}<span>${title}</span>`);
    b.dataset.sec = title; b.onclick = () => go(lastTab[title] || pages[0]); return b;
  }));
  $('#adminChip').className = d.admin ? 'ok' : 'warn';
  $('#adminChip').textContent = d.admin ? 'Administrador' : 'Sem administrador';
  S.user = d.user; S.host = d.host;
  const profile = await window.api.profile.get();
  showName(profile?.name);
  for (const x of [$('#railAvatar'), $('#railName')]) { x.style.cursor = 'pointer'; x.title = 'Mudar o seu nome e rever a apresentação'; x.onclick = () => welcome(); }
  $('#railBell').onclick = () => go('diag');
  $('#railSearch').onkeydown = e => {   // Enter leva o texto para a busca da tela Tweaks
    if (e.key !== 'Enter') return; const q = e.target.value; e.target.value = '';
    go('tweaks'); Pages.tweaks.focusSearch(); const box = $('#tw-search'); if (box) { box.value = q; box.dispatchEvent(new Event('input', { bubbles: true })); }
  };
  railScore();
  $('#adminBanner').hidden = d.admin;
  if (!profile) welcome();
  $('#btnAdmin').onclick = () => window.api.relaunchAdmin();
  $('#btnTheme').onclick = () => { Theme.toggle(); window.api.syncTitlebar(); drawArt(); if (current === 'network') drawSoon(); };
  $('#btnHardware').onclick = () => go('hardware');
  $('#btnExport').onclick = async () => {
    if (!(await window.api.diag.last())) return toast('Faça o diagnóstico primeiro.');
    const r = await window.api.diag.export(); if (r?.error) toast(r.error); else if (r?.path) toast('Relatório salvo.');
  };
  drawArt();
  $('#btnLogs').onclick = () => ($('#logPanel').hidden = !$('#logPanel').hidden);
  $('#btnCloseLogs').onclick = () => ($('#logPanel').hidden = true);
  $('#btnOpenLogs').onclick = () => window.api.openLogs();
  $('#btnReport').onclick = reportProblem;
  $('#btnCommunity').onclick = () => window.api.community();
  addEventListener('keydown', e => {
    if (e.ctrlKey && e.key.toLowerCase() === 'k') { e.preventDefault(); if (current !== 'tweaks') go('tweaks'); Pages.tweaks.focusSearch(); }
  });

  // fase de captura: o botão da IA fica dentro de cartões clicáveis, que não devem reagir a ele
  addEventListener('click', e => { const b = e.target.closest?.('[data-ai]'); if (!b) return; e.stopPropagation(); go('consult', { ask: b.dataset.ai }); }, true);

  S.logs.forEach(l => { const m = l.match(/\] \[(\w+)\]/); $('#logText').append(el('span', m ? 'l-' + m[1] : '', esc(l) + '\n')); });
  window.api.onLog(l => addLog(l));
  window.api.onLive(l => { S.live = l; S.hist = [...S.hist, { at: Date.now(), cpu: l.cpu, ram: Math.round(l.ramUsed / l.ramTotal * 100) }].slice(-60); if (current === 'home') Pages.home.onLive(); });
  window.api.hk.health().then(h => { S.health = h; if (current === 'home') Pages.home.render($('#page .page-in'), {}); });
  window.api.sysinfo().then(s => { S.sys = s; if (current === 'home') Pages.home.render($('#page .page-in'), {}); });

  go(new URLSearchParams(location.search).get('page') || (d.resume ? 'setup' : 'home'));
})();
