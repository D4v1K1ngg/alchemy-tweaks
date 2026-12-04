// A IA explica a análise de espaço. Quem soma, agrupa e decide a ordem é o código; o modelo só põe em palavras.
// Ele recebe nomes de pastas e arquivos, tamanhos e datas (nunca o conteúdo) e não apaga nem marca nada.
const GB = 2 ** 30;
const size = b => (b >= GB ? `${(b / GB).toFixed(1).replace('.', ',')} GB` : `${Math.max(1, Math.round(b / 2 ** 20))} MB`);
const year = t => new Date(t).getFullYear();
const ZONE = { sistema: 'do Windows ou de programas instalados', programa: 'de programa ou jogo', seu: 'outras pastas' };

// o que as pastas conhecidas são, para o modelo não adivinhar
const KNOWN = {
  users: 'pasta dos usuários: documentos, downloads, vídeos e também os dados dos programas (AppData)',
  appdata: 'dados e caches dos programas de cada usuário; não se apaga à mão, cada programa cuida do seu',
  windows: 'o próprio Windows; nada aqui se apaga à mão',
  winsxs: 'componentes do Windows (muitos são o mesmo arquivo contado duas vezes); só a limpeza do próprio Windows mexe',
  installer: 'instaladores guardados para reparar e desinstalar programas; apagar quebra a desinstalação',
  softwaredistribution: 'arquivos do Windows Update',
  'program files': 'programas instalados; remover pela desinstalação', 'program files (x86)': 'programas instalados de 32 bits; remover pela desinstalação',
  programdata: 'dados compartilhados dos programas; não se apaga à mão',
  '$recycle.bin': 'a Lixeira: o que já foi apagado e ainda ocupa espaço até esvaziar',
  'system volume information': 'pontos de restauração do Windows',
  'windows.old': 'o Windows anterior, depois de uma atualização; remover pelas configurações de Armazenamento',
  downloads: 'arquivos baixados; costumam sobrar instaladores e compactados já usados',
  steamapps: 'jogos da Steam; remover pela própria Steam', steamlibrary: 'biblioteca de jogos da Steam; remover pela própria Steam',
  games: 'jogos instalados; remover pela loja ou desinstalador', jogos: 'jogos instalados; remover pela loja ou desinstalador',
  node_modules: 'bibliotecas de um projeto de programação; podem ser baixadas de novo pelo desenvolvedor',
  '.ollama': 'modelos de IA baixados pelo Ollama; remover pelo próprio programa', '.lmstudio': 'modelos de IA do LM Studio; remover pelo próprio programa', '.cache': 'caches de ferramentas e modelos baixados',
};
const knownOf = rel => rel.split('\\').map(p => (KNOWN[p.toLowerCase()] ? `"${p}": ${KNOWN[p.toLowerCase()]}` : null)).filter(Boolean);

// arquivos grandes do dono, somados por pasta (até dois níveis)
function groups(big) {
  const by = new Map();
  for (const f of big.filter(f => f.trash)) {
    const key = f.rel.split('\\').slice(0, -1).slice(0, 2).join('\\') || '(raiz da unidade)';
    const g = by.get(key) || { folder: key, bytes: 0, files: 0, from: Infinity, to: 0, kinds: new Set() };
    g.bytes += f.size; g.files++; g.from = Math.min(g.from, f.mtime); g.to = Math.max(g.to, f.mtime); g.kinds.add(f.kind === 'outro' ? 'outros' : f.kind);
    by.set(key, g);
  }
  return [...by.values()].sort((a, b) => b.bytes - a.bytes);
}

