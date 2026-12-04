// Roda no GitHub (.github/workflows/comunidade.yml): lê o fórum "suporte" com a chave do bot (só leitura), aplica as
// travas de src/community.js e escreve comunidade.json. O log do GitHub é público: nunca escrever texto dos tópicos nele.
//   DISCORD_BOT_TOKEN=... node tools/community-export.js saida.json
const fs = require('fs');
const community = require('../src/community');

const GUILD = '1578447864038695075', FORUM = '1578447998541631529';
const API = 'https://discord.com/api/v10';
const sleep = ms => new Promise(r => setTimeout(r, ms));

function client(token, fetcher) {
  return async function get(path) {
    for (let tries = 0; ; tries++) {
      const r = await fetcher(API + path, { headers: { Authorization: `Bot ${token}`, 'User-Agent': 'DiscordBot (alchemy-comunidade, 1.0)' }, signal: AbortSignal.timeout(30000) });
      if (r.status === 429 && tries < 5) { await sleep(((await r.json()).retry_after || 1) * 1000 + 200); continue; }
      if (!r.ok) throw new Error(`o Discord respondeu HTTP ${r.status} em ${path.replace(/\d{5,}/g, '…')}`);
      return r.json();
    }
  };
}

// qualquer falha derruba tudo: melhor manter o arquivo anterior do que publicar uma lista pela metade
async function collect(get) {
  const tagName = new Map(((await get(`/channels/${FORUM}`)).available_tags || []).map(t => [t.id, t.name]));
  const list = (await get(`/guilds/${GUILD}/threads/active`)).threads.filter(t => t.parent_id === FORUM);
  for (let before = ''; ;) {
    const page = await get(`/channels/${FORUM}/threads/archived/public?limit=100${before}`);
    list.push(...page.threads);
    if (!page.has_more || !page.threads.length) break;
    before = `&before=${encodeURIComponent(page.threads.at(-1).thread_metadata.archive_timestamp)}`;
  }
  const threads = [];
  for (const t of list) {
    const tags = (t.applied_tags || []).map(id => tagName.get(id)).filter(Boolean);
    if (!tags.some(n => n.toLowerCase() === 'resolvido')) continue;
    const messages = await get(`/channels/${t.id}/messages?limit=100`);   // da mais nova para a mais antiga
    const starter = messages.find(m => m.id === t.id) || await get(`/channels/${t.id}/messages/${t.id}`).catch(() => null);
    // vale só o ✅ de quem abriu o tópico
    let solution = null;
    for (const m of messages) {
      if (!(m.reactions || []).some(r => r.emoji?.name === '✅')) continue;
      const who = await get(`/channels/${t.id}/messages/${m.id}/reactions/${encodeURIComponent('✅')}?limit=100`);
      if (!who.some(u => u.id === t.owner_id)) continue;
      // quem abriu às vezes marca também o próprio "resolveu, obrigado": a resposta de outra pessoa tem preferência
      solution = m;
      if (m.author?.id !== t.owner_id) break;
    }
    threads.push({ id: t.id, name: t.name, tags, starter, messages, solution });
  }
  return threads;
}

async function run({ token, out, fetcher = (...a) => fetch(...a), now = Date.now() }) {
  const threads = await collect(client(token, fetcher));
  const { entries, skipped } = community.build(threads, now);
  // sem texto de mensagem nenhum num tópico resolvido = a opção Message Content Intent está desligada
  if (threads.length && threads.every(t => !t.starter?.content)) throw new Error('as mensagens vieram vazias: ligue o Message Content Intent no portal do Discord');
  fs.writeFileSync(out, JSON.stringify({ updated: new Date(now).toISOString(), entries }));
  return { entries: entries.length, skipped };
}

function main() {
  const token = process.env.DISCORD_BOT_TOKEN, out = process.argv[2] || 'comunidade.json';
  // exitCode (e não exit): sair com a conexão aberta derruba o Node no Windows com um erro confuso.
  // a chave é conferida antes de ir num cabeçalho: um valor inválido apareceria inteiro na mensagem de erro
  if (!/^[\w.-]{50,}$/.test(token || '')) { console.error(token ? `Isso não parece a chave do bot (${token.length} caracteres). Copie de novo no portal.` : 'Falta o segredo DISCORD_BOT_TOKEN.'); process.exitCode = 1; return; }
  run({ token, out }).then(r => console.log(`publicados: ${r.entries}; de fora: ${JSON.stringify(r.skipped)}`), e => { console.error(e.message); process.exitCode = 1; });
}
if (require.main === module) main();

module.exports = { run, collect, FORUM, GUILD };
