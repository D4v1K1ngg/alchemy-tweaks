// Formata a resposta da IA: o texto é escapado primeiro e só depois ganha listas, negrito e as etiquetas clicáveis.
// mark: cada frase sem etiqueta do PC é sublinhada como opinião ou conhecimento geral (perguntas e chamadas de lista não);
// numbers: os números que existem nos dados. Frase com um número medido que não está lá ganha o aviso vermelho.
const MEASURE = /(\d+(?:[.,]\d+)?)\s*(%|°C|º C|GB|MB|TB|GHz|MHz|Hz|ms|FPS|W|Mbps)(?![A-Za-z])/gi;
function numbersIn(text) {
  const out = new Set();
  for (const raw of String(text).match(/\d+(?:[.,]\d+)*/g) || []) {
    for (const n of [Number(raw.replace(',', '.')), Number(raw.replace(/\./g, '').replace(',', '.'))]) if (Number.isFinite(n)) { out.add(n); out.add(Math.round(n)); }
  }
  return [...out];
}
const unknownNumber = (plain, known) => [...plain.matchAll(MEASURE)].some(m => !known.has(Number(m[1].replace(',', '.'))));
const balanced = s => ['b', 'span', 'button'].every(t => (s.match(new RegExp(`<${t}[\\s>]`, 'g')) || []).length === (s.match(new RegExp(`</${t}>`, 'g')) || []).length);

function mdLite(text, tags = new Set(), mark = false, numbers = null) {
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inline = s => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(;])\*(?!\s)([^*\n]+?)\*(?![\w*])/g, '$1<i>$2</i>')
    .replace(/\[((?:[PBCTJAHRGK]\d+)(?:\s*[,;]\s*[PBCTJAHRGK]\d+)*)\]/g, (all, list) => {
      const ids = list.split(/\s*[,;]\s*/);
      return ids.every(i => tags.has(i)) ? ids.map(i => `<button class="cs-cite" data-cite="${i}" title="Ver esta medição">${i}</button>`).join('') : all;
    });
  let html = '', list = null;
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  for (const raw of String(text).split('\n')) {
    const line = raw.trim().replace(/:?\*\*\s*:?\s*\./, '**.'); if (!line) continue;
    const num = line.match(/^(\d{1,2})[.)]\s+(.*)$/), dot = line.match(/^(?:[*•-])\s+(.*)$/);
    if (num) { if (list !== 'ol') { close(); html += `<ol>`; list = 'ol'; } html += `<li value="${num[1]}">${inline(num[2])}</li>`; }
    else if (dot) {
      // marcador recuado logo abaixo de um item numerado continua dentro dele
      if (list === 'ol' && /^\s/.test(raw)) html = html.replace(/<\/li>$/, `<span class="cs-sub">${inline(dot[1])}</span></li>`);
      else { if (list !== 'ul') { close(); html += '<ul>'; list = 'ul'; } html += `<li>${inline(dot[1])}</li>`; }
    } else if (list && /^\s/.test(raw)) html = html.replace(/<\/li>$/, `<span class="cs-sub">${inline(line)}</span></li>`);
    else { close(); const head = line.match(/^#{1,4}\s+(.*)$/); html += head ? `<h4>${inline(head[1])}</h4>` : `<p>${inline(line)}</p>`; }
  }
  close();
  if (!mark) return html;
  const known = numbers && new Set(numbers);
  const sentence = s => {
    const plain = s.replace(/<button[\s\S]*?<\/button>/g, '').replace(/<[^>]+>/g, '').trim();
    if (!plain) return s;
    if (known && unknownNumber(plain, known)) return `<span class="cs-bad" title="Este número não está nos dados do app: não confie sem conferir">${s}</span>`;
    return s.includes('data-cite') || /[?:]$/.test(plain) ? s : `<span class="cs-gen" title="Opinião ou conhecimento geral da IA, não conferido">${s}</span>`;
  };
  return html.replace(/<(p|li)((?: value="\d+")?)>([\s\S]*?)<\/\1>/g, (all, tag, attr, inner) => {
    // a etiqueta que vem depois do ponto pertence à frase anterior
    const parts = inner.split(/(?:(?<=[.!?])|(?<=[.!?](?:\s*<button[^>]*>[^<]*<\/button>)+))\s+(?!<button)/);
    return `<${tag}${attr}>${(parts.every(balanced) ? parts : [inner]).map(sentence).join(' ')}</${tag}>`;
  });
}
if (typeof module !== 'undefined') module.exports = { mdLite, numbersIn };
