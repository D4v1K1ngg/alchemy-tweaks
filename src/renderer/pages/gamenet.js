// Painel "Firewall e QoS por jogo", montado dentro da pagina Avancado.
const GameNet = (() => {
  const G = { st: null, game: 'CS2', busy: false };
  let box;

  async function act(title, body, ok, fn) {
    if (!S.admin) return toast('Execute como administrador para aplicar esta alteração.');
    if (!(await confirmModal(title, body, ok))) return;
    G.busy = true; paint();
    const r = await fn();
    G.busy = false;
    toast(r.error || (!r.ok && 'Falha — veja os logs') || 'Concluído.');
    G.st = await window.api.gamenet.status(); paint();
  }

  function paint() {
    if (!box?.isConnected) return;
    const st = G.st;
    if (!st) { box.innerHTML = '<div class="muted-note">Lendo regras…</div>'; return; }
    const games = st.games, cur = games[G.game];
    const custom = G.game === 'Personalizado';
    const v = (id, d) => box.querySelector(id)?.value ?? d;
    box.innerHTML = `<div class="kvrow"><span>Jogo</span><select id="gn-game" class="select">${[...Object.keys(games), 'Personalizado'].map(g => `<option ${g === G.game ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></div>
      <div class="gn-form">
        <label>Nome da regra<input id="gn-name" class="inp" value="${custom ? '' : esc(G.game)}" ${custom ? '' : 'readonly'} maxlength="40"></label>
        <label>Portas TCP<input id="gn-tcp" class="inp" value="${custom ? '' : esc(cur.tcp)}" ${custom ? '' : 'readonly'} placeholder="ex: 443, 27015-27030"></label>
        <label>Portas UDP<input id="gn-udp" class="inp" value="${custom ? '' : esc(cur.udp)}" ${custom ? '' : 'readonly'} placeholder="ex: 3478-3479"></label>
        <label>Executável (QoS)<input id="gn-exe" class="inp" value="${custom ? '' : esc(cur.exe)}" ${custom ? '' : 'readonly'} placeholder="ex: cs2.exe"></label>
      </div>
      <div class="btnrow"><button class="btn small" id="gn-fw" ${G.busy ? 'disabled' : ''}>Criar regras de firewall</button><button class="btn small" id="gn-qos" ${G.busy ? 'disabled' : ''}>Aplicar QoS DSCP 46</button></div>
      <div class="gn-state">
        <div><b>Regras Alchemy_FW_*</b> <span class="badge applied">${st.fw.length}</span><div class="s">${st.fw.length ? esc([...new Set(st.fw.map(r => r.name.replace(/^Alchemy_FW_/, '').replace(/_(TCP|UDP)_(IN|OUT)$/, '')))].join(', ')) : 'Nenhuma regra criada.'}</div>
          <button class="btn ghost small" id="gn-fw-rm" ${st.fw.length && !G.busy ? '' : 'disabled'}>Remover todas</button></div>
        <div><b>Políticas QoS do Alchemy</b> <span class="badge applied">${st.qos.length}</span><div class="s">${st.qos.length ? esc(st.qos.map(p => `${p.name} (${p.exe})`).join(', ')) : 'Nenhuma política criada.'}</div>
          <button class="btn ghost small" id="gn-qos-rm" ${st.qos.length && !G.busy ? '' : 'disabled'}>Remover todas</button></div>
      </div>`;
    $('#gn-game', box).onchange = e => { G.game = e.target.value; paint(); };
    $('#gn-fw', box).onclick = () => {
      const a = { name: v('#gn-name'), tcp: v('#gn-tcp'), udp: v('#gn-udp') };
      act('Criar regras de firewall?', `<p>Libera <b>entrada e saída</b> para <b>${esc(a.name || '…')}</b>:</p><ul><li>TCP: ${esc(a.tcp || '—')}</li><li>UDP: ${esc(a.udp || '—')}</li></ul><p class="s">Regras de permissão no Firewall do Windows, com prefixo <code>Alchemy_FW_</code>. Podem ser removidas todas de uma vez.</p>`, 'Criar', () => window.api.gamenet.fwApply(a));
    };
    $('#gn-qos', box).onclick = () => {
      const a = { name: v('#gn-name'), exe: v('#gn-exe') };
      act('Aplicar QoS DSCP 46?', `<p>Marca o tráfego de <b>${esc(a.exe || '…')}</b> com DSCP 46 (prioridade expressa) via Policy-based QoS, o mesmo formato do gpedit.msc.</p><p class="s">Só ajuda se o roteador respeitar DSCP. Políticas criadas aqui ficam marcadas e só elas são removidas pelo botão “Remover”.</p>`, 'Aplicar', () => window.api.gamenet.qosApply(a));
    };
    $('#gn-fw-rm', box).onclick = () => act('Remover regras de firewall?', `<p>Remove as <b>${st.fw.length}</b> regras <code>Alchemy_FW_*</code>. Regras suas ou do sistema não são tocadas.</p>`, 'Remover', () => window.api.gamenet.fwRemove());
    $('#gn-qos-rm', box).onclick = () => act('Remover políticas QoS?', `<p>Remove somente as políticas criadas pelo Alchemy.</p>`, 'Remover', () => window.api.gamenet.qosRemove());
  }

  return { async mount(el) { box = el; paint(); G.st = await window.api.gamenet.status(); paint(); } };
})();
