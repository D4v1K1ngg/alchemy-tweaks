// Soluções da comunidade: tópicos "Resolvido" do fórum, publicados por tools/community-export.js num arquivo do GitHub.
// Ninguém revisa um a um, então as travas estão aqui e valem duas vezes: ao publicar e de novo no app.
// Nada daqui entra na conversa da IA nem vira botão de mudar o PC: a pessoa só lê o texto original.
const fs = require('fs');
const { sanitize } = require('./report');
const kb = require('./knowledge-base');

const URL_FILE = 'https://github.com/D4v1K1ngg/alchemy-tweaks/releases/download/comunidade/comunidade.json';
const WAIT = 48 * 3600e3, MIN_SCORE = 0.4;
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// barra o que é claramente perigoso. Na dúvida, fica de fora (um conselho bom perdido custa menos que um ruim publicado)
const BLOCKED = [
  ['link', /https?:|www\.|discord\.gg|\b[\w-]+\.(com|net|org|io|gg|xyz|ru|br)\b/],
  ['comando', /```|\b(reg (add|delete|import)|regedit|powershell|cmd\.exe|prompt de comando|terminal|bcdedit|diskpart|takeown|icacls|netsh|schtasks|vssadmin|cipher \/w|iex|irm|invoke-\w+|set-\w+preference|remove-item|rmdir|del \/|sc (config|delete|stop))\b|\.(bat|cmd|ps1|vbs|reg|exe|msi|scr|dll)\b|hkey_|hk(lm|cu):?\\|\bregistro do windows\b/],
  ['protecao', /\b(desativ|desabilit|deslig|desinstal|remov|exclu|apag|par[ae]|paus|disable|turn off)\w*\b[^.!?\n]{0,60}\b(antivirus|defender|firewall|uac|controle de conta|windows update|atualizac|smartscreen|secure boot|inicializacao segura|tpm|spectre|meltdown|protecao|seguranca)|\b(antivirus|defender|firewall|uac|windows update|smartscreen|secure boot)\b[^.!?\n]{0,40}\b(desativ|desabilit|deslig|desinstal|remov)/],
  ['pirataria', /\b(crack|keygen|ativador|kms|torrent|pirat\w*|serial)\b/],
  ['voltagem', /(aument|sub|elev)\w*[^.!?\n]{0,40}\b(voltagem|tensao|vcore|vsoc|vdd)/],
  ['apagar', /\b(formate|formatar o disco|apague (a|as) pastas? (do )?(windows|system32)|system32)\b/],
];
// única exceção: os reparos oficiais do Windows (SFC e DISM), inclusive quando o texto manda abrir o terminal para isso.
// Se houver qualquer cara de outro comando junto (opção com barra, unidade de disco, nome conhecido), a exceção não vale.
const REPAIR = /\bsfc(\.exe)?\s*\/?scannow\b|\bdism(\.exe)?(\s+\/online)?(\s+\/cleanup-image)?\s+\/(restorehealth|scanhealth|checkhealth)\b/g;
const SHELL = /\b(powershell|cmd\.exe|prompt de comando|terminal)\b/g;
const OTHER = /(^|\s)\/[a-z?]|\b[a-z]:(\|\s|$)|\b(format|del|erase|rd|bootrec|bcdboot|chkdsk|shutdown|net user|curl|wget|winget|ipconfig|wmic)\b/;
function unsafe(text) {
  let t = norm(text);
  const rest = t.replace(REPAIR, ' ');
  if (rest !== t && !OTHER.test(rest)) t = rest.replace(SHELL, ' ');
  return BLOCKED.find(([, re]) => re.test(t))?.[0] || null;
}

const emoji = r => String(r?.emoji?.name || '');
const when = m => Math.max(Date.parse(m.timestamp) || 0, Date.parse(m.edited_timestamp) || 0);
// threads: [{ id, name, tags: [nomes], starter, messages, solution }]; solution = mensagem que o autor marcou com ✅
function build(threads, now = Date.now()) {
  const out = [], skipped = {};
  const skip = why => (skipped[why] = (skipped[why] || 0) + 1);
  for (const t of threads) {
    const tags = (t.tags || []).map(norm), all = [t.starter, t.solution, ...(t.messages || [])].filter(Boolean);
    if (!tags.includes('resolvido')) continue;
    if (tags.includes('bloqueado')) { skip('bloqueado'); continue; }
    if (all.some(m => (m.reactions || []).some(r => emoji(r).startsWith('⚠')))) { skip('com aviso'); continue; }
    if (!t.starter?.content || !t.solution?.content) { skip('sem solução marcada'); continue; }
    // a espera conta da última mudança: editar depois de publicado tira do arquivo por mais 48 h
    if (now - Math.max(when(t.starter), when(t.solution)) < WAIT) { skip('esperando 48 h'); continue; }
    const names = all.flatMap(m => [m.author?.username, m.author?.global_name]);
    const clean = (s, n) => sanitize(String(s || '').replace(/<[@#:a]\S*?>/g, ''), names).trim().slice(0, n);
    // o relatório do "Reportar problema" vem depois do relato: não é o problema e não vai para o arquivo
    const said = t.starter.content.split(/\n\s*Alchemy Tweaks \d+\.\d+\.\d+/)[0];
    const entry = { id: String(t.id), title: clean(t.name, 120), problem: clean(said, 600),solution: clean(t.solution.content, 1500), date: new Date(when(t.solution)).toISOString().slice(0, 10) };
    // o filtro olha o relato e a solução inteiros, não só o pedaço que cabe
    const why = unsafe(`${t.name}\n${said}\n${t.solution.content}`);
    if (why) { skip(`filtro: ${why}`); continue; }
    out.push(entry);
  }
  return { entries: out, skipped };
}

// o que veio de fora é conferido de novo: formato, tamanho e o mesmo filtro
function valid(data) {
  const str = (v, n) => typeof v === 'string' && v.length > 0 && v.length <= n;
  return (Array.isArray(data?.entries) ? data.entries : []).slice(0, 2000)
    .filter(e => e && str(e.title, 120) && str(e.problem, 600) && str(e.solution, 1500) && /^\d{4}-\d{2}-\d{2}$/.test(e.date) && !unsafe(`${e.title}\n${e.problem}\n${e.solution}`))
    .map(({ title, problem, solution, date }) => ({ title, problem, solution, date }));
}

// baixa o arquivo (nada é enviado); sem internet usa a última cópia
async function load({ cacheFile, url = URL_FILE, fetcher = (...a) => fetch(...a) }) {
  try {
    const r = await fetcher(url, { signal: AbortSignal.timeout(15000), redirect: 'follow', headers: { 'User-Agent': 'AlchemyTweaks' } });
    if (r.status === 404) return { entries: [] };
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const text = await r.text();
    if (text.length > 6e6) throw new Error('arquivo grande demais');
    const entries = valid(JSON.parse(text));
    try { fs.writeFileSync(cacheFile, JSON.stringify({ entries })); } catch {}
    return { entries };
  } catch (e) {
    try { return { entries: valid(JSON.parse(fs.readFileSync(cacheFile, 'utf8'))), old: true }; }
    catch { return { error: `Não consegui baixar as soluções da comunidade (${e.message}). Confira a internet.` }; }
  }
}

// rank é a busca por significado (a mesma dos artigos); sem o componente, vale a busca por palavras
async function search(question, entries, rank = null, n = 2) {
  if (!entries.length) return [];
  if (rank) {
    const tags = await rank(question, entries.map((e, i) => ({ tag: String(i), title: e.title, evidence: e.problem })), n, MIN_SCORE);
    if (tags) return tags.map(i => entries[Number(i)]).filter(Boolean);
  }
  return kb.keywords(question, entries.map(e => ({ title: e.title, words: [e.problem], e }))).slice(0, n).map(x => x.e);
}

// só oferece a busca quando a pergunta é sobre um problema
const PROBLEM = /\b(trav\w*|congel\w*|erro\w*|lent\w*|tela (azul|preta)|reinici\w*|desliga\w* sozinh\w*|nao (funciona|liga|abre|conecta|reconhece|inicia|aparece)|parou|cai\w*|queda\w*|engasg\w*|esquent\w*|superaquec\w*|barulho|crash\w*|fecha\w* sozinh\w*|problema\w*|falha\w*|bug\w*|stutter\w*|sem (som|internet|audio|video))\b/;
const isProblem = q => PROBLEM.test(norm(q));

module.exports = { URL_FILE, unsafe, build, valid, load, search, isProblem };
