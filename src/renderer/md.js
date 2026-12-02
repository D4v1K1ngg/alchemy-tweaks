// Formata a resposta da IA: o texto é escapado primeiro e só depois ganha listas, negrito e as etiquetas clicáveis.
function mdLite(text, tags = new Set()) {
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const inline = s => esc(s)
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/(^|[\s(;])\*(?!\s)([^*\n]+?)\*(?![\w*])/g, '$1<i>$2</i>')
    .replace(/\[((?:[PBCTJAHRGKNS]\d+)(?:\s*[,;]\s*[PBCTJAHRGKNS]\d+)*)\]/g, (all, list) => {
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
  return html;
}
if (typeof module !== 'undefined') module.exports = { mdLite };
