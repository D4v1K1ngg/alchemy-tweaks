// Histórico das conversas com a IA, guardado só neste PC (um JSON). A conversa volta para leitura e para continuar;
// cartões de Sim/Não que ficaram sem resposta não voltam (o PC pode ter mudado desde então).
const fs = require('fs');
const MAX_CHATS = 60, MAX_MSGS = 80, MAX_TEXT = 20000;

const read = file => { try { const l = JSON.parse(fs.readFileSync(file, 'utf8')); return Array.isArray(l) ? l : []; } catch { return []; } };
function write(file, list) { const tmp = `${file}.tmp`; fs.writeFileSync(tmp, JSON.stringify(list)); fs.renameSync(tmp, file); }

const str = (v, n) => String(v ?? '').slice(0, n);
function message(m) {
  const out = { role: m.role, content: str(m.content, MAX_TEXT) };
  if (m.role === 'user') return out;
  if (Array.isArray(m.facts)) out.facts = m.facts.slice(0, 12).map(f => ({ tag: str(f.tag, 8), title: str(f.title, 200), text: str(f.text, 600) }));
  if (Array.isArray(m.sources)) out.sources = m.sources.slice(0, 30).map(s => ({ tag: str(s.tag, 8), title: str(s.title, 200), go: s.go, kb: !!s.kb || undefined, source: s.source ? str(s.source, 400) : undefined }));
  const asked = (m.proposals || []).filter(p => (p.state === 'done' || p.state === 'no') && p.kind !== 'community');   // comunidade: oferecida de novo, com a lista atual
  if (asked.length) out.proposals = asked.map(p => ({ kind: p.kind, id: p.id, test: p.test, label: p.label, info: p.info, state: p.state }));
  if (m.risky) out.risky = true;
  if (m.direct) out.direct = true;
  out.done = true;
  return out;
}

const title = msgs => str(msgs.find(m => m.role === 'user')?.content || 'Conversa', 80).replace(/\s+/g, ' ').trim();
const summary = c => ({ id: c.id, title: c.title, at: c.at, updated: c.updated, count: c.messages.filter(m => m.role === 'user').length });

const list = file => read(file).sort((a, b) => b.updated - a.updated).map(summary);
const get = (file, id) => read(file).find(c => c.id === id) || null;

// guarda (ou atualiza) uma conversa; só entram perguntas e respostas completas
function save(file, { id, messages } = {}, now = Date.now()) {
  const clean = (Array.isArray(messages) ? messages : []).filter(m => (m?.role === 'user' || m?.role === 'assistant') && String(m.content || '').trim()).map(message).slice(-MAX_MSGS);
  if (!clean.some(m => m.role === 'assistant')) return null;
  const all = read(file), old = all.find(c => c.id === id);
  const chat = { id: old?.id || `c${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`, title: old?.title || title(clean), at: old?.at || now, updated: now, messages: clean };
  write(file, [chat, ...all.filter(c => c.id !== chat.id)].sort((a, b) => b.updated - a.updated).slice(0, MAX_CHATS));
  return chat.id;
}
const remove = (file, id) => { write(file, read(file).filter(c => c.id !== id)); return list(file); };
const clear = file => { write(file, []); return []; };

module.exports = { list, get, save, remove, clear, MAX_CHATS };
