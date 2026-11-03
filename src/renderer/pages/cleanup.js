(() => {
const C = { mem: null, startup: null, bloat: null, busy: false, bsel: new Set() };
let root;

async function act(title, body, ok, fn, after) {
  if (!S.admin) return toast('Execute como administrador para aplicar esta alteração.');
  if (!(await confirmModal(title, body, ok))) return;
  C.busy = true; paint();
  const r = await fn();
  C.busy = false;
  toast(r.error || (r.ok === false && 'Falha — veja os logs') || (r.fail ? `${r.ok} ok, ${r.fail} com falha — veja os logs` : 'Concluído.'));
  if (after) await after(); paint();
}

const refreshMem = async () => { C.mem = await window.api.hk.memStatus(); paint(); };
const refreshStartup = async () => { C.startup = await window.api.hk.startupList(); paint(); };
const refreshBloat = async () => { C.bloat = await window.api.hk.bloatList(); C.bsel.clear(); paint(); };

function paint() {
  if (!root?.isConnected) return;
  const gb = x => (x / 2 ** 30).toFixed(1);
  const m = C.mem;
  $('#cl-mem', root).innerHTML = !m ? '<div class="muted-note">Lendo memória…</div>' : m.error ? `<div class="notice err">${esc(m.error)}</div>` : `
    <div class="mem-bar"><i style="width:${(m.standby / m.total * 100).toFixed(1)}%" class="b1"></i><i style="width:${(m.modified / m.total * 100).toFixed(1)}%" class="b2"></i><i style="width:${(m.free / m.total * 100).toFixed(1)}%" class="b3"></i></div>
    <div class="legend"><span><i class="b1"></i>Standby (cache) ${gb(m.standby)} GB</span><span><i class="b3"></i>Livre ${gb(m.free)} GB</span><span><i class="b2"></i>Modificada ${gb(m.modified)} GB</span><span>Total ${gb(m.total)} GB</span></div>
    <p class="s">O Windows guarda arquivos recentes em cache (“standby”) e libera quando um programa pede memória. Alguns jogos sofrem travadas quando o cache fica muito cheio; limpar é seguro e o cache se refaz sozinho.</p>
    <div class="btnrow"><button class="btn small" id="cl-purge" ${C.busy ? 'disabled' : ''}>Limpar memória standby agora</button><button class="btn ghost small" id="cl-mem-r">Atualizar</button></div>`;
  $('#cl-purge', root)?.addEventListener('click', () => act('Limpar memória standby?', '<p>Libera o cache de arquivos do Windows (standby). Nada é apagado do disco; os programas podem reabrir um pouco mais devagar na primeira vez.</p>', 'Limpar', () => window.api.hk.memPurge(), refreshMem));
  $('#cl-mem-r', root)?.addEventListener('click', refreshMem);

  const su = C.startup;
  $('#cl-startup', root).innerHTML = !su ? '<div class="muted-note">Lendo itens de inicialização…</div>' : !su.length ? '<div class="muted-note">Nenhum item de inicialização encontrado.</div>' :
    `<div class="su-list">${su.map(i => `<div class="su"><div class="su-t"><b>${esc(i.name)}</b><span title="${esc(i.cmd)}">${esc(i.scope)} · ${esc(i.cmd)}</span></div><span class="switch ${i.disabled ? "" : "on"}" role="switch" data-su="${esc(i.id)}" aria-checked="${!i.disabled}"></span></div>`).join('')}</div>
     <p class="s" style="margin-top:8px">Desativar não apaga nada: usa o mesmo mecanismo do Gerenciador de Tarefas e pode ser religado aqui. Apps que se iniciam por tarefas agendadas ou serviços não aparecem nesta lista.</p>`;
  root.querySelectorAll('[data-su]').forEach(sw => (sw.onclick = () => {
    if (C.busy) return;
    const it = su.find(x => x.id === sw.dataset.su), enable = it.disabled;
    act(enable ? 'Ativar na inicialização?' : 'Desativar na inicialização?', `<p><b>${esc(it.name)}</b></p><p class="s">${esc(it.cmd)}</p>${!enable && /SecurityHealth/i.test(it.name) ? '<p style="color:var(--r-exp)">Este é o ícone do Windows Security na bandeja; a proteção continua ativa, só o ícone deixa de iniciar.</p>' : ''}`, enable ? 'Ativar' : 'Desativar',
      () => window.api.hk.startupSet({ id: it.id, enable }), refreshStartup);
  }));

  const bl = C.bloat;
  $('#cl-bloat', root).innerHTML = !bl ? '<div class="muted-note">Procurando apps pré-instalados…</div>' : bl.error ? `<div class="notice err">${esc(bl.error)}</div>` : !bl.length ? '<div class="muted-note">Nenhum app pré-instalado removível encontrado — seu Windows já está limpo. ✔</div>' :
    `<div class="su-list">${bl.map(a => `<div class="su bl ${C.bsel.has(a.full) ? 'sel' : ''}" data-bl="${esc(a.full)}"><div class="su-t"><b>${esc(a.name)}</b><span>${esc(a.version)}</span></div><span class="switch ${C.bsel.has(a.full) ? 'on' : ''}" role="switch"></span></div>`).join('')}</div>
     <div class="btnrow"><button class="btn small" id="cl-bl-rm" ${C.bsel.size && !C.busy ? '' : 'disabled'}>Remover selecionados (${C.bsel.size})</button></div>
     <p class="s" style="margin-top:8px">A remoção vale para o seu usuário e não tem “desfazer” aqui: para recuperar, reinstale pela Microsoft Store.</p>`;
  root.querySelectorAll('[data-bl]').forEach(r => (r.onclick = () => { const f = r.dataset.bl; C.bsel.has(f) ? C.bsel.delete(f) : C.bsel.add(f); paint(); }));
  $('#cl-bl-rm', root)?.addEventListener('click', () => {
    const sel = bl.filter(a => C.bsel.has(a.full));
    act('Remover apps?', `<p>Serão removidos do seu usuário:</p><ul>${sel.map(a => `<li>${esc(a.name)}</li>`).join('')}</ul><p style="color:var(--r-exp)">Não há desfazer neste app; reinstale pela Microsoft Store se precisar.</p>`, 'Remover', () => window.api.hk.bloatRemove({ full: [...C.bsel] }), refreshBloat);
  });
}

Pages.cleanup = {
  title: 'Limpeza', icon: 'clean',
  render(r) {
    root = r;
    r.innerHTML = `<div class="nw"><div class="page-head"><h1>Limpeza e inicialização</h1><span class="sub-note">Memória, programas que iniciam com o Windows e apps pré-instalados</span></div>
      <div class="panel"><div class="panel-h"><h3>Memória em standby</h3></div><div id="cl-mem"></div></div>
      <div class="grid2" style="margin-top:14px">
        <div class="panel"><div class="panel-h"><h3>Inicialização do Windows</h3><button class="btn ghost small" id="cl-su-r">Atualizar</button></div><div id="cl-startup"></div></div>
        <div class="panel"><div class="panel-h"><h3>Apps pré-instalados</h3><button class="btn ghost small" id="cl-bl-r">Atualizar</button></div><div id="cl-bloat"></div></div>
      </div></div>`;
    $('#cl-su-r', r).onclick = refreshStartup; $('#cl-bl-r', r).onclick = refreshBloat;
    paint(); refreshMem(); refreshStartup(); refreshBloat();
  },
  destroy() { root = null; },
};
})();
