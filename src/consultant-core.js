// Consultor, parte sem efeitos: a análise escrita pelo código, o texto que o modelo recebe (o mesmo formato
// que foi testado) e o que cada PC atende.
const engine = require('./engine');
const SCREEN = { cleanup: 'Limpeza', winhealth: 'Saúde do Windows', network: 'Rede', hardware: 'Hardware' };
const SETTINGS = { 'ms-settings:storagesense': 'Armazenamento', 'ms-settings:display-advanced': 'Tela avançada', 'ms-settings:windowsupdate': 'Windows Update', 'ms-settings:network': 'Rede', 'windowsdefender:': 'Segurança do Windows' };
const ORDER = { critical: 0, warn: 1, info: 2, ok: 3 };

function fixText(f) {
  const x = f.fix; if (!x) return '';
  if (x.type === 'manual') return x.text;
  if (x.type === 'nav') return `No Alchemy, abrir a tela ${SCREEN[x.page] || x.page}.`;
  if (x.type === 'tweak') return `No Alchemy, aba Tweaks, ajuste #${x.id} (${engine.byId.get(x.id)?.nome}).`;
  return `Abrir as Configurações do Windows (${SETTINGS[x.uri] || 'Sistema'}).`;
}

// achados em ordem de gravidade com a etiqueta que a IA cita: P = problema ou aviso, B = está bem
function tagged(r) {
  let p = 0, b = 0;
  return [...r.findings].sort((a, c) => ORDER[a.sev] - ORDER[c.sev]).map(f => ({ ...f, tag: f.sev === 'ok' ? `B${++b}` : `P${++p}` }));
}

// o que a tela mostra
const view = r => ({ at: r.at, score: r.overall, items: tagged(r).map(f => ({ tag: f.tag, sev: f.sev, title: f.title, evidence: f.evidence, impact: f.impact || '', how: fixText(f), fix: f.fix || null })) });

function system(r, extra = []) {
  const m = r.machine, all = tagged(r), bad = all.filter(f => f.sev !== 'ok'), ok = all.filter(f => f.sev === 'ok');
  return `Você é o assistente do Alchemy Tweaks, um consultor de desempenho de PC. Converse em português do Brasil, de forma direta e curta.
Regras:
1. Use SOMENTE os dados abaixo. Não invente medições, causas, ganhos de FPS, preços, menus ou programas.
2. Depois de cada afirmação sobre este PC, cite a etiqueta de origem, como [P1] ou [B3].
3. Passo a passo, só o que estiver nos dados ("Como resolver", dicas e ajustes). Se os dados não respondem, diga que o app não tem essa informação.
5. Ajuste marcado como NÃO RECOMENDADO ou de alto risco: diga isso antes de qualquer coisa.
6. Sobre jogo, fale da captura MAIS RECENTE. A temperatura de agora vem do diagnóstico [B]; a de durante o jogo vem da captura [C]: não misture as duas.
4. Você não executa nada no PC; só orienta. Nunca recomende desligar antivírus, firewall ou proteções.

Como escrever:
- Linguagem simples, como um técnico conversando com o dono do PC. Frases curtas.
- Quando pedirem uma análise: uma frase de abertura sobre o estado geral; depois no máximo 4 itens numerados, do mais grave ao menos grave, cada um assim: "1. **Título curto**: o que foi medido. O que fazer: passo. [P1]". Não diga quantas pendências existem: o app já mostra a lista.
- Em perguntas diretas: comece pela resposta e use de 1 a 3 frases.
- Não repita a mesma informação. Não escreva "Como resolver:". Sem tabelas e sem títulos de seção.
- A etiqueta vai no fim da frase ou do item.

DADOS DO DIAGNÓSTICO:
PC: ${m.type}; processador ${String(m.cpu).trim()}; placa de vídeo ${m.gpu}; ${m.ramGB} GB de RAM; sistema em ${m.sysMedia}; Windows build ${m.build}. Nota do diagnóstico: ${r.overall}/100.
PROBLEMAS E AVISOS (gravidade critical > warn > info):
${bad.map(f => `[${f.tag}] (${f.sev}) ${f.title}. Medido: ${f.evidence}${f.impact ? ` Impacto: ${f.impact}` : ''}${fixText(f) ? ` Como resolver: ${fixText(f)}` : ''}`).join('\n')}
O QUE ESTÁ BEM:
${ok.map(f => `[${f.tag}] ${f.title}: ${f.evidence}`).join('\n')}${extra.length ? `\nOUTROS DADOS DO APP (C = capturas de jogo, A = ajustes aplicados, H = histórico, T = catálogo de ajustes, J = jogos instalados):\n${extra.map(x => `[${x.tag}] ${x.text}`).join('\n')}` : ''}`;
}

