// Base de jogos conhecidos. Cada entrada traz como reconhecer o jogo instalado, o executavel (para Modo Jogo e preferencia de GPU),
// opcoes de inicializacao seguras (so Steam; o app NAO edita o Steam: voce copia e cola) e dicas dentro do jogo.
// Regra: so entra aqui o que e conhecido e de baixo risco. Nada de "chaves magicas": o que mede ganho fica no Laboratorio A/B.
const KINDS = {
  shooter: { label: 'FPS competitivo', tweaks: ['140', '141', '143', '144', '146'], tips: [
    'Use tela cheia (ou "tela cheia exclusiva" se existir) e deixe o V-Sync desligado; use G-SYNC/FreeSync com limite de FPS 3 abaixo da taxa do monitor se quiser evitar tearing.',
    'Se a placa for NVIDIA e o jogo tiver NVIDIA Reflex, ative em "Ligado" (ou "Ligado + Boost"): reduz a latência sem custo de FPS.',
    'Abaixe sombras, efeitos e pós-processamento antes de resolução: em jogo competitivo a taxa de quadros estável vale mais que o visual.',
    'Mantenha o driver de vídeo atualizado e limpe o cache de shaders do jogo se surgirem travadinhas depois de uma atualização.',
  ] },
  battleRoyale: { label: 'Battle royale', tweaks: ['140', '141', '143', '144', '146'], tips: [
    'Mapas grandes pesam na memória e no disco: instale o jogo em um SSD e feche navegadores durante a partida (o Modo Jogo faz isso por você).',
    'Reduza distância de visão e sombras primeiro; textura alta costuma custar pouco se houver VRAM livre.',
    'Se houver travadinhas ao pousar ou ao entrar em combate, teste o jogo em tela cheia e meça no Analisador de jogo se o gargalo é CPU ou GPU.',
  ] },
  aaa: { label: 'Jogo solo / AAA', tweaks: ['140', '141', '143'], tips: [
    'Ative DLSS/FSR em "Qualidade" antes de baixar resolução ou textura: costuma dar o melhor ganho com perda visual mínima.',
    'Deixe o V-Sync (ou G-SYNC/FreeSync) ligado: em jogo solo estabilidade e ausência de tearing importam mais que latência mínima.',
    'Compile os shaders antes de jogar (se o jogo oferecer) e mantenha o jogo em SSD para evitar travadas de carregamento.',
  ] },
  generic: { label: 'Jogo', tweaks: ['140', '141', '143'], tips: [
    'Meça antes de ajustar: capture o jogo no Analisador de jogo para saber se o limite é CPU, GPU ou o teto de FPS.',
    'Mantenha o driver de vídeo atualizado e o jogo em SSD.',
  ] },
};

