(() => {
// Espaço em disco: o que ocupa cada unidade e o que dá para liberar. Nada é apagado sem marcar e confirmar.
const P = { drives: [], letter: null, scanning: false, progress: null, res: null, busy: false, pick: new Set(), safe: new Set(), error: '', ai: {}, writing: null, open: new Set(), dupes: null, finding: null, dpick: new Set() };
let root;
const ZONE = { sistema: ['r-mod', 'do Windows ou de programas instalados'], programa: ['applied', 'de programa ou jogo'], seu: ['r-baixo', 'outras pastas'] };
const OFF_BY_DEFAULT = new Set(['errors', 'recycle']);   // pistas de travamento e a Lixeira: o dono marca se quiser
const day = t => new Date(t).toLocaleDateString('pt-BR');
const name = rel => rel.split('\\').pop();
const folderOf = rel => rel.split('\\').slice(0, -1).join('\\') || '(raiz)';

function drivesBar() {
  return `<div class="sp-drives">${P.drives.map(d => { const pct = d.total ? (1 - d.free / d.total) * 100 : 0;
    return `<button class="sp-drive${d.letter === P.letter ? ' on' : ''}" data-drive="${d.letter}" ${P.scanning || P.busy ? 'disabled' : ''}><b>${d.letter}:</b><span>${fmtBytes(d.free)} livres de ${fmtBytes(d.total)}</span><i><em style="width:${pct.toFixed(0)}%" class="${pct > 95 ? 'crit' : pct > 88 ? 'warn' : ''}"></em></i></button>`; }).join('')}</div>`;
}

// o que a IA escreveu (relatório da unidade ou explicação de uma pasta)
const aiText = id => { const a = P.ai[id]; if (!a) return ''; return `<div class="sp-ai" id="sp-ai-${esc(id)}">${a.error ? `<div class="notice err">${esc(a.error)}</div>` : aiBody(a)}</div>`; };
const aiBody = a => `${a.text ? mdLite(a.text, new Set()) : '<span class="cs-dots" aria-label="Escrevendo"><i></i><i></i><i></i></span>'}${a.risky ? '<div class="cs-risk">Atenção: este texto fala em mexer em proteção ou registro. Não siga sem confirmar.</div>' : ''}`;
function aiPanel() {
  return `<div class="panel sp-block"><div class="panel-h"><h3>Explicação da IA</h3><span>ela recebe nomes, tamanhos e datas, aqui no seu PC; não apaga nem marca nada</span></div>
    ${aiText('report')}<div class="btnrow">${P.writing === 'report' ? '<button class="btn small" data-a="ai-stop">Parar</button>' : `<button class="btn small${P.ai.report ? ' ghost' : ' primary'}" data-a="ai">${P.ai.report ? 'Explicar de novo' : 'Explicar com a IA'}</button>`}${P.ai.report?.text && !P.writing ? '<span class="s">Conteúdo gerado por IA: pode ter erros.</span>' : ''}</div></div>`;
}
async function explain(what, rel) {
  const id = what === 'folder' ? `folder:${rel}` : 'report';
  if (P.writing) return toast('A IA está escrevendo. Aguarde ou clique em Parar.');
  P.writing = id; P.ai[id] = { text: '' }; if (rel) P.open.add(rel.split('\\')[0]); keep(paint);
  const r = await window.api.space.ai({ what, rel });
  P.writing = null;
  if (P.ai[id]) P.ai[id] = r.error ? { error: r.error } : { text: r.text || P.ai[id].text, risky: r.risky };
  keep(paint);
}
// redesenha sem perder a posição da rolagem
const keep = draw => { const y = $('#page .page-in')?.scrollTop; draw(); const page = $('#page .page-in'); if (page && y != null) page.scrollTop = y; };
const askButton = rel => `<button class="btn small ghost" data-what="${esc(rel)}">O que é isto?</button>`;

function safePanel(r) {
  if (!r.safe.length) return '<div class="panel sp-block"><div class="panel-h"><h3>Seguro limpar</h3></div><p class="muted-note">Nenhum temporário ou cache relevante nesta unidade.</p></div>';
  const total = r.safe.filter(s => P.safe.has(s.id)).reduce((a, s) => a + s.bytes, 0);
  return `<div class="panel sp-block"><div class="panel-h"><h3>Seguro limpar</h3><span>apagado de vez; só o que está parado há mais de um dia</span></div>
    ${r.safe.map(s => `<label class="sp-row"><input type="checkbox" data-safe="${s.id}" ${P.safe.has(s.id) ? 'checked' : ''}><div><b>${esc(s.title)}</b><small>${esc(s.why)}</small></div><strong>${s.partial ? '+ de ' : ''}${fmtBytes(s.bytes)}</strong></label>`).join('')}
    <div class="btnrow"><button class="btn primary small" data-a="clean" ${total && !P.busy ? '' : 'disabled'}>Limpar o marcado (${fmtBytes(total)})</button></div></div>`;
}

const fileRow = (f, pickable) => `<div class="sp-row">${pickable ? `<input type="checkbox" data-file="${f.id}" aria-label="Marcar ${esc(name(f.rel))}" ${P.pick.has(f.id) ? 'checked' : ''}>` : ''}
  <div><b title="${esc(f.rel)}">${esc(name(f.rel))}</b><small>${esc(folderOf(f.rel))} · ${esc(f.kind === 'outro' ? ZONE[f.zone][1] : f.kind)} · alterado em ${day(f.mtime)}</small></div><strong>${fmtBytes(f.size)}</strong><button class="btn small ghost" data-open="${f.id}">Abrir pasta</button></div>`;

function yoursPanel(r) {
  const list = r.big.filter(f => f.trash), total = list.filter(f => P.pick.has(f.id)).reduce((a, f) => a + f.size, 0);
  return `<div class="panel sp-block"><div class="panel-h"><h3>Você decide</h3><span>${list.length} arquivo(s) grande(s) seu(s); nada vem marcado</span></div>
    ${list.length ? `${list.slice(0, 100).map(f => fileRow(f, true)).join('')}<p class="s">Vão para a Lixeira: o espaço só é liberado quando você esvaziar a Lixeira.</p>
    <div class="btnrow"><button class="btn primary small" data-a="trash" ${total && !P.busy ? '' : 'disabled'}>Enviar para a Lixeira (${fmtBytes(total)})</button></div>` : '<p class="muted-note">Nenhum vídeo, compactado, instalador ou download grande seu nesta unidade.</p>'}</div>`;
}

function foldersPanel(r) {
  const max = r.folders[0]?.bytes || 1;
  return `<div class="panel sp-block"><div class="panel-h"><h3>Maiores pastas</h3><span>${fmtBytes(r.bytes)} em ${r.files.toLocaleString('pt-BR')} arquivos lidos</span></div>
    ${r.folders.map(f => `<details class="sp-folder" data-top="${esc(f.rel)}" ${P.open.has(f.rel) ? 'open' : ''}><summary><div><b>${esc(f.rel)}</b><span class="badge ${ZONE[f.zone][0]}">${ZONE[f.zone][1]}</span><i><em style="width:${(f.bytes / max * 100).toFixed(1)}%"></em></i></div><strong>${fmtBytes(f.bytes)}</strong>${askButton(f.rel)}<button class="btn small ghost" data-folder="${esc(f.rel)}">Abrir</button></summary>${aiText(`folder:${f.rel}`)}
      ${f.children.map(c => `<div class="sp-row sp-child"><div><b>${esc(name(c.rel))}</b></div><strong>${fmtBytes(c.bytes)}</strong>${askButton(c.rel)}<button class="btn small ghost" data-folder="${esc(c.rel)}">Abrir</button></div>${aiText(`folder:${c.rel}`)}`).join('') || '<p class="s">Os arquivos estão direto nesta pasta.</p>'}</details>`).join('')}
    ${r.denied ? `<p class="s">${r.denied} item(ns) não puderam ser lidos (sem permissão ou em uso).</p>` : ''}</div>`;
}

// duplicados: busca à parte (mais demorada, porque lê o conteúdo para comparar)
function dupesPanel() {
  const d = P.dupes, head = '<div class="panel-h"><h3>Arquivos duplicados</h3><span>fotos, vídeos, músicas, documentos e compactados seus, a partir de 1 MB</span></div>';
  if (P.finding) return `<div class="panel sp-block">${head}<p id="sp-dup-now">${dupNow(P.finding)}</p><div class="btnrow"><button class="btn small" data-a="cancel">Cancelar</button></div></div>`;
  if (!d) return `<div class="panel sp-block">${head}<p class="s">Para comparar, o app lê o conteúdo dos arquivos aqui no seu PC; nada é enviado. Pode levar vários minutos. Windows, programas, jogos, projetos e OneDrive ficam de fora.</p><div class="btnrow"><button class="btn small" data-a="dupes">Procurar duplicados</button></div></div>`;
  const files = d.groups.flatMap(g => g.files), total = files.filter(x => P.dpick.has(x.id)).reduce((a, x) => a + x.size, 0);
  if (!d.groups.length) return `<div class="panel sp-block">${head}<p class="muted-note">Nenhum arquivo repetido nesta unidade.</p></div>`;
  return `<div class="panel sp-block">${head}<p class="s"><b>${d.groups.length}</b> grupo(s) de arquivos idênticos; as cópias a mais ocupam <b>${fmtBytes(d.groups.reduce((a, g) => a + g.wasted, 0))}</b>. Nada vem marcado, e o app nunca deixa apagar todas as cópias de um grupo.</p>
    <div class="btnrow"><button class="btn small" data-a="dup-auto">Marcar as cópias (fica a mais antiga)</button>${P.dpick.size ? '<button class="link" data-a="dup-none">Desmarcar</button>' : ''}</div>
    ${d.groups.slice(0, 80).map(g => { const all = g.files.every(x => P.dpick.has(x.id)); return `<div class="sp-group"><div class="sp-group-h"><b>${g.files.length} cópias de ${fmtBytes(g.size)}</b>${all ? '<span class="badge r-alto">deixe pelo menos uma</span>' : ''}</div>
      ${g.files.map(x => `<div class="sp-row"><input type="checkbox" data-dup="${x.id}" aria-label="Marcar ${esc(name(x.rel))}" ${P.dpick.has(x.id) ? 'checked' : ''}><div><b title="${esc(x.rel)}">${esc(name(x.rel))}</b><small>${esc(folderOf(x.rel))} · alterado em ${day(x.mtime)}</small></div><button class="btn small ghost" data-dopen="${x.id}">Abrir pasta</button></div>`).join('')}</div>`; }).join('')}
    ${d.groups.length > 80 ? `<p class="s">Mostrando os 80 grupos que mais ocupam, de ${d.groups.length}.</p>` : ''}
    <div class="btnrow"><button class="btn primary small" data-a="dup-trash" ${total && !P.busy ? '' : 'disabled'}>Enviar para a Lixeira (${fmtBytes(total)})</button></div></div>`;
}
const dupNow = p => (p.stage === 'comparar' ? `Comparando o conteúdo: ${fmtBytes(p.done)} de ${fmtBytes(p.total)}` : p.stage === 'listar' ? `Procurando arquivos: ${p.files.toLocaleString('pt-BR')} vistos` : 'Começando…');
async function findDupes() {
  if (P.finding || P.scanning) return;
  P.finding = {}; P.dpick.clear(); P.error = ''; keep(paint);
  const r = await window.api.space.dupes(); P.finding = null;
  if (r.error) P.error = r.error; else P.dupes = r;
  keep(paint);
}
async function trashDupes() {
  const files = P.dupes.groups.flatMap(g => g.files).filter(x => P.dpick.has(x.id));
  const full = P.dupes.groups.filter(g => g.files.every(x => P.dpick.has(x.id))).length;
  if (full) return toast(`Em ${full} grupo(s) todas as cópias estão marcadas. Deixe pelo menos uma.`);
  if (!(await confirmModal('Enviar cópias para a Lixeira?', `<p><b>${files.length}</b> cópia(s); de cada grupo fica pelo menos uma:</p><ul>${files.slice(0, 8).map(x => `<li>${esc(x.rel)} — ${fmtBytes(x.size)}</li>`).join('')}${files.length > 8 ? `<li>e mais ${files.length - 8}</li>` : ''}</ul><p class="s">Dá para recuperar pela Lixeira. O espaço só é liberado quando ela for esvaziada.</p>`, 'Enviar para a Lixeira'))) return;
  P.busy = true; keep(paint);
  const r = await window.api.space.trashDupes(files.map(x => x.id)); P.busy = false;
  if (r.error) P.error = r.error;
  else {
    P.dupes.groups = r.groups; P.dpick.clear();
    const gone = new Set(files.filter(x => r.done.includes(x.id)).map(x => x.rel));
    P.res.big = P.res.big.filter(x => !gone.has(x.rel));
    toast(`${r.done.length} cópia(s) na Lixeira${r.failed.length ? `; ${r.failed.length} ficaram` : ''}.`);
    if (r.failed.length) P.error = `Continuam no lugar: ${r.failed.slice(0, 4).join('; ')}`;
  }
  await refreshDrives(); keep(paint);
}

function results() {
  const r = P.res; if (!r) return '<p class="muted-note">Escolha uma unidade e clique em Analisar. A análise só lê nomes, tamanhos e datas; não abre o conteúdo dos arquivos e não altera nada.</p>';
  const others = r.big.filter(f => !f.trash);
  return `${r.advice.length ? `<div class="panel sp-block"><div class="panel-h"><h3>Vale saber</h3></div>${r.advice.map(a => `<div class="sp-row"><div><b>${esc(a.title)}</b><small>${esc(a.text)}</small></div>${a.bytes ? `<strong>${fmtBytes(a.bytes)}</strong>` : ''}${a.settings ? `<button class="btn small" data-settings="${esc(a.settings)}">Abrir configurações</button>` : ''}</div>`).join('')}</div>` : ''}
    ${aiPanel()}${safePanel(r)}${yoursPanel(r)}${dupesPanel()}${foldersPanel(r)}
    ${others.length ? `<details class="panel sp-block sp-others"><summary><b>Outros arquivos grandes</b> <span class="s">${others.length}, só para você saber: o app não apaga estes</span></summary><p class="s">São do Windows, de programas, jogos ou de um tipo que não dá para apagar com segurança. Programa e jogo se removem pelo desinstalador ou pela loja.</p>${others.slice(0, 60).map(f => fileRow(f, false)).join('')}</details>` : ''}`;
}

function paint() {
  if (!root?.isConnected) return;
  const g = P.progress;
  $('#sp-body', root).innerHTML = `${drivesBar()}
    ${P.error ? `<div class="notice err">${esc(P.error)}</div>` : ''}
    ${P.scanning ? `<div class="panel sp-block"><div class="panel-h"><h3>Analisando ${P.letter}:</h3><button class="btn small" data-a="cancel">Cancelar</button></div><p id="sp-count">${g ? `${g.files.toLocaleString('pt-BR')} arquivos · ${fmtBytes(g.bytes)}` : 'Começando…'}</p><p class="s" id="sp-dir">${esc(g?.dir || '')}</p></div>`
    : `<div class="btnrow"><button class="btn primary" data-a="scan" ${P.letter && !P.busy ? '' : 'disabled'}>${P.res?.letter === P.letter ? 'Analisar de novo' : `Analisar ${P.letter || ''}:`}</button></div>${results()}`}`;
}

async function scan() {
  if (P.scanning) return;
  if (P.writing) window.api.space.aiStop();
  Object.assign(P, { scanning: true, progress: null, res: null, error: '', ai: {}, writing: null, dupes: null, finding: null }); P.pick.clear(); P.dpick.clear(); P.open.clear(); paint();
  const r = await window.api.space.scan(P.letter); P.scanning = false;
  if (r.error) P.error = r.error;
  else { P.res = r; P.safe = new Set(r.safe.filter(s => !OFF_BY_DEFAULT.has(s.id)).map(s => s.id)); }
  paint();
}
async function refreshDrives() { P.drives = await window.api.space.drives(); if (!P.drives.some(d => d.letter === P.letter)) P.letter = P.drives[0]?.letter || null; paint(); }

async function clean() {
  const list = P.res.safe.filter(s => P.safe.has(s.id));
  if (!(await confirmModal('Apagar de vez?', `<p>Isto não vai para a Lixeira:</p><ul>${list.map(s => `<li><b>${esc(s.title)}</b> — ${fmtBytes(s.bytes)}</li>`).join('')}</ul><p class="s">Arquivos em uso ficam onde estão.</p>`, 'Apagar'))) return;
  P.busy = true; paint();
  const r = await window.api.space.clean({ letter: P.res.letter, ids: list.map(s => s.id) }); P.busy = false;
  if (r.error) P.error = r.error;
  else { toast(`${fmtBytes(Math.max(0, r.freed))} liberados${r.failed ? `; ${r.failed} arquivo(s) em uso ficaram` : ''}.`); P.res.safe = r.safe; P.safe.clear(); }
  await refreshDrives();
}
async function trash() {
  const list = P.res.big.filter(f => P.pick.has(f.id));
  if (!(await confirmModal('Enviar para a Lixeira?', `<p><b>${list.length}</b> arquivo(s):</p><ul>${list.slice(0, 8).map(f => `<li>${esc(f.rel)} — ${fmtBytes(f.size)}</li>`).join('')}${list.length > 8 ? `<li>e mais ${list.length - 8}</li>` : ''}</ul><p class="s">Dá para recuperar pela Lixeira. O espaço só é liberado quando ela for esvaziada.</p>`, 'Enviar para a Lixeira'))) return;
  P.busy = true; paint();
  const r = await window.api.space.trash(list.map(f => f.id)); P.busy = false;
  if (r.error) P.error = r.error;
  else {
    const gone = new Set(r.done); P.res.big = P.res.big.filter(f => !gone.has(f.id)); P.pick.clear();
    toast(`${gone.size} arquivo(s) na Lixeira${r.failed.length ? `; ${r.failed.length} não puderam ir` : ''}.`);
    if (r.failed.length) P.error = `Não foram para a Lixeira (continuam no lugar): ${r.failed.slice(0, 5).join('; ')}`;
    if (r.safe) P.res.safe = r.safe;
  }
  await refreshDrives();
}

function click(e) {
  const b = e.target.closest('button'); if (!b || !root.contains(b)) return;
  const { a, drive, open, folder, settings, what, dopen } = b.dataset;
  if (dopen !== undefined) return window.api.space.reveal({ dupe: Number(dopen) });
  if (a === 'dupes') return findDupes(); if (a === 'dup-trash') return trashDupes();
  if (a === 'dup-auto') { P.dpick = new Set(P.dupes.groups.slice(0, 80).flatMap(g => g.files.slice(1).map(x => x.id))); return keep(paint); }
  if (a === 'dup-none') { P.dpick.clear(); return keep(paint); }
  if (what !== undefined) { e.preventDefault(); return explain('folder', what); }
  if (a === 'ai') return explain('report'); if (a === 'ai-stop') return window.api.space.aiStop();
  if (drive) { P.letter = drive; if (P.finding) return; if (P.res?.letter !== drive) { P.res = null; P.pick.clear(); P.ai = {}; P.open.clear(); P.dupes = null; P.dpick.clear(); } P.error = ''; return paint(); }
  if (open !== undefined) return window.api.space.reveal({ file: Number(open) });
  if (folder !== undefined) { e.preventDefault(); return window.api.space.reveal({ folder }); }
  if (settings) return window.api.openSettings(settings);
  if (a === 'scan') scan(); else if (a === 'cancel') window.api.space.cancel(); else if (a === 'clean') clean(); else if (a === 'trash') trash();
}
function change(e) {
  const { safe, file, dup } = e.target.dataset;
  if (dup !== undefined) { e.target.checked ? P.dpick.add(Number(dup)) : P.dpick.delete(Number(dup)); return keep(paint); }
  if (safe) { e.target.checked ? P.safe.add(safe) : P.safe.delete(safe); } else if (file !== undefined) { e.target.checked ? P.pick.add(Number(file)) : P.pick.delete(Number(file)); } else return;
  keep(paint);
}

window.api.space.onToken(({ id, t }) => {
  const a = P.ai[id]; if (!a || P.writing !== id) return;
  a.text += t; const box = root?.isConnected && document.getElementById(`sp-ai-${id}`); if (box) box.innerHTML = aiBody(a);
});
window.api.space.onProgress(p => {
  if (p.stage) { if (P.finding) { P.finding = p; const n = root && $('#sp-dup-now', root); if (n) n.textContent = dupNow(p); } return; }
  P.progress = p; if (!root?.isConnected || !P.scanning) return;
  const c = $('#sp-count', root), d = $('#sp-dir', root); if (c) c.textContent = `${p.files.toLocaleString('pt-BR')} arquivos · ${fmtBytes(p.bytes)}`; if (d) d.textContent = p.dir;
});

Pages.space = {
  state: P,
  title: 'Espaço em disco', icon: 'clean',
  render(r, params = {}) {
    const first = root !== r; root = r;
    if (params.letter && !P.scanning) { if (P.letter !== params.letter) P.res = null; P.letter = params.letter; }
    r.innerHTML = '<div class="nw"><div class="page-head"><h1>Espaço em disco</h1><span class="sub-note">Veja o que ocupa cada unidade e o que dá para liberar</span></div><div id="sp-body"></div></div>';
    if (first) { r.addEventListener('click', click); r.addEventListener('change', change); r.addEventListener('toggle', e => { const k = e.target.dataset?.top; if (k) e.target.open ? P.open.add(k) : P.open.delete(k); }, true); }
    paint(); refreshDrives();
  },
  destroy() { root = null; },
};
})();
