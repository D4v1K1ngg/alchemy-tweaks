(() => {
// Atualizações: versão instalada, a publicada, instalar no clique e as novidades de cada versão.
const U = { st: null, info: null, notes: null, busy: false, text: '', error: '' };
let root;
const day = d => String(d || '').split('-').reverse().join('/');

const notesHtml = list => (list?.length ? list.map(n => `<div class="panel up-note"><div class="panel-h"><h3>${esc(n.versao)} · ${esc(n.titulo || '')}</h3><span>${esc(day(n.data))}</span></div><ul>${(n.itens || []).map(i => `<li>${mdLite(String(i), new Set(), false).replace(/^<p>|<\/p>$/g, '')}</li>`).join('')}</ul></div>`).join('') : '<div class="muted-note">Sem novidades registradas.</div>');

function status() {
  const i = U.info;
  if (!i) return U.busy ? 'Consultando o GitHub…' : '—';
  if (i.error) return `Não consegui consultar (${i.error})`;
  if (!i.version) return i.reason || '—';
  return i.available ? `${i.version} — atualização disponível` : `${i.version} · em dia ✓`;
}
function action() {
  const i = U.info, s = U.st;
  if (!i?.available || !s) return '';
  if (s.source) return '<p class="s">Rodando do código-fonte: atualize com <code>git pull</code> na pasta do projeto.</p>';
  if (s.portable) return '<p class="s">A versão portátil não se atualiza sozinha: baixe o novo arquivo na página da versão.</p><div class="btnrow"><button class="btn primary" data-a="page">Abrir a página da versão</button></div>';
  return `<div class="btnrow"><button class="btn primary" data-a="install" ${U.busy ? 'disabled' : ''}>Atualizar agora</button><button class="btn" data-a="page">Ver no GitHub</button></div><p class="s">O app baixa o instalador, confere o arquivo, abre a instalação e fecha. Seus dados e modelos continuam onde estão.</p>`;
}
function paint() {
  if (!root?.isConnected || !U.st) return;
  $('#up-body', root).innerHTML = `<div class="panel"><div class="panel-h"><h3>Alchemy Tweaks</h3><button class="btn small" data-a="check" ${U.busy ? 'disabled' : ''}>Procurar atualização</button></div>
      <dl class="kv"><dt>Instalada</dt><dd>${esc(U.st.version)}</dd><dt>Publicada</dt><dd>${esc(status())}</dd></dl>
      ${U.text ? `<p class="s">${esc(U.text)}</p>` : ''}${U.error ? `<div class="notice err">${esc(U.error)}</div>` : ''}${action()}
      <div class="st-row" data-a="auto"><span class="switch${U.st.auto ? ' on' : ''}" role="switch" aria-checked="${U.st.auto}"></span><span><b>Procurar ao abrir</b><em> — só avisa; nada é baixado sem o seu clique</em></span></div></div>
    <h3 class="up-title">Novidades</h3>${notesHtml(U.notes)}`;
}
async function check() { U.busy = true; U.error = ''; paint(); U.info = await window.api.up.check(); U.busy = false; paint(); }
async function install() {
  U.busy = true; U.error = ''; paint();
  const r = await window.api.up.install();
  if (r.error) { U.busy = false; U.text = ''; U.error = r.error; paint(); }
}

window.api.up.onProgress(p => { U.text = p.text; const t = $('#bannerUpdateText'); if (t && !$('#updateBanner').hidden) t.textContent = p.text; paint(); });
// faixa no topo quando há versão nova
window.api.up.onAvailable(info => {
  U.info = info; $('#updateBanner').hidden = false; $('#bannerUpdateText').textContent = `A versão ${info.version} está disponível.`;
  paint();
});
addEventListener('DOMContentLoaded', async () => {
  $('#btnUpdateSee').onclick = () => { $('#updateBanner').hidden = true; go('update'); };
  $('#btnUpdateSkip').onclick = async () => { $('#updateBanner').hidden = true; await window.api.up.ignore(U.info?.version); toast('Não aviso mais desta versão.'); };
  // primeira abertura de uma versão nova: mostra o que mudou
  const p = await window.api.up.pending();
  if (p?.notes?.length) {   // só informa: um botão basta
    const closed = confirmModal(`Novidades da versão ${p.version}`, notesHtml(p.notes), 'Entendi');
    $('#mCancel').hidden = true; closed.then(() => ($('#mCancel').hidden = false));
  }
});

Pages.update = {
  title: 'Atualizações', icon: 'apps',
  async render(r) {
    root = r;
    r.innerHTML = '<div class="nw"><div class="page-head"><h1>Atualizações</h1><span class="sub-note">Versões publicadas no GitHub; baixar e instalar só no seu clique</span></div><div id="up-body"></div></div>';
    r.addEventListener('click', async e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      if (a === 'check') check(); else if (a === 'install') install(); else if (a === 'page') window.api.up.page();
      else if (a === 'auto') { U.st.auto = await window.api.up.auto(!U.st.auto); paint(); }
    });
    U.st = await window.api.up.state(); U.notes = U.st.notes; paint();
    if (!U.info) await check();
    if (U.info?.available) { const n = await window.api.up.notes(U.info.version); if (n.notes) { U.notes = [...n.notes, ...U.st.notes]; paint(); } }
  },
  destroy() { root = null; },
};
})();