function reportFacts({ letter, drive, safe = [], big = [], folders = [], advice = [] }) {
  const safeNow = safe.filter(s => s.id !== 'recycle' && s.id !== 'errors'), bin = safe.find(s => s.id === 'recycle');
  const safeBytes = safeNow.reduce((a, s) => a + s.bytes, 0), yours = groups(big), programs = folders.filter(f => f.zone !== 'seu' && f.bytes >= GB && !/^(\$recycle\.bin|system volume information|windows)$/i.test(f.rel)).slice(0, 4);
  const steps = [];
  if (safeBytes > 50 * 2 ** 20) steps.push(`Limpar o grupo "Seguro limpar": ${size(safeBytes)} (${safeNow.slice(0, 4).map(s => `${s.title} ${size(s.bytes)}`).join('; ')}). É apagado de vez e o Windows ou os programas recriam.`);
  if (bin) steps.push(`Conferir e esvaziar a Lixeira: ${size(bin.bytes)}. Não tem volta.`);
  if (yours.length) steps.push(`Revisar os arquivos grandes do dono no grupo "Você decide": ${yours.slice(0, 3).map(g => `pasta "${g.folder}" com ${g.files} arquivo(s), ${size(g.bytes)} (${[...g.kinds].join(', ')}, de ${year(g.from)}${year(g.to) !== year(g.from) ? ` a ${year(g.to)}` : ''})`).join('; ')}. Fotos e vídeos podem ser a única cópia: conferir se existe outra antes.`);
  if (programs.length) steps.push(`Desinstalar o que não usa mais (pelas Configurações ou pela loja do jogo). Maiores pastas desse tipo: ${programs.map(f => `${f.rel} ${size(f.bytes)}`).join('; ')}. Nunca apagar essas pastas à mão.`);
  return [
    `Unidade ${letter}: ${size(drive.free)} livres de ${size(drive.total)} (${Math.round(drive.free / drive.total * 100)}% livre).`,
    safeBytes || bin ? `Limpando o grupo seguro e a Lixeira, o ganho seria de ${size(safeBytes + (bin?.bytes || 0))}: a unidade passaria a ter cerca de ${size(drive.free + safeBytes + (bin?.bytes || 0))} livres no total.` : 'Não há temporários nem caches relevantes nesta unidade.',
    'Passos, na ordem calculada pelo app:', ...steps.map((s, i) => `${i + 1}. ${s}`),
    folders.length ? `Só para contexto (NÃO são passos): maiores pastas: ${folders.slice(0, 8).map(f => `${f.rel} ${size(f.bytes)} (${ZONE[f.zone]})`).join('; ')}.` : '',
    ...[...new Set(folders.slice(0, 8).flatMap(f => knownOf(f.rel)))].map(k => `O que é ${k}.`),
    ...advice.map(a => `${a.title}${a.bytes ? `: ${size(a.bytes)}` : ''}. ${a.text}`),
  ].filter(Boolean).join('\n');
}

function folderFacts(rel, { folders = [], big = [] }) {
  const all = folders.flatMap(f => [f, ...f.children.map(c => ({ ...c, zone: f.zone }))]), f = all.find(x => x.rel === rel);
  if (!f) return null;
  const inside = big.filter(x => x.rel.startsWith(`${rel}\\`)), kids = f.children || [];
  return [
    `Pasta "${rel}": ${size(f.bytes)} em ${f.files} arquivo(s). Classificação do app: ${ZONE[f.zone]}.`,
    ...knownOf(rel).map(k => `O que é ${k}.`),
    kids.length ? `Subpastas maiores: ${kids.map(c => `${c.rel.split('\\').pop()} ${size(c.bytes)}`).join('; ')}.` : '',
    ...kids.flatMap(c => knownOf(c.rel.split('\\').pop())).slice(0, 4).map(k => `O que é ${k}.`),
    inside.length ? `Arquivos grandes dentro dela: ${inside.slice(0, 6).map(x => `${x.rel.slice(rel.length + 1)} ${size(x.size)} (${year(x.mtime)}, ${x.trash ? 'o app deixa mandar para a Lixeira' : 'o app não apaga'})`).join('; ')}${inside.length > 6 ? `; e mais ${inside.length - 6}` : ''}.` : 'Nenhum arquivo grande (acima de 100 MB) dentro dela.',
  ].filter(Boolean).join('\n');
}

const RULES = `Você é o assistente do Alchemy Tweaks e explica ao dono do PC o que ocupa o disco dele, em português do Brasil, em linguagem simples.
Regras:
- Use SOMENTE os dados abaixo. Não invente tamanhos, pastas, arquivos nem o que há dentro de um arquivo.
- Se não souber o que uma pasta é, diga que não sabe e sugira abri-la para olhar. Não adivinhe pelo nome.
- Nunca mande apagar à mão pastas ou arquivos do Windows, de programas ou de jogos, nem usar o registro ou comandos.
- Arquivos pessoais (fotos, vídeos, documentos) podem ser a única cópia: diga para conferir antes.
- Você não apaga nada: quem decide é o dono, marcando na tela.
- Sem títulos e sem etiquetas entre colchetes.`;
const TASK = {
  report: 'Explique a situação desta unidade em um parágrafo curto e depois SOMENTE os passos da "ordem calculada", a mesma quantidade e a mesma ordem, no formato "1. **Título curto**: o que é e o que fazer". Não crie passos novos. Termine depois do último passo. No máximo 200 palavras.',
  folder: 'Explique em 1 ou 2 parágrafos curtos o que há nesta pasta segundo os dados e se o dono deve mexer nela. No máximo 100 palavras.',
};
const messages = (what, facts) => [{ role: 'system', content: RULES }, { role: 'user', content: `${TASK[what]}\n\nDADOS:\n${facts}` }];

module.exports = { reportFacts, folderFacts, groups, messages, knownOf, size };
