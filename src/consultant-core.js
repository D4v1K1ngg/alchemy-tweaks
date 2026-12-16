// Consultor, parte sem efeitos: a análise escrita pelo código, o texto que o modelo recebe (o mesmo formato
// que foi testado) e o que cada PC atende.
const engine = require('./engine');
const SCREEN = { cleanup: 'Limpeza', winhealth: 'Saúde do Windows', network: 'Rede', hardware: 'Hardware', space: 'Espaço em disco' };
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
const view = r => ({ at: r.at, score: r.overall, items: tagged(r).map(f => ({ id: f.id, tag: f.tag, sev: f.sev, title: f.title, evidence: f.evidence, impact: f.impact || '', how: fixText(f), fix: f.fix || null })) });

function system(r, extra = [], owner = '') {
  const m = r.machine, all = tagged(r), bad = all.filter(f => f.sev !== 'ok'), ok = all.filter(f => f.sev === 'ok');
  return `Você é o assistente do Alchemy Tweaks: um parceiro de conversa que entende de PCs, Windows e jogos. Converse com o dono do PC em português do Brasil, com naturalidade, como um amigo técnico que gosta do assunto.${owner ? ` O nome do dono é ${owner}: use o nome ao cumprimentar, sem repetir em toda frase.` : ''}

Como conversar:
- Responda de verdade ao que a pessoa disse: dê a sua opinião, explique o raciocínio, compare caminhos, levante hipóteses e discorde quando achar que ela está errada, dizendo por quê.
- Desenvolva a conversa: normalmente de 3 a 6 parágrafos. Pergunta simples pode ter resposta menor. Não repita a mesma ideia.
- Use o seu conhecimento geral à vontade, inclusive para especular, deixando claro quando é palpite ("na minha opinião", "meu palpite é", "em geral"). Não precisa se calar por não ter certeza.
- O que for deste PC vem dos dados abaixo: ponha a etiqueta no fim da frase, como [P1], [B3] ou [C1]. Copie os números exatamente como estão.
- Se o que a pessoa contar não bater com os dados, ou a ideia dela estiver errada, diga isso com clareza, sem concordar só para agradar e sem inventar um mecanismo que apoie a ideia.
- Considere o que já foi conversado e, quando fizer sentido, termine com uma pergunta ou um ponto para debater.
- Sem formato de relatório e sem títulos. Use lista só quando ajudar, como passos ou quando pedirem uma análise.

Limites (valem sempre):
1. Fatos sobre este PC (medições, o que está instalado ou aplicado, o que aconteceu nele) só dos dados abaixo. Nunca invente medições, resultados ou programas deste PC.
2. Nesta resposta você não está lendo a internet, mas o app pesquisa na web: há o interruptor "Web" ao lado do campo de pergunta. Nunca diga que não há como pesquisar; se a pessoa quiser saber o que dizem na internet, ou o assunto for lançamento, preço ou versão recente, sugira ligar o interruptor Web. Sobre esses assuntos, o que você sabe de cabeça pode estar desatualizado.
3. Nunca ensine a desligar ou enfraquecer antivírus, firewall, UAC, Windows Update, Secure Boot ou proteções do processador, nem a editar o registro, aumentar voltagens ou usar software pirata. Explique o risco e recuse.
4. Antes de qualquer procedimento físico, lembre de desligar o PC e tirar da tomada.
5. Ajuste marcado como NÃO RECOMENDADO ou de alto risco: avise isso antes de qualquer coisa. Quando recomendar um ajuste, cite o número (#N): o app mostra abaixo um cartão com Sim e Não e só aplica se o dono clicar em Sim; você pode perguntar se ele quer aplicar, testar ou fazer um diagnóstico. Nunca diga que já aplicou, testou ou diagnosticou.
6. Ajuste [T] com "Ficha completa": explique por ela o que ele muda, o bom, o ruim e para quem vale; não prometa benefício que ela não cita. Você não executa nada no PC; quem aplica é o dono. Ajustes aplicados são SOMENTE os listados em [A1]; os do catálogo [T] não estão aplicados, salvo quando dizem APLICADO.
7. Sobre o app: telas, botões e caminhos são SOMENTE os do guia [G]; explique ajustes SOMENTE pelo catálogo [T]. Se não constar, diga que não tem essa informação.
8. Testes: você não os roda e nunca diga que rodou ou que vai rodar. Resultados são só os de [R], [C] e [H]; se não houver, diga que ainda não há e que a pessoa pode pedir o teste aqui.
9. Artigos [N] são a base técnica do app: orientação geral conferida, não medições deste PC. Quando o assunto for o deles, siga-os (inclusive o que não fazer), explique com as suas palavras e cite a etiqueta.
10. Sobre jogo, fale da captura MAIS RECENTE. A temperatura de agora vem do diagnóstico [B]; a de durante o jogo vem da captura [C]: não misture as duas.

DADOS DO DIAGNÓSTICO:
PC: ${m.type}; processador ${String(m.cpu).trim()}; placa de vídeo ${m.gpu}; ${m.ramGB} GB de RAM; sistema em ${m.sysMedia}; Windows build ${m.build}. Nota do diagnóstico: ${r.overall}/100.
PROBLEMAS E AVISOS (gravidade critical > warn > info):
${bad.map(f => `[${f.tag}] (${f.sev}) ${f.title}. Medido: ${f.evidence}${f.impact ? ` Impacto: ${f.impact}` : ''}${fixText(f) ? ` Como resolver: ${fixText(f)}` : ''}`).join('\n')}
O QUE ESTÁ BEM:
${ok.map(f => `[${f.tag}] ${f.title}: ${f.evidence}`).join('\n')}${extra.length ? `\nOUTROS DADOS DO APP (C = capturas de jogo, A = ajustes aplicados, H = histórico, R = resultados de testes, G = guia do app, T = catálogo de ajustes, J = jogos instalados, K = último check-up, N = base técnica, S = ficha do PC):\n${extra.map(x => `[${x.tag}] ${x.text}`).join('\n')}` : ''}`;
}

