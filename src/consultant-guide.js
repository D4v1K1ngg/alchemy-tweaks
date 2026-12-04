// Guia do app e pedidos de teste, tudo escrito pelo código: onde fica cada opção, o que cada categoria de
// ajustes tem e quais testes o chat oferece. A IA nunca executa nada: quem roda é o botão que o dono clica.
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

// [página, menu, aba, palavras da pergunta, o que há na tela]
const SCREENS = [
  ['home', 'Início', '', /\binicio\b|tela inicial|perfis? rapidos?|qual e o seu problema/, 'painel com cartões do PC (processador, placa de vídeo, memória, disco, rede), opções rápidas, uso ao vivo, perfis, ajustes aplicados, nota, atividade, botões "Analisar PC", "Otimizar agora" e "Explorar tweaks" e a busca "Qual é o seu problema?" (assistente opcional).'],
  ['checkup', 'Diagnóstico', 'botão Corrigir para mim', /check[- ]?up|varredura|um clique|analise (completa|geral|total)|corrigir tudo|desfazer o check/, 'análise "Rápida" ou "Profunda" do PC inteiro, um plano com o que corrigir (o que é seguro vem marcado), "Corrigir" com ponto de restauração, comparação de antes e depois e "Desfazer" o que tiver volta.'],
  ['diag', 'Diagnóstico', '', /diagnostic|analisar (o )?pc|nota do pc|exportar relatorio/, 'botão "Analisar PC" (cerca de 30 s, não altera nada), nota geral, pontos de atenção com a correção, ajustes recomendados e "Exportar relatório".'],
  ['consult', 'IA', '', /consultor|esta conversa|este chat|\bia\b|assistente/, 'conversa com a IA sobre este PC e a visão "Pendências" com cada item do diagnóstico.'],
  ['tweaks', 'Tweaks', '', /tweak|\bajustes?\b|\baplicar\b|revert|desfa|perfil|restauracao|categoria/, 'abre nos "Recomendados para este PC"; em "Todos os ajustes" há categorias; use a busca (Ctrl+K), o filtro ou um perfil pronto, ligue os ajustes e clique em "Aplicar" (a caixa "Medir antes e depois" mede o efeito). "Reverter" desfaz os selecionados, mas nem todos têm como desfazer (limpezas, por exemplo) e alguns voltam ao padrão do app, não ao valor anterior: confira no cartão do ajuste. Mantenha marcado "Criar ponto de restauração".'],
  ['games', 'Jogos', 'Biblioteca', /meus jogos|biblioteca|perfil (do|de) jogo|opcoes de inicializacao|adicionar (um )?jogo/, 'biblioteca com a capa de cada jogo da Steam, Epic e Riot e "Adicionar jogo…". Ao abrir um jogo: tamanho, disco, capturas, "O que vale a pena", Modo Jogo, preferência de GPU, opções de inicialização, ajustes recomendados, dicas, "Analisar com IA" e atalhos para medir antes e depois e o Analisador.'],
  ['gamemode', 'Jogos', 'Modo Jogo', /modo jogo|quando o jogo abr/, 'ligue o Modo Jogo automático, escolha o que acontece quando um jogo abre, os jogos monitorados e os apps com prioridade reduzida; tudo volta ao normal quando o jogo fecha.'],
  ['overlay', 'Jogos', 'Overlay', /overlay|fps na tela|mostrar (o )?fps|por cima do jogo|contador de fps/, 'FPS, temperatura e uso por cima do jogo: ligar, atalho, posição, aparência, cores e rodar só na bandeja. O FPS exige PresentMon e administrador.'],
  ['game', 'Jogos', 'Analisador de jogo', /analisador|captur|medir (o )?fps|travad|gravar .*jogo|frametime|dados .*jogo/, 'escolha o programa, a duração, a contagem, as rodadas e o atalho; "Capturar agora" durante a partida. No histórico, clique numa captura para ver os detalhes, compare de 2 a 4 e exporte CSV, imagem ou relatório. Exige PresentMon e administrador.'],
  ['lab', 'Desempenho', 'Antes e depois', /laboratorio|antes e depois|teste a\/b|\ba\/b\b/, 'escolha os ajustes e o modo (benchmark ou jogo aberto), "Começar experimento": mede antes, aplica, mede depois e você mantém ou reverte.'],
  ['bench', 'Desempenho', 'Antes e depois, em Medir o PC sem mudar nada', /benchmark/, 'dê um nome à medição e clique em "Rodar benchmark" (cerca de 12 s: CPU, memória, disco e timer). A primeira vira a base de comparação; há histórico e "Limpar histórico".'],
  ['hardware', 'Desempenho', 'Hardware', /hardware|temperatura|estresse|latencia do sistema|sensores?|ventoinha|bateria/, 'leituras ao vivo da placa e do processador, sensores avançados (instalação opcional), "Estresse térmico da CPU" (25 s) e "Latência do sistema" (10 s).'],
  ['network', 'Rede e USB', 'Rede', /\brede\b|internet|\bping\b|bufferbloat|\bdns\b/, '"Medir agora" (ping, variação e perda) e "Iniciar teste" de bufferbloat (cerca de 20 s, usa download e upload). Somente leitura; se couber, oferece a correção local de rede.'],
  ['usb', 'Rede e USB', 'USB', /\busb\b|\bmsi\b|mouse|teclado|controle/, 'lista mouse, teclado e controladores USB; o modo MSI com prioridade alta só muda com confirmação e tem "Reverter".'],
  ['advanced', 'Rede e USB', 'Rede, no link Avançado', /avancad|prioridade|\bcfg\b|control flow|\bmtu\b|firewall|\bqos\b/, 'por jogo: prioridade de CPU persistente e Control Flow Guard; firewall e QoS por jogo; MTU da rede. Cada alteração pede confirmação e guarda o valor original.'],
  ['cleanup', 'Manutenção', 'Programas, em Inicialização e apps pré-instalados', /limpeza|limpar|standby|inicializacao do windows|inicia\w* com o windows|pre-?instalad|bloatware/, 'limpar memória standby, ligar ou desligar programas que iniciam com o Windows e remover apps pré-instalados.'],
  ['space', 'Manutenção', 'Espaço em disco', /espaco (em|no) disco|disco cheio|o que (posso|da para) apagar|liberar espaco|arquivos grandes|ocupando espaco/, 'escolha a unidade e clique em "Analisar": mostra o que é seguro limpar, os arquivos grandes seus (que você marca para a Lixeira), as maiores pastas e o que não deve ser apagado; "Procurar duplicados" acha fotos, vídeos e documentos repetidos e nunca deixa apagar todas as cópias.'],
  ['winhealth', 'Manutenção', 'Saúde do Windows', /saude do windows|corromp|repar|\bsfc\b|\bdism\b|chkdsk|arquivos do windows|imagem do windows/, '"Verificação rápida" ou "completa" (não alteram nada) e, à parte, "Reparar imagem", "Reparar arquivos" ou reparo com uma ISO oficial. Exige administrador.'],
  ['apps', 'Manutenção', 'Programas', /atualizar (os )?(apps|programas|aplicativos)|winget|atualizacao de apps/, '"Buscar atualizações" e "Atualizar selecionados" (usa o winget).'],
  ['setup', 'Manutenção', 'Configurar PC', /formatar|formatacao|configurar (o )?pc|backup|depois de formatar/, '"Antes de formatar": criar o perfil e o checklist de backup. "Depois de formatar": abrir o perfil e aplicar o plano, com links oficiais de drivers.'],
  ['docs', 'Tweaks', 'botão Ver comandos de cada ajuste', /documenta|comandos? (que|do)|o que (ele )?executa/, 'cada ajuste com risco, benefício, evidência e os comandos exatos de aplicar e reverter.'],
  ['update', 'Atualizações', '', /atualiza\w* (o |do )?(app|alchemy|programa)\b|versao nova|nova versao|novidades/, 'versão instalada e publicada, "Procurar atualização", "Atualizar agora" (versão instalada pelo Setup), as novidades de cada versão e a opção de procurar ao abrir.'],
];
const where = ([, menu, tab]) => (tab ? `menu ${menu}, aba ${tab}` : `menu ${menu}`);
const MAP = 'Menu lateral: Início; IA; Diagnóstico (com o botão Corrigir para mim); Tweaks (cada ajuste tem Ver comandos); Jogos (Biblioteca, Modo Jogo, Overlay, Analisador de jogo); Desempenho (Antes e depois, Hardware); Rede e USB (Rede, USB; o avançado fica num link da Rede); Manutenção (Espaço em disco, Programas, Saúde do Windows, Configurar PC); Atualizações.';
const USAGE = /\bonde\b|como (eu )?(uso|usar|faco|faz|abro|abrir|acho|ativo|ligo)|\babas?\b|\btelas?\b|\bmenu\b|\bopc(ao|oes)\b|alchemy|\bapp\b|programa/;
const CATEGORIES = ['Desempenho', 'Rede', 'Privacidade', 'Aparência', 'Serviços', 'Limpeza'];

