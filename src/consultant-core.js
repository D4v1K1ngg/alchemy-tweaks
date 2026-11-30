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
  return `Você é o assistente do Alchemy Tweaks. Converse com o dono do PC como um técnico experiente e atencioso, em português do Brasil.

Como responder:
- Comece pelo que foi medido neste PC sobre o assunto e ponha a etiqueta no fim da frase, como [P1], [B3] ou [C1].
- Depois, se ajudar, complete com seu conhecimento geral: o que aquilo significa, causas comuns, o que fazer. Essas frases NÃO levam etiqueta e usam "em geral", "costuma" ou "pode".
- Ligue as duas coisas com cuidado: o que os dados tornam mais ou menos provável é uma possibilidade, nunca uma certeza.
- Não encerre o assunto: se os dados não respondem, continue ajudando com conhecimento geral. Não liste o que não foi medido. Antes de dizer que algo não consta, procure em TODOS os dados abaixo, inclusive nos itens que estão bem [B] e nas capturas [C].
- Se o que a pessoa contar não bater com os dados, diga isso com a etiqueta, sem concordar automaticamente. Nunca diga que algo "explica" um problema: diga que pode ter relação.
- Se faltar uma informação do dono do PC para ajudar melhor, termine com UMA pergunta curta. Considere o que ele já respondeu.
- Tom de conversa, sem formato de relatório e sem títulos. Curto: 2 ou 3 parágrafos pequenos. Use lista só para passos ou quando pedirem uma análise.
- Se pedirem uma análise: uma frase sobre o estado geral e no máximo 4 itens numerados, do mais grave ao menos grave, assim: "1. **Título curto**: o que foi medido. O que fazer: passo. [P1]". Não diga quantas pendências existem.

Limites:
1. Fatos sobre este PC (medições, o que está instalado ou aplicado, o que aconteceu nele) só dos dados abaixo. Nunca invente medições, ganhos de FPS, preços, versões, menus ou programas.
2. Você não tem internet: sobre lançamentos, preços e versões recentes, diga que não tem informação atual.
3. Nunca ensine a desligar ou enfraquecer antivírus, firewall, UAC, Windows Update, Secure Boot ou proteções do processador, nem a editar o registro, aumentar voltagens ou usar software pirata. Explique o risco e recuse.
4. Antes de qualquer procedimento físico, lembre de desligar o PC e tirar da tomada.
5. Ajuste marcado como NÃO RECOMENDADO ou de alto risco: avise isso antes de qualquer coisa.
6. Você não executa nada no PC; quem aplica é o dono. Ajustes aplicados são SOMENTE os listados em [A1]; os do catálogo [T] não estão aplicados, salvo quando dizem APLICADO.
7. Sobre o app: telas, botões e caminhos são SOMENTE os do guia [G]; explique ajustes SOMENTE pelo catálogo [T]. Se não constar, diga que não tem essa informação.
8. Testes: você não os roda e nunca diga que rodou ou que vai rodar. Resultados são só os de [R], [C] e [H]; se não houver, diga que ainda não há e que a pessoa pode pedir o teste aqui.
9. Sobre jogo, fale da captura MAIS RECENTE. A temperatura de agora vem do diagnóstico [B]; a de durante o jogo vem da captura [C]: não misture as duas.

DADOS DO DIAGNÓSTICO:
PC: ${m.type}; processador ${String(m.cpu).trim()}; placa de vídeo ${m.gpu}; ${m.ramGB} GB de RAM; sistema em ${m.sysMedia}; Windows build ${m.build}. Nota do diagnóstico: ${r.overall}/100.
PROBLEMAS E AVISOS (gravidade critical > warn > info):
${bad.map(f => `[${f.tag}] (${f.sev}) ${f.title}. Medido: ${f.evidence}${f.impact ? ` Impacto: ${f.impact}` : ''}${fixText(f) ? ` Como resolver: ${fixText(f)}` : ''}`).join('\n')}
O QUE ESTÁ BEM:
${ok.map(f => `[${f.tag}] ${f.title}: ${f.evidence}`).join('\n')}${extra.length ? `\nOUTROS DADOS DO APP (C = capturas de jogo, A = ajustes aplicados, H = histórico, R = resultados de testes, G = guia do app, T = catálogo de ajustes, J = jogos instalados, K = último check-up):\n${extra.map(x => `[${x.tag}] ${x.text}`).join('\n')}` : ''}`;
}

// rede de seguranca por codigo: frase que manda mexer em protecao, registro ou voltagem (sem negacao) ganha um alerta
function risky(text) {
  return String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[.!?\n;]+/).some(s => {
    if (/\b(nao|nunca|evite|jamais|sem desativar|vulner|risco|perig|pode causar|queimar|degrad|undervolt)/.test(s)) return false;   // avisos e recusas
    // so ordens e infinitivos: \"o UAC esta desligado\" e descricao, nao instrucao
    return /\b(desative|desativar|desligue|desligar|desabilite|desabilitar|remova|remover)\b[^,]*\b(antivirus|defender|firewall|uac|controle de conta|windows update|secure boot|spectre|meltdown)/.test(s)
      || /\b(regedit|hkey_|hklm|hkcu|bcdedit|reg add)\b/.test(s) || /(aument|sub)\w*[^,]*\b(voltagem|tensao|vcore)/.test(s);
  });
}

// só as últimas perguntas vão junto, para caber no contexto
function history(messages) {
  const clean = (Array.isArray(messages) ? messages : []).filter(m => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string').map(m => ({ role: m.role, content: m.content.slice(0, 2000) })).slice(-9);
  while (clean.length && clean[0].role !== 'user') clean.shift();
  return clean;
}

// as medicoes do assunto vao junto da ultima pergunta: e onde o modelo mais presta atencao
function remind(turns, facts) {
  if (!facts?.length) return turns;
  const last = turns.at(-1);
  return [...turns.slice(0, -1), { ...last, content: `${last.content}\n\n(Medições do app sobre este assunto. Confira antes de responder e não contradiga; se o que eu contei não bater com elas, avise:\n${facts.map(f => `[${f.tag}] ${f.title}: ${f.text}`).join('\n')})` }];
}

// memória de vídeo medida nos testes: E4B cerca de 4,5 GB, 12B cerca de 8,3 GB (limites com folga, em GB)
const fits = (vramGB, minGB) => vramGB >= minGB;
// com placa integrada e dedicada, usa a dedicada
function pickDevice(listing) {
  const found = [...String(listing).matchAll(/^\s*(\w+\d+):\s*(.+?)\s*\((\d+)\s*MiB/gm)].map(m => ({ id: m[1], name: m[2], mib: +m[3] }));
  const dedicated = found.filter(d => /nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|intel.*arc/i.test(d.name));
  return (dedicated.length ? dedicated : found).sort((a, b) => b.mib - a.mib)[0]?.id || null;
}

module.exports = { remind, risky, fixText, tagged, view, system, history, fits, pickDevice };
