// "Qual é o seu problema?": a parte sem efeitos. A busca por significado só ESCOLHE entre telas e ajustes do catálogo;
// todo texto mostrado vem daqui e do catálogo (nenhum texto é gerado por IA).
const SCREENS = [
  ['diag', 'Diagnóstico', 'examina o PC e aponta o que está limitando'], ['games', 'Meus jogos', 'perfil e dicas por jogo'],
  ['gamemode', 'Modo Jogo', 'prepara o PC automaticamente quando um jogo abre'], ['overlay', 'Overlay', 'mostra FPS e temperatura por cima do jogo'],
  ['game', 'Analisador de jogo', 'grava o desempenho e mostra travadas'], ['lab', 'Antes e depois', 'compara o desempenho antes e depois de um ajuste'],
  ['hardware', 'Hardware', 'temperaturas, clocks e testes da placa e do processador'], ['network', 'Rede', 'ping e latência da internet'],
  ['usb', 'USB', 'mouse, teclado e controladores USB'], ['cleanup', 'Limpeza', 'programas que iniciam com o Windows e memória'],
  ['winhealth', 'Saúde do Windows', 'verifica e repara arquivos do Windows'], ['apps', 'Apps', 'atualiza os programas instalados'],
  ['setup', 'Configurar PC', 'salva a configuração antes de formatar e restaura depois'],
];
const UNSAFE = /antivirus|defender|pirat|ativador|crack|keygen|invadir|hackear/;
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const unsafe = q => UNSAFE.test(norm(q));

// sugestoes nunca incluem repetidos, sem efeito, nao recomendados ou de alto risco
const suggestable = t => !t.dup && t.evidence !== 'harmful' && t.evidence !== 'none' && t.risk !== 'ALTO RISCO';
const docs = tweaks => [
  ...SCREENS.map(([page, title, text]) => ({ kind: 'screen', page, title, text })),
  ...tweaks.filter(suggestable).map(t => ({ kind: 'tweak', id: t.id, title: t.nome, text: t.desc })),
];
// formato de texto esperado pelo EmbeddingGemma
const docText = d => `title: ${d.title} | text: ${d.text}`;
const queryText = q => `task: search result | query: ${q}`;

const unit = v => { const n = Math.hypot(...v) || 1; return v.map(x => x / n); };
const rank = (query, vectors, list, n = 3) => list.map((d, i) => ({ ...d, score: vectors[i].reduce((a, x, k) => a + x * query[k], 0) })).sort((a, b) => b.score - a.score).slice(0, n);

// respostas dos botoes, so com o que o catalogo e o proprio codigo do ajuste garantem
function answers(t) {
  const risk = { 'BAIXO RISCO': 'Risco baixo.', MODERADO: 'Risco moderado.', EXPERIMENTAL: 'Experimental: teste sozinho e confira o resultado.', 'ALTO RISCO': 'Alto risco.' }[t.risk] || '';
  const remove = (t.remove || '').trim();
  const undo = !remove ? 'Não dá para desfazer.'
    : /Get-TweakRollbackSnapshot/.test(remove) ? 'Na aba Tweaks, selecione o ajuste e clique em Reverter: volta ao valor que estava antes de aplicar.'
      : 'Na aba Tweaks, selecione o ajuste e clique em Reverter: volta ao padrão definido pelo app, que pode não ser o valor que você tinha.';
  const restart = /reinici/i.test(`${t.desc} ${t.riskMsg}`) ? 'Sim, reinicie o PC para valer.'
    : /\bbcdedit\b/.test(t.apply || '') ? 'Sim: este ajuste muda a inicialização do Windows e só vale depois de reiniciar.'
      : 'O catálogo não informa. Se não notar efeito, reinicie o PC.';
  const fps = { none: 'Não há efeito mensurável conhecido.', small: 'O ganho costuma ser pequeno ou depende do PC e do jogo.', harmful: 'Não é recomendado: não há ganho que compense.' }[t.evidence]
    || 'Não há medição deste ajuste no seu PC.';
  return [
    ['É seguro?', `${risk} ${t.riskMsg || ''}`.trim()],
    ['Como desfaço?', undo],
    ['Preciso reiniciar?', restart],
    ['Aumenta o FPS?', `${fps} Para saber no seu PC, use Antes e depois, em Desempenho.`],
  ];
}

module.exports = { SCREENS, unsafe, suggestable, docs, docText, queryText, unit, rank, answers };
