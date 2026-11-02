(() => {
const CHIP = { 0: ['ok', 'CHIP 0 · direto na CPU'], 1: ['warn', 'CHIP 1 · via chipset'] };
const U = { data: null, busy: false };
let root;

const chipBadge = c => `<span class="chip ${CHIP[c]?.[0] || ''}">${CHIP[c]?.[1] || 'Controlador não identificado'}</span>`;

function paint() {
  if (!root?.isConnected) return;
  const box = $('#us-body', root), d = U.data;
  if (U.busy && !d) { box.innerHTML = '<div class="panel"><div class="muted-note">Lendo controladores e periféricos…</div></div>'; return; }
  if (!d) return;
  if (d.error) { box.innerHTML = `<div class="notice err">${esc(d.error)}</div>`; return; }
  const kindIcon = { Mouse: '🖱', Teclado: '⌨', 'Áudio': '🎧', Controle: '🎮' };
  box.innerHTML = `
    ${d.advice ? `<div class="notice warn" style="margin-bottom:14px">${esc(d.advice)}</div>` : ''}
    <div class="grid2">
      <div class="panel"><div class="panel-h"><h3>Periféricos de baixa latência</h3><span>${d.devices.length} detectado(s)</span></div>
        <div class="dev-list">${d.devices.length ? d.devices.map(x => `<div class="dev"><div class="dev-ico">${kindIcon[x.kind] || '•'}</div>
          <div class="dev-t"><b>${esc(x.name)}</b><span>${esc(x.kind)} · ${esc(x.controllerModel || 'controlador não identificado')}</span></div>${chipBadge(x.chip)}</div>`).join('') : '<div class="muted-note">Nenhum mouse, teclado, controle ou áudio USB encontrado.</div>'}</div></div>
      <div class="panel"><div class="panel-h"><h3>Controladores USB</h3><span>${d.controllers.length} encontrado(s)</span></div>
        <div class="ctl-list">${d.controllers.map((c, i) => `<div class="ctl"><div class="ctl-h"><b>${esc(c.model)}</b>${chipBadge(c.chip)}</div>
          <div class="s">${esc(c.platform)} · ${esc(c.usb)}</div>
          <div class="ctl-f"><span class="badge ${c.msi === 1 ? 'r-baixo' : 'r-mod'}">${esc(c.msiLabel)}</span><span class="badge applied">Prioridade ${esc(c.priorityLabel)}</span>
            ${c.msi === 1 && c.priority === 3 ? '' : `<button class="btn small" data-msi="${i}">Ativar MSI + prioridade alta</button>`}
            <button class="btn ghost small" data-undo="${i}" title="Restaura o valor salvo antes da alteração">Reverter</button></div></div>`).join('')}</div></div>
    </div>`;
  box.querySelectorAll('[data-msi]').forEach(b => (b.onclick = () => msi(d.controllers[b.dataset.msi], true)));
  box.querySelectorAll('[data-undo]').forEach(b => (b.onclick = () => msi(d.controllers[b.dataset.undo], false)));
}

async function msi(c, enable) {
  if (!S.admin) return toast('Execute como administrador para alterar o MSI.');
  const body = enable
    ? `<p><b>${esc(c.model)}</b></p><p>Vai gravar <code>MSISupported=1</code> e <code>DevicePriority=Alta</code> no registro deste controlador. O valor atual é salvo antes, para reverter depois.</p>
       <p style="color:var(--r-exp)">Alteração de baixo nível: pode causar instabilidade no USB em alguns drivers. Mouse e teclado ligados nele podem parar de responder até o próximo boot. Recomendo criar um ponto de restauração (aba Tweaks) antes.</p><p>Requer reiniciar o PC.</p>`
    : `<p><b>${esc(c.model)}</b></p><p>Restaura MSI e prioridade para os valores salvos antes da alteração.</p>`;
  if (!(await confirmModal(enable ? 'Ativar MSI?' : 'Reverter MSI?', body, enable ? 'Ativar' : 'Reverter'))) return;
  const r = await window.api.usbMsi({ id: c.id, enable });
  if (r.error || !r.ok) toast(r.error || 'Falha ao alterar — veja os logs.'); else toast(enable ? 'MSI ativado — reinicie o PC para valer.' : 'MSI revertido.');
  scan();
}

async function scan() {
  U.busy = true; if (root?.isConnected) { $('#us-scan', root).disabled = true; paint(); }
  U.data = await window.api.usbScan();
  U.busy = false; if (root?.isConnected) { $('#us-scan', root).disabled = false; paint(); }
}

Pages.usb = {
  title: 'USB', icon: 'usb',
  render(r) {
    root = r;
    r.innerHTML = `<div class="nw"><div class="page-head"><h1>Periféricos USB</h1><span class="sub-note">Scan somente leitura · MSI só é alterado com sua confirmação</span>
      <button class="btn small" id="us-scan" style="margin-left:auto">Escanear novamente</button></div><div id="us-body"></div></div>`;
    $('#us-scan', r).onclick = scan; paint();
    if (!U.data && !U.busy) scan();
  },
  destroy() { root = null; },
};
})();
