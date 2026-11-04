(() => {
const CAT_LABEL = { Otimizacao: 'Otimização', Privacidade: 'Privacidade', GPEdit: 'Políticas', Servicos: 'Serviços', Alchemy: 'Alchemy', Rede: 'Rede', Limpeza: 'Limpeza', Outros: 'Outros' };
const RISK_COLOR = { 'ALTO RISCO': 'var(--r-alto)', 'EXPERIMENTAL': 'var(--r-exp)', 'MODERADO': 'var(--r-mod)', 'BAIXO RISCO': 'var(--r-baixo)' };
let root, timer;

const bar = (pct, color = 'var(--gold)') => `<div class="bar"><i style="width:${Math.max(0, Math.min(100, pct))}%;background:${color}"></i></div>`;

function stats() {
  const applied = S.tweaks.filter(t => S.applied[t.id]);
  const byCat = {}, byRisk = {};
  S.tweaks.forEach(t => (byCat[t.cat] ||= { n: 0, a: 0 }).n++);
  applied.forEach(t => { byCat[t.cat].a++; byRisk[t.risk] = (byRisk[t.risk] || 0) + 1; });
  return { applied, byCat, byRisk };
}

function live() {
  const l = S.live; if (!root?.isConnected || !l) return;
  const set = (id, html) => { const e = $(id, root); if (e) e.innerHTML = html; };
  const ram = Math.round(l.ramUsed / l.ramTotal * 100);
  set('#h-cpu', ring(l.cpu, { size: 92, stroke: 8, color: 'var(--violet)', label: l.cpu + '%', sub: 'CPU' }));
  set('#h-ram', ring(ram, { size: 92, stroke: 8, color: 'var(--cyan)', label: ram + '%', sub: 'RAM' }));
  set('#h-ram-t', `${fmtBytes(l.ramUsed)} de ${fmtBytes(l.ramTotal)}`);
}

function render(r) {
  root = r;
  const { applied, byCat, byRisk } = stats();
  const agg = S.profiles.Agressivo || [];
  const cover = agg.length ? Math.round(agg.filter(id => S.applied[id]).length / agg.length * 100) : 0;
  const sys = S.sys;
  const recent = S.logs.filter(l => /\[(OK|ERROR|WARN)\]/.test(l)).slice(-6).reverse();

  r.innerHTML = `<div class="home">
    <section class="hero">
      <div class="hero-copy">
        <div class="eyebrow">Alchemy Tweaks · v${esc(S.version || '5.0')}</div>
        <h1>Seu PC, <em>afinado</em> para o máximo.</h1>
        <p>${S.tweaks.length} ajustes de desempenho, latência e privacidade — cada um com nível de risco, explicação clara e reversão garantida por snapshot.</p>
        <div class="hero-cta">
          <button class="btn primary big" id="h-diag">Analisar PC</button>
          <button class="btn big" id="h-opt">Otimizar agora</button>
          <button class="btn big" id="h-all">Explorar tweaks</button>
        </div>
        <div class="hero-chips">
          <span class="chip ${S.admin ? 'ok' : 'warn'}">${S.admin ? 'Administrador' : 'Sem administrador'}</span>
          <span class="chip">${applied.length} aplicado(s)</span>
          <span class="chip">Reversão com snapshot</span>
        </div>
      </div>
      <div class="hero-orb">
        <div class="orb"><div class="orb-core">${ring(cover, { size: 190, stroke: 12, color: 'url(#g)', label: cover + '%', sub: 'perfil Agressivo' }).replace('<svg ', '<svg ').replace('</svg>', '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6d47a"/><stop offset="1" stop-color="#e8b64c"/></linearGradient></defs></svg>')}</div></div>
        <div class="orb-cap">Cobertura do perfil Agressivo<br><span>${agg.filter(id => S.applied[id]).length} de ${agg.length} tweaks aplicados</span></div>
      </div>
    </section>

    <section class="grid4">
      <div class="panel stat"><div id="h-cpu" class="stat-ring"></div><div><div class="k">Processador</div><div class="v">${esc(sys?.cpu || '…')}</div><div class="s">${sys ? `${sys.cores} núcleos · ${sys.threads} threads` : ''}</div></div></div>
      <div class="panel stat"><div id="h-ram" class="stat-ring"></div><div><div class="k">Memória</div><div class="v" id="h-ram-t">…</div><div class="s">${sys?.ramSpeed ? sys.ramSpeed + ' MHz' : ''}</div></div></div>
      <div class="panel stat"><div class="stat-ico">${icon('apps')}</div><div><div class="k">Placa de vídeo</div><div class="v">${esc(sys?.gpu || '…')}</div><div class="s">${esc(sys?.gpuDriver ? 'Driver ' + sys.gpuDriver : '')}</div></div></div>
      <div class="panel stat"><div class="stat-ico">${icon('home')}</div><div style="flex:1"><div class="k">Disco ${esc(sys?.diskLetter || 'C:')}</div><div class="v">${sys ? `${fmtBytes(sys.diskFree)} livres` : '…'}</div>${sys ? bar(100 - sys.diskFree / sys.diskTotal * 100, 'var(--gold)') : ''}<div class="s">${sys ? `de ${fmtBytes(sys.diskTotal)} · ${esc(sys.diskType || '')}` : ''}</div></div></div>
    </section>

    <section class="panel">
      <div class="panel-h"><h3>Verificações rápidas</h3><span>${S.health ? `${S.health.filter(c => c.status === 'warn').length} alerta(s)` : 'lendo…'}</span></div>
      <div class="health">${(S.health || []).map(c => `<div class="hc ${c.status}"><i></i><div><b>${esc(c.title)}</b><span>${esc(c.text)}</span></div>${c.tweak ? `<button class="link" data-tw="${c.tweak}">ver tweak</button>` : ''}</div>`).join('') || '<div class="muted-note">Verificando o sistema…</div>'}</div>
    </section>

    <section class="grid2">
      <div class="panel">
        <div class="panel-h"><h3>Perfis rápidos</h3><span>aplicados / total</span></div>
        <div class="prof-list">${Object.entries(S.profiles).map(([n, ids]) => {
          const a = ids.filter(id => S.applied[id]).length;
          return `<button class="prof-row" data-p="${esc(n)}"><div><b>${esc(n)}</b><span>${ids.length} tweaks</span></div><div class="prof-bar">${bar(a / ids.length * 100)}<small>${a}/${ids.length}</small></div></button>`;
        }).join('')}</div>
      </div>
      <div class="panel">
        <div class="panel-h"><h3>Aplicados por categoria</h3><span>${applied.length} de ${S.tweaks.length}</span></div>
        <div class="cat-list">${Object.entries(byCat).map(([k, v]) => `<div class="cat-row"><span>${esc(CAT_LABEL[k] || k)}</span>${bar(v.a / v.n * 100, 'var(--violet)')}<small>${v.a}/${v.n}</small></div>`).join('')}</div>
        ${applied.length ? `<div class="risk-strip">${Object.keys(RISK_COLOR).filter(k => byRisk[k]).map(k => `<span style="--c:${RISK_COLOR[k]}"><i></i>${byRisk[k]} ${k.toLowerCase()}</span>`).join('')}</div>` : '<div class="muted-note">Nenhum tweak aplicado ainda.</div>'}
      </div>
    </section>

    <section class="grid2">
      <div class="panel">
        <div class="panel-h"><h3>Sistema</h3></div>
        <dl class="kv">${sys ? [['Windows', sys.os], ['Build', sys.build], ['Modelo', sys.model], ['Tempo ligado', sys.uptime]].map(([k, v]) => `<dt>${k}</dt><dd>${esc(v || '—')}</dd>`).join('') : '<dd>Carregando…</dd>'}</dl>
      </div>
      <div class="panel">
        <div class="panel-h"><h3>Atividade recente</h3><button class="link" id="h-logs">ver logs</button></div>
        <div class="act">${recent.length ? recent.map(l => { const m = l.match(/^\[(.*?)\] \[(\w+)\] (.*)$/); return `<div class="act-row l-${m?.[2]}"><i></i><span>${esc(m?.[3] || l)}</span><small>${esc((m?.[1] || '').slice(11))}</small></div>`; }).join('') : '<div class="muted-note">Sem atividade nesta sessão.</div>'}</div>
      </div>
    </section>
  </div>`;

  $('#h-opt', r).onclick = () => go('tweaks', { profile: 'Agressivo' });
  $('#h-diag', r).onclick = () => go('diag', { auto: true });
  $('#h-all', r).onclick = () => go('tweaks');
  r.querySelectorAll('[data-tw]').forEach(b => (b.onclick = () => go('tweaks', { focus: b.dataset.tw })));
  $('#h-logs', r).onclick = () => ($('#logPanel').hidden = false);
  r.querySelectorAll('.prof-row').forEach(b => (b.onclick = () => go('tweaks', { profile: b.dataset.p })));
  live();
}

Pages.home = {
  title: 'Início', icon: 'home', render,
  onLive: live,
  destroy() { root = null; },
};
})();