// steam: appid; epic: nomes (AppName ou DisplayName, minusculos); riot: produto; exe: nome do executavel do jogo
const GAMES = [
  { id: 'cs2', name: 'Counter-Strike 2', kind: 'shooter', steam: '730', exe: 'cs2.exe', launch: '-novid -nojoy', launchNote: '-novid pula a abertura e -nojoy deixa de carregar suporte a controle. Ambos são seguros.', tips: ['No vídeo, deixe "Modo de exibição" em Tela cheia e "Sincronização vertical" desligada; Reflex em "Ligado + Boost" em placas NVIDIA.', 'Use o console (+fps_max 0) apenas para medir o máximo; para jogar, limite o FPS um pouco acima da taxa do monitor.'] },
  { id: 'dota2', name: 'Dota 2', kind: 'shooter', steam: '570', exe: 'dota2.exe', launch: '-novid', launchNote: 'Pula o vídeo de abertura.', tips: ['Em "Vídeo avançado", Vulkan costuma render mais em CPUs fracas; DirectX 11 é o mais estável. Teste os dois e meça.'] },
  { id: 'apex', name: 'Apex Legends', kind: 'battleRoyale', steam: '1172470', epic: ['apex legends'], exe: 'r5apex.exe', launch: '-novid +fps_max unlimited', launchNote: '-novid pula a abertura; fps_max unlimited tira o limite padrão de 144 FPS.', tips: ['Se a taxa oscilar, limite o FPS em um valor que o PC sustenta: um limite estável é mais agradável que um FPS alto e variável.'] },
  { id: 'pubg', name: 'PUBG: BATTLEGROUNDS', kind: 'battleRoyale', steam: '578080', exe: 'tslgame.exe', launch: '', tips: ['Instale em SSD: o jogo carrega muitos arquivos grandes.', 'Em Configurações > Gráficos, deixe "Pós-processamento" e "Sombras" em Baixo e mantenha "Textura" em Médio ou Alto se houver VRAM.'] },
  { id: 'r6', name: 'Rainbow Six Siege', kind: 'shooter', steam: '359550', exe: 'rainbowsix.exe', launch: '', tips: ['Prefira o modo Vulkan se o seu driver for recente; é o que costuma travar menos em CPUs de 8 núcleos ou mais.'] },
  { id: 'valorant', name: 'VALORANT', kind: 'shooter', riot: 'valorant', exe: 'VALORANT-Win64-Shipping.exe', launch: null, tips: ['Em Vídeo > Geral: "Renderização multithread" ligada, V-Sync desligado e "Limitar FPS" desligado (ou um pouco acima da taxa do monitor).', 'Em Qualidade gráfica deixe tudo em Baixo e anti-aliasing em "Nenhum" ou MSAA 1x; NVIDIA Reflex em "Ligado + Boost".'] },
  { id: 'fortnite', name: 'Fortnite', kind: 'battleRoyale', epic: ['fortnite'], exe: 'FortniteClient-Win64-Shipping.exe', launch: null, tips: ['O "Modo Desempenho" (Performance mode) do jogo dá o maior ganho de FPS em PCs modestos; em PCs fortes use DirectX 11 ou 12 com sombras e efeitos baixos.', 'Recompile os shaders (Configurações > Vídeo) depois de trocar de driver de vídeo.'] },
  { id: 'gta5', name: 'Grand Theft Auto V', kind: 'aaa', steam: '271590', epic: ['gta v', 'grand theft auto v'], exe: 'GTA5.exe', launch: '', tips: ['Mantenha "Distância de visão" e "Densidade de população" em valores médios: pesam muito na CPU.', 'Use "DirectX 11" e teste a opção "Desabilitar V-Sync" só se tiver FreeSync/G-SYNC.'] },
  { id: 'rocketleague', name: 'Rocket League', kind: 'shooter', steam: '252950', epic: ['rocket league', 'sugar'], exe: 'RocketLeague.exe', launch: '', tips: ['Desligue "Desfoque de movimento" e use limite de FPS igual à taxa do monitor; a física roda a 120 Hz independentemente do FPS.'] },
  { id: 'eldenring', name: 'Elden Ring', kind: 'aaa', steam: '1245620', exe: 'eldenring.exe', launch: '', tips: ['O jogo trava a 60 FPS por design; ative o V-Sync e foque em estabilidade (sombras e qualidade de efeitos em Alto/Médio).'] },
  { id: 'cyberpunk', name: 'Cyberpunk 2077', kind: 'aaa', steam: '1091500', epic: ['cyberpunk 2077'], exe: 'Cyberpunk2077.exe', launch: '', tips: ['Ative DLSS/FSR em "Qualidade" e use "Ray tracing" só se a taxa de quadros continuar acima de 60 FPS.', 'As sombras de nuvens e a qualidade de reflexos são os ajustes que mais custam sem mudar muito a imagem.'] },
  { id: 'helldivers2', name: 'Helldivers 2', kind: 'aaa', steam: '553850', exe: 'helldivers2.exe', launch: '', tips: ['Mantenha o jogo em SSD e reduza a qualidade de sombras e de pós-processamento se houver quedas durante a ação.'] },
  { id: 'rust', name: 'Rust', kind: 'battleRoyale', steam: '252490', exe: 'RustClient.exe', launch: '-high', launchNote: '-high sobe a prioridade do processo. O Modo Jogo do Alchemy já faz isso quando o jogo abre: use um ou outro.', tips: ['Reduza "Distância de renderização de sombras" e "Qualidade da grama": são os maiores consumidores de FPS.'] },
  { id: 'warframe', name: 'Warframe', kind: 'aaa', steam: '230410', exe: 'Warframe.x64.exe', launch: '', tips: ['Em Configurações > Gráficos, "Taxa de quadros" travada na taxa do monitor evita aquecimento desnecessário.'] },
  { id: 'marvelrivals', name: 'Marvel Rivals', kind: 'shooter', steam: '2767030', exe: 'Marvel-Win64-Shipping.exe', launch: '', tips: ['Ative o NVIDIA Reflex, reduza efeitos e sombras e deixe a "Escala de renderização" em 100% com DLSS/FSR em Qualidade se precisar de FPS.'] },
  { id: 'overwatch', name: 'Overwatch 2', kind: 'shooter', steam: '2357570', exe: 'Overwatch.exe', launch: '', tips: ['Use "Tela cheia" com Reflex ligado e limite de FPS um pouco acima da taxa do monitor; reduza "Qualidade de sombras" e "Qualidade de efeitos" primeiro.'] },
  { id: 'sonsforest', name: 'Sons Of The Forest', kind: 'aaa', steam: '1326470', exe: 'SonsOfTheForest.exe', launch: '', tips: ['Se faltar FPS, use DLSS (placas RTX) ou FSR em Qualidade e reduza distância de visão, sombras e sombras de contato antes das texturas.'] },
  { id: 'forzah5', name: 'Forza Horizon 5', kind: 'aaa', steam: '1551360', exe: 'ForzaHorizon5.exe', launch: '', tips: ['Use o benchmark do próprio jogo, nas opções de vídeo, depois de cada mudança: ele mede sempre a mesma cena.', 'Se o limite for o processador, reduza primeiro a qualidade de geometria e de textura do ambiente.'] },
  { id: 'bodycam', name: 'Bodycam', kind: 'shooter', steam: '2406770', exe: 'Bodycam-Win64-Shipping.exe', launch: '', tips: ['Use DLSS, FSR ou XeSS em Qualidade e desligue o desfoque de movimento.', 'Comece com a geração de quadros desligada: ela aumenta o número de FPS, mas não deixa o comando mais rápido.'] },
  { id: 'nsuns4', name: 'NARUTO SHIPPUDEN: Ultimate Ninja STORM 4', kind: 'generic', steam: '349040', exe: 'NSUNS4.exe', launch: '', tips: ['O jogo vai até 60 FPS, e há relatos de câmera lenta quando o PC não sustenta essa taxa: nesse caso reduza a resolução ou o antialiasing.'] },
  { id: 'l4d2', name: 'Left 4 Dead 2', kind: 'generic', steam: '550', exe: 'left4dead2.exe', launch: '', tips: ['Nas opções de vídeo avançadas, teste a renderização multinúcleo ligada e desligada e fique com a que ficar mais lisa no seu PC.'] },
];

module.exports = { KINDS, GAMES };