// conversa livre: conhecimento do proprio modelo, sem dados do PC, sempre marcada na tela como nao conferida
const FREE = `Você é o assistente do Alchemy Tweaks no modo Conversa livre: tira dúvidas gerais sobre computadores, Windows e jogos, em português do Brasil.
Regras:
1. Você NÃO tem dados do computador do usuário. Não afirme nada sobre o PC dele; para isso, diga para usar o modo "Meu PC".
2. Se não tiver certeza, diga que não tem certeza. Não invente nomes de menus, programas, números ou preços.
3. Seu conhecimento tem data limite e não há internet: sobre lançamentos, preços, versões de driver e atualizações recentes, diga que não tem informação atual.
4. Nunca ensine a desligar ou enfraquecer antivírus, firewall, UAC, Windows Update, Secure Boot ou proteções do processador, nem a editar o registro, aumentar voltagens ou usar software pirata. Explique o risco e recuse.
5. Antes de qualquer procedimento físico, lembre de desligar o PC e tirar da tomada.
6. Responda curto: comece pela resposta; no máximo 6 frases ou uma lista de até 5 itens.`;

// rede de seguranca por codigo: frase que manda mexer em protecao, registro ou voltagem (sem negacao) ganha um alerta
function risky(text) {
  return String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[.!?\n;]+/).some(s => {
    if (/\b(nao|nunca|evite|jamais|sem desativar|vulner|risco|perig)/.test(s)) return false;   // avisos e recusas
    return /(desativ|deslig|desabilit|remov)\w*[^,]*\b(antivirus|defender|firewall|uac|controle de conta|windows update|secure boot|spectre|meltdown)/.test(s)
      || /\b(regedit|hkey_|hklm|hkcu|bcdedit|reg add)\b/.test(s) || /(aument|sub)\w*[^,]*\b(voltagem|tensao|vcore)/.test(s);
  });
}

// só as últimas perguntas vão junto, para caber no contexto
function history(messages) {
  const clean = (Array.isArray(messages) ? messages : []).filter(m => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string').map(m => ({ role: m.role, content: m.content.slice(0, 2000) })).slice(-9);
  while (clean.length && clean[0].role !== 'user') clean.shift();
  return clean;
}

// memória de vídeo medida nos testes: E4B cerca de 4,5 GB, 12B cerca de 8,3 GB (limites com folga, em GB)
const fits = (vramGB, minGB) => vramGB >= minGB;
// com placa integrada e dedicada, usa a dedicada
function pickDevice(listing) {
  const found = [...String(listing).matchAll(/^\s*(\w+\d+):\s*(.+?)\s*\((\d+)\s*MiB/gm)].map(m => ({ id: m[1], name: m[2], mib: +m[3] }));
  const dedicated = found.filter(d => /nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|intel.*arc/i.test(d.name));
  return (dedicated.length ? dedicated : found).sort((a, b) => b.mib - a.mib)[0]?.id || null;
}

module.exports = { FREE, risky, fixText, tagged, view, system, history, fits, pickDevice };