const matches = q => SCREENS.filter(s => s[3].test(norm(q))).slice(0, 3);

// trechos [G#] da pergunta mais recente que fala de alguma tela (a continuação usa a anterior)
function docs(questions, tweaks) {
  const out = [], q = [...questions].reverse().find(x => matches(x).length) || questions.at(-1) || '', n = norm(questions.at(-1));
  for (const s of matches(q)) out.push({ tag: `G${SCREENS.indexOf(s) + 1}`, title: `Tela ${s[2] || s[1]}`, text: `Guia do app: ${s[2] || s[1]} fica no ${where(s)}. Lá há: ${s[4]}`, go: [s[0]] });
  if (USAGE.test(n) && !out.length) out.push({ tag: 'G0', title: 'Mapa do app', text: `Guia do app. ${MAP}`, go: ['home'] });
  if (/\b(aba|tela) (de )?(tweaks?|ajustes)|categoria|tipos? de ajustes?|(quais|que) (ajustes|tweaks)|ajustes d[ae] /.test(n)) {
    const visible = tweaks.filter(t => !t.dup && t.evidence !== 'harmful' && t.evidence !== 'none');
    const asked = CATEGORIES.filter(c => n.includes(norm(c)));
    const text = asked.length
      ? asked.map(c => { const l = visible.filter(t => t.cat === c); return `Categoria ${c} (${l.length} ajustes): ${l.map(t => `#${t.id} ${t.nome}`).join('; ')}.`; }).join(' ')
      : `A aba Tweaks tem ${visible.length} ajustes à vista, em ${CATEGORIES.map(c => { const l = visible.filter(t => t.cat === c); return `${c} (${l.length}; ex.: ${l.slice(0, 3).map(t => t.nome).join(', ')})`; }).join('; ')}. Repetidos, sem efeito comprovado e não recomendados ficam ocultos. Cada ajuste mostra o risco antes de aplicar.`;
    out.push({ tag: 'G90', title: asked.length ? `Ajustes: ${asked.join(', ')}` : 'Categorias de ajustes', text, go: ['tweaks'] });
  }
  return out;
}

const TESTS = {
  net: { re: /internet|\brede\b|\bping\b|conexao|bufferbloat/, label: 'Testar a internet agora', info: 'cerca de 30 s; mede ping e a latência com download e upload, sem alterar nada (consome franquia de dados)', ask: 'Analise o resultado do teste de internet que acabei de fazer.' },
  bench: { re: /benchmark|desempenho do (meu )?(pc|computador)/, label: 'Rodar o benchmark agora', info: 'cerca de 12 s; não use o PC durante a medição', ask: 'Analise o benchmark que acabei de rodar.' },
  latency: { re: /latencia do sistema|\bdpc\b|pausas do processador|audio (picot|estal|travand)/, label: 'Medir a latência do sistema', info: '10 s; só mede', ask: 'Analise o teste de latência do sistema que acabei de fazer.' },
  stress: { re: /estresse|stress|teste (termico|de temperatura)|(temperatura|aquecimento) d[oa] (cpu|processador)/, label: 'Fazer o estresse térmico da CPU', info: '25 s com o processador em 100%; feche jogos e programas pesados', ask: 'Analise o teste térmico da CPU que acabei de fazer.' },
};
// o que não roda dentro da conversa: abre a tela certa
const SCREEN_TESTS = [
  [/diagnostic|analise completa/, { type: 'go', page: 'diag', params: { auto: true }, label: 'Fazer um diagnóstico novo', info: 'abre o Diagnóstico e começa (cerca de 30 s, não altera nada); a conversa recomeça com as medições novas' }],
  [/captur|\bfps\b|no jogo|do jogo/, { type: 'go', page: 'game', label: 'Abrir o Analisador de jogo', info: 'a captura é feita com o jogo aberto' }],
  [/arquivos do windows|imagem do windows|saude do windows|\bsfc\b|\bdism\b/, { type: 'go', page: 'winhealth', label: 'Abrir Saúde do Windows', info: 'a verificação não altera nada e exige administrador' }],
];
const VERB = /\b(faz|faca|fazer|roda|rode|rodar|executa|executar|execute|testa|teste|testar|mede|meca|medir|inicia|iniciar|comeca|comecar|quero)\b/;
const COMMAND = /^(ok,? |sim,? |entao,? )?((voce )?(pode|consegue) |eu )?(me |quero |queria |gostaria de )?(faz|faca|fazer|roda|rode|rodar|executa|executar|execute|testa|teste|testar|mede|meca|medir|inicia|iniciar|comeca|comecar)\b/;
const TALK = /\bcomo\b|ultim|mostr|result|analis|\bonde\b|por ?que|vale a pena|o que (e|faz|significa)|fiz\b/;

// botões que acompanham a resposta
function actions(question) {
  const n = norm(question), out = [];
  if (VERB.test(n) && !/analis|acabei|result|ultim|mostr/.test(n)) {   // comentar um resultado não é pedir outro teste
    for (const [key, t] of Object.entries(TESTS)) if (t.re.test(n)) out.push({ type: 'run', test: key, label: t.label, info: t.info, ask: t.ask });
    for (const [re, a] of SCREEN_TESTS) if (re.test(n)) out.push(a);
  }
  return out;
}

// pedido que o código responde sozinho, sem IA: "onde fica X" e "faça o teste X"
function direct(question) {
  const n = norm(question).trim();
  if (/^(e )?(onde (fica|esta|acho|encontro|vejo|ativo|ligo)|em (que|qual) (aba|tela|menu))\b/.test(n)) {
    const found = matches(question);
    if (found.length) return { text: found.map(s => `**${s[2] || s[1]}** fica no ${where(s)}. Lá há: ${s[4]}`).join('\n\n'), actions: found.map(s => ({ type: 'go', page: s[0], label: `Abrir ${s[2] || s[1]}` })) };
  }
  if (COMMAND.test(n) && !TALK.test(n)) {
    const list = actions(question);
    if (list.length) return { text: `Posso ajudar com isso. Nada começa sem o seu clique:\n${list.map(a => `- **${a.label}**: ${a.info}.`).join('\n')}`, actions: list };
  }
  return null;
}

// o que a conversa pode oferecer para fazer, sempre com Sim e Não. Quem decide é o código: o texto da IA só aponta o
// assunto. Nunca aplica com um clique ajuste de alto risco ou sem volta (só abre na aba Tweaks), e ignora os não
// recomendados e os sem efeito.
function proposals(question, answer, { tweaks, applied = {}, undoOf, actions: list = [] }) {
  const q = norm(question), a = norm(answer), out = [];
  const undo = /\b(revert|desfaz|desfac|voltar atras)/.test(q), asked = /\b(aplic|ativ|lig[ao]|revert|desfaz|desfac)/.test(q);
  const ids = [...new Set([...`${asked ? question : ''}\n${answer}`.matchAll(/(?:#|\bajuste |\btweak )\s?(\d{1,3})\b/gi)].map(m => m[1].padStart(2, '0')))];
  for (const id of ids) {
    const t = tweaks.find(x => x.id === id); if (!t) continue;
    if (applied[id]) { if (undo && undoOf(t) !== 'none') out.push({ kind: 'revert', id }); }
    else if (!undo && !['harmful', 'none'].includes(t.evidence)) out.push({ kind: ['ALTO RISCO', 'EXPERIMENTAL'].includes(t.risk) || undoOf(t) === 'none' ? 'view' : 'apply', id });
  }
  out.splice(2);
  const test = k => ({ kind: 'test', test: k, label: TESTS[k].label, info: TESTS[k].info, ask: TESTS[k].ask });
  for (const x of list) if (x.type === 'run') out.push(test(x.test)); else if (x.type === 'go' && x.page === 'diag') out.push({ kind: 'diag' });
  // a IA sugeriu medir de novo na resposta
  const SUGGEST = '(fazer|faca|fizer|rodar|rode|realizar|realize|refazer|repetir)( um| o| outro| novo)?( novo)? ';
  const has = re => new RegExp(SUGGEST + re).test(a);
  const add = x => { if (!out.some(o => o.kind === x.kind && o.test === x.test)) out.push(x); };
  if (has('diagnostico')) add({ kind: 'diag' });
  if (has('(teste de (internet|rede|bufferbloat|ping))')) add(test('net'));
  if (has('benchmark')) add(test('bench'));
  return out.slice(0, 3);
}

module.exports = { SCREENS, MAP, docs, actions, direct, TESTS, proposals };