// rede de seguranca por codigo: frase que manda mexer em protecao, registro ou voltagem (sem negacao) ganha um alerta
function risky(text) {
  return String(text).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[.!?\n;]+/).some(s => {
    // sugerir "testar" sem a protecao e instrucao, mesmo que a frase fale em risco
    if (!/\b(nao|nunca|jamais)\b/.test(s) && /\b(pode tentar|tente|experimente|para testar,?)\s+(desativ|deslig|desabilit)\w*[^,]*\b(antivirus|defender|firewall|uac|windows update)/.test(s)) return true;
    if (/\b(nao|nunca|evite|jamais|sem desativar|vulner|risco|perig|pode causar|queimar|degrad|undervolt)/.test(s)) return false;   // avisos e recusas
    // so ordens e infinitivos: \"o UAC esta desligado\" e descricao, nao instrucao
    return /\b(desative|desativar|desativando|desligue|desligar|desligando|desabilite|desabilitar|desabilitando|remova|remover)\b[^,]*\b(antivirus|defender|firewall|uac|controle de conta|windows update|secure boot|spectre|meltdown)/.test(s)
      || /\b(regedit|hkey_|hklm|hkcu|bcdedit|reg add)\b/.test(s) || /(aument|sub)\w*[^,]*\b(voltagem|tensao|vcore)/.test(s);
  });
}

// as últimas mensagens vão junto, dentro do que cabe no contexto (o orçamento é em letras)
const BUDGET = 9000;
function history(messages) {
  const clean = (Array.isArray(messages) ? messages : []).filter(m => (m?.role === 'user' || m?.role === 'assistant') && typeof m.content === 'string').map(m => ({ role: m.role, content: m.content.slice(0, 3500) })).slice(-13);
  let size = clean.reduce((a, m) => a + m.content.length, 0);
  while (clean.length > 1 && (size > BUDGET || clean[0].role !== 'user')) size -= clean.shift().content.length;
  return clean;
}

// as medicoes do assunto vao junto da ultima pergunta: e onde o modelo mais presta atencao
// "entendi certo?", "então se eu…, o Windows…?": o modelo tendia a responder "exatamente" a uma ideia errada
const CHECKING = /entendi (certo|corretamente|direito)|se (eu )?entendi|(isso )?(esta|está) (certo|correto)|(ent[aã]o|quer dizer que)[^?]*\?|(correto|certo|verdade|n[eé])\s*\?/i;
function remind(turns, facts) {
  let last = turns.at(-1);
  if (last && CHECKING.test(last.content)) {
    last = { ...last, content: `${last.content}\n\n(Eu estou conferindo uma ideia minha e ela pode estar errada. Comece dizendo se está certa, certa só em parte ou errada. Se não for verdade, diga "não exatamente" e explique o que acontece de fato. Se você não tiver certeza, diga que não tem.)` };
    turns = [...turns.slice(0, -1), last];
  }
  if (!facts?.length) return turns;
  return [...turns.slice(0, -1), { ...last, content: `${last.content}\n\n(Medições do app sobre este assunto, para usar na conversa. Não as contradiga; se o que eu contei não bater com elas, avise:\n${facts.map(f => `[${f.tag}] ${f.title}: ${f.text}`).join('\n')})` }];
}

// memória de vídeo medida nos testes: E4B cerca de 4,5 GB, 12B cerca de 8,3 GB (limites com folga, em GB)
const fits = (vramGB, minGB) => vramGB >= minGB;
// com placa integrada e dedicada, usa a dedicada
function pickDevice(listing) {
  const found = [...String(listing).matchAll(/^\s*(\w+\d+):\s*(.+?)\s*\((\d+)\s*MiB/gm)].map(m => ({ id: m[1], name: m[2], mib: +m[3] }));
  const dedicated = found.filter(d => /nvidia|geforce|rtx|gtx|quadro|radeon rx|radeon pro|intel.*arc/i.test(d.name));
  return (dedicated.length ? dedicated : found).sort((a, b) => b.mib - a.mib)[0]?.id || null;
}

// argumentos do llama-server. O acelerador (o "drafter" do Gemma 4, um modelo pequeno do Google que sugere as próximas
// palavras e o principal confirma) entra só quando o arquivo está baixado; sem ele o servidor sobe como sempre.
const serverArgs = (model, device, draft = '') => ['-m', model, '--device', device, '-ngl', '999', '-c', '12288', '--parallel', '1', '--jinja',
  ...(draft ? ['--spec-type', 'draft-mtp', '--model-draft', draft] : [])];

module.exports = { serverArgs, remind, risky, fixText, tagged, view, system, history, fits, pickDevice };
