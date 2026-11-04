(() => {
const PRIO = [[2, 'Normal'], [6, 'Acima do normal'], [3, 'Alta']];
const V = { exe: null, prio: null, cfg: null, ifaces: null, mtuBest: null, mtuBusy: false, selIface: null };
let root;
const base = p => (p || '').split(/[\\/]/).pop();

async function guarded(title, body, ok, fn) {
  if (!S.admin) return toast('Execute como administrador para aplicar esta alteração.');
  if (!(await confirmModal(title, body, ok))) return;
  const r = await fn();
  toast(r.error || (!r.ok && 'Falha — veja os logs') || 'Concluído.');
}

async function refreshExe() {
  if (!V.exe) { V.prio = V.cfg = null; paint(); return; }
  [V.prio, V.cfg] = await Promise.all([window.api.adv.prioStatus({ exe: V.exe }), window.api.adv.cfgStatus({ exe: V.exe })]);
  paint();
}

async function refreshIfaces() { V.ifaces = await window.api.adv.ifaces(); V.selIface ||= V.ifaces[0]?.name; paint(); }

const CFG_LABEL = { ON: ['r-baixo', 'Ativo (padrão seguro)'], OFF: ['r-exp', 'Desativado'], NOTSET: ['applied', 'Segue o sistema'], INDISPONIVEL: ['r-mod', 'Indisponível neste Windows'] };

function paint() {
  if (!root?.isConnected) return;
  const exe = V.exe, name = base(exe);
  const prio = V.prio, cfg = V.cfg, cl = CFG_LABEL[cfg?.state] || ['', cfg?.state || '—'];
  $('#ad-game', root).innerHTML = `
    <div class="game-pick"><button class="btn" id="ad-pick">Selecionar .exe do jogo</button><span class="s">${exe ? esc(exe) : 'Nenhum executável selecionado'}</span></div>
    ${exe && prio?.error ? `<div class="notice err">${esc(prio.error)}</div>` : ''}
    <div class="grid2" style="margin-top:12px">
      <div class="panel inner"><h3>Prioridade de CPU persistente</h3><p class="s">Grava uma regra do Windows (IFEO) para o jogo abrir sempre com a prioridade escolhida. Também aplica agora se ele estiver aberto.</p>
        <div class="kvrow"><span>Atual</span><b>${exe ? esc(prio?.label || '…') : '—'}</b></div>
        <div class="btnrow">${PRIO.map(([v, l]) => `<button class="btn small" data-prio="${v}" ${exe ? '' : 'disabled'}>${l}</button>`).join('')}<button class="btn ghost small" data-prio="rm" ${exe && prio?.value != null ? '' : 'disabled'}>Remover regra</button></div></div>
      <div class="panel inner"><h3>Control Flow Guard (CFG)</h3><p class="s">Mitigação de segurança do Windows que pode custar alguns FPS em jogos específicos. A alteração vale só para este executável.</p>
        <div class="kvrow"><span>Estado</span>${exe ? `<span class="badge ${cl[0]}">${cl[1]}</span>` : '<b>—</b>'}</div>
        <div class="btnrow"><button class="btn small" id="ad-cfg-off" ${exe && cfg?.state !== 'INDISPONIVEL' ? '' : 'disabled'}>Desativar para este jogo</button><button class="btn ghost small" id="ad-cfg-on" ${exe && cfg?.state !== 'INDISPONIVEL' ? '' : 'disabled'}>Restaurar</button></div></div>
    </div>`;
  $('#ad-pick', root).onclick = async () => { const p = await window.api.adv.pick(); if (p) { V.exe = p; refreshExe(); } };
  root.querySelectorAll('[data-prio]').forEach(b => (b.onclick = () => {
    const v = b.dataset.prio === 'rm' ? null : Number(b.dataset.prio), lbl = v == null ? 'Remover a regra' : `Prioridade ${PRIO.find(p => p[0] === v)[1]}`;
    guarded(`${lbl}?`, `<p><b>${esc(name)}</b></p><p>${v == null ? 'Remove a regra persistente e restaura o valor que existia antes.' : 'Grava <code>CpuPriorityClass</code> no registro (HKLM\\…\\Image File Execution Options). O valor anterior é salvo para reverter.'}</p>${v === 3 ? '<p style="color:var(--r-exp)">Prioridade Alta pode prejudicar outros apps durante o jogo.</p>' : ''}`, 'Confirmar',
      () => window.api.adv.prioSet({ exe, value: v })).then(refreshExe);
  }));
  $('#ad-cfg-off', root).onclick = () => guarded('Desativar CFG?', `<p><b>${esc(name)}</b></p><p>Executa <code>Set-ProcessMitigation -Disable CFG</code> para este executável. O estado anterior é salvo para restaurar.</p><p style="color:var(--r-exp)">Reduz uma proteção contra exploração de memória nesse programa. Faça só com jogos de fonte confiável.</p>`, 'Desativar', () => window.api.adv.cfgSet({ exe, disable: true })).then(refreshExe);
  $('#ad-cfg-on', root).onclick = () => guarded('Restaurar CFG?', `<p><b>${esc(name)}</b></p><p>Volta ao estado salvo antes da alteração.</p>`, 'Restaurar', () => window.api.adv.cfgSet({ exe, disable: false })).then(refreshExe);

  // MTU
  const ifs = V.ifaces, cur = ifs?.find(i => i.name === V.selIface);
  $('#ad-mtu', root).innerHTML = !ifs ? '<div class="muted-note">Lendo interfaces…</div>' : `
    <div class="kvrow"><span>Interface</span><select id="ad-if" class="select">${ifs.map(i => `<option ${i.name === V.selIface ? "selected" : ""}>${esc(i.name)}</option>`).join('')}</select></div>
    <div class="kvrow"><span>MTU atual</span><b>${cur?.mtu ?? '—'}</b></div>
    <div class="kvrow"><span>Melhor MTU medido</span><b>${V.mtuBusy ? 'medindo…' : V.mtuBest?.error ? esc(V.mtuBest.error) : V.mtuBest?.mtu ?? '—'}</b></div>
    <div class="btnrow"><button class="btn small" id="ad-mtu-find" ${V.mtuBusy ? 'disabled' : ''}>Medir (somente leitura)</button>
      <button class="btn small" id="ad-mtu-set" ${V.mtuBest?.mtu && cur && V.mtuBest.mtu !== cur.mtu ? '' : 'disabled'}>Aplicar ${V.mtuBest?.mtu ?? ''}</button><button class="btn ghost small" id="ad-mtu-rev">Reverter</button></div>`;
  $('#ad-if', root)?.addEventListener('change', e => { V.selIface = e.target.value; paint(); });
  $('#ad-mtu-find', root)?.addEventListener('click', async () => { V.mtuBusy = true; paint(); V.mtuBest = await window.api.adv.mtuBest(); V.mtuBusy = false; paint(); });
  $('#ad-mtu-set', root)?.addEventListener('click', () => guarded('Aplicar MTU?', `<p><b>${esc(V.selIface)}</b>: ${cur.mtu} → <b>${V.mtuBest.mtu}</b></p><p>Usa <code>netsh interface ipv4 set subinterface</code>. O valor atual é salvo para reverter.</p><p class="s">O MTU medido é o maior pacote que chega ao 1.1.1.1 sem fragmentar; se a sua rota usar PPPoE/VPN, ele costuma ser menor que 1500.</p>`, 'Aplicar', () => window.api.adv.mtuSet({ name: V.selIface, mtu: V.mtuBest.mtu })).then(refreshIfaces));
  $('#ad-mtu-rev', root)?.addEventListener('click', () => guarded('Reverter MTU?', `<p>Restaura o MTU de <b>${esc(V.selIface)}</b> para o valor salvo antes da alteração.</p>`, 'Reverter', () => window.api.adv.mtuRevert({ name: V.selIface })).then(refreshIfaces));
}

Pages.advanced = {
  title: 'Avançado', icon: 'adv',
  render(r) {
    root = r;
    r.innerHTML = `<div class="nw"><div class="page-head"><h1>Ajustes avançados</h1><span class="sub-note">Cada alteração pede confirmação e guarda o valor original para reverter</span></div>
      <div class="panel"><div class="panel-h"><h3>Por jogo</h3></div><div id="ad-game"></div></div>
      <div class="grid2" style="margin-top:14px"><div class="panel"><div class="panel-h"><h3>Firewall e QoS por jogo</h3></div><div id="ad-gn"></div></div>
        <div class="panel"><div class="panel-h"><h3>MTU da rede</h3></div><div id="ad-mtu"></div></div></div></div>`;
    GameNet.mount($('#ad-gn', r)); paint(); if (!V.ifaces) refreshIfaces(); else paint();
  },
  destroy() { root = null; },
};
})();
