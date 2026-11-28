// Tela de progresso reutilizavel: anel circular com porcentagem, cronometro, tempo restante estimado, item atual e
// lista dos ultimos resultados. Uso:
//   Progress.open({ title, total, onCancel })       total = numero de itens (ou omita e use pct)
//   Progress.set({ done, pct, label, sub, restartClock })   pct (0-100) tem prioridade sobre done/total; sem nenhum = indeterminado
//   Progress.log(texto, ok, detalhe)                entra na lista de ultimos resultados
//   Progress.finish({ ok, title, text, rows })      mostra o resumo e o botao Fechar
const Progress = (() => {
  const R = 78, C = 2 * Math.PI * R;
  let box, st = null, timer;
  const fmt = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = s % 60; return `${h ? h + ':' + String(m).padStart(2, '0') : String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`; };

  function mount() {
    box?.remove();
    box = document.createElement('div'); box.className = 'pg-overlay'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-live', 'polite');
    box.innerHTML = `<div class="pg-card">
      <h2 class="pg-title"></h2>
      <div class="pg-ring"><svg viewBox="0 0 180 180"><defs><linearGradient id="pgg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc15c"/><stop offset="1" stop-color="#ffa928"/></linearGradient></defs>
        <circle cx="90" cy="90" r="${R}" class="pg-track"/><circle cx="90" cy="90" r="${R}" class="pg-bar" stroke-dasharray="${C}" stroke-dashoffset="${C}" transform="rotate(-90 90 90)"/></svg>
        <div class="pg-center"><b class="pg-pct">0%</b><span class="pg-small"></span></div></div>
      <div class="pg-label"></div><div class="pg-sub"></div>
      <div class="pg-stats"><div><span>Decorrido</span><b class="pg-el">00:00</b></div><div><span>Restante (estimado)</span><b class="pg-eta">calculando…</b></div><div><span class="pg-cnt-l">Etapas</span><b class="pg-cnt">—</b></div></div>
      <ul class="pg-log"></ul>
      <div class="pg-actions"></div></div>`;
    document.body.append(box);
  }
  const q = s => box.querySelector(s);

  function eta() {
    if (!st || st.pct == null || st.pct < 2 || st.pct >= 100) return null;
    const el = (Date.now() - st.tEta) / 1000, base = st.pct - st.pct0;
    if (base < 1 || el < 1.5) return null;
    return el * (100 - st.pct) / base;
  }

  function render() {
    if (!box || !st) return;
    const pct = st.finished ? 100 : st.pct, indet = pct == null;
    box.classList.toggle('indet', indet && !st.finished); box.classList.toggle('done', !!st.finished); box.classList.toggle('bad', !!st.finished && !st.ok);
    q('.pg-title').textContent = st.title;
    q('.pg-bar').style.strokeDashoffset = indet ? C * 0.75 : C * (1 - Math.max(0, Math.min(100, pct)) / 100);
    q('.pg-pct').textContent = st.finished ? (st.ok ? '✓' : '!') : indet ? '…' : `${Math.floor(pct)}%`;
    q('.pg-small').textContent = st.finished ? (st.ok ? 'concluído' : 'com falhas') : indet ? 'em andamento' : st.total ? `${st.done} de ${st.total}` : '';
    q('.pg-label').textContent = st.finished ? st.text || '' : st.label || '';
    q('.pg-sub').textContent = st.finished ? '' : st.sub || '';
    const elapsed = ((st.finished ? st.tEnd : Date.now()) - st.t0) / 1000;
    q('.pg-el').textContent = fmt(elapsed);
    const e = eta();
    q('.pg-eta').textContent = st.finished ? '—' : e == null ? (indet ? 'indeterminado' : 'calculando…') : `≈ ${e > 5999 ? '99:59+' : fmt(e)}`;
    q('.pg-cnt-l').textContent = st.unit || 'Etapas'; q('.pg-cnt').textContent = st.total ? `${st.done}/${st.total}` : '—';
    q('.pg-log').innerHTML = st.logs.slice(-5).map(l => `<li class="${l.ok ? 'ok' : 'err'}"><i>${l.ok ? '✓' : '✗'}</i><span>${esc(l.text)}${l.detail ? `<small> — ${esc(l.detail)}</small>` : ''}</span></li>`).join('');
    const act = q('.pg-actions');
    if (st.finished) { if (!act.dataset.fin) { act.dataset.fin = '1'; act.innerHTML = `${st.rows?.length ? '<button class="btn" data-a="logs">Ver logs</button>' : ''}<button class="btn primary" data-a="close">Fechar</button>`; act.onclick = ev => { const a = ev.target.dataset.a; if (a === 'logs') { $('#logPanel').hidden = false; } if (a === 'close') Progress.close(); }; } }
    else if (st.cancel && !act.dataset.c) { act.dataset.c = '1'; act.innerHTML = '<button class="btn" data-a="cancel">Cancelar</button>'; act.onclick = () => { act.querySelector('button').disabled = true; st.cancel(); }; }
  }

  return {
    open({ title, total = null, unit = 'Etapas', onCancel = null }) {
      clearInterval(timer); mount();
      const now = Date.now();
      st = { title, total, unit, done: 0, pct: total ? 0 : null, pct0: 0, label: 'Preparando…', sub: '', t0: now, tEta: now, logs: [], finished: false, cancel: onCancel };
      render(); timer = setInterval(render, 250);
    },
    set(p) {
      if (!st) return;
      if (p.total != null) st.total = p.total;
      if (p.done != null) st.done = p.done;
      if (p.label != null) st.label = p.label;
      if (p.sub != null) st.sub = p.sub;
      if (p.pct !== undefined) st.pct = p.pct; else if (st.total) st.pct = Math.min(100, st.done / st.total * 100);
      if (p.restartClock) { st.tEta = Date.now(); st.pct0 = st.pct || 0; }
      render();
    },
    log(text, ok = true, detail = '') { if (st) { st.logs.push({ text, ok, detail }); render(); } },
    finish({ ok = true, title, text = '', rows = [] }) {
      if (!st) return;
      clearInterval(timer); st.finished = true; st.ok = ok; st.tEnd = Date.now(); if (title) st.title = title; st.text = text; st.rows = rows; st.pct = 100;
      if (rows.length) st.logs = rows.map(r => ({ text: r.text, ok: false, detail: r.detail })).slice(-5);
      render();
    },
    close() { clearInterval(timer); box?.remove(); box = null; st = null; },
    active: () => !!st && !st.finished,
  };
})();
