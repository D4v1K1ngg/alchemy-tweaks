// Revisão 5.4: nome que diz o que o tweak faz (conferido no código de cada um), categoria intuitiva e repetidos.
// id: [nome, descrição nova quando a antiga estava errada ou ilegível]
const NAMES = {
  '01': ['Prioridade de GPU e CPU no perfil de jogos (MMCSS)'], '02': ['Desativar SysMain (SuperFetch)'], '03': ['SysMain manual e sem Prefetch'],
  '04': ['Limite de núcleos no boot (numproc)', 'Grava ValueMax=0 no core parking e numproc no boot; apesar da intenção original, não mantém núcleos ativos'],
  '05': ['Bloquear apps em segundo plano'], '06': ['Plano Desempenho Máximo e sem Power Throttling', 'Ativa o plano de energia Desempenho Máximo e desliga a limitação de energia dos processos'],
  '07': ['Prioridade ao programa em foco', 'Muda a divisão de tempo da CPU (Win32PrioritySeparation=38 decimal, que o Regedit mostra como 26 em hexadecimal; o padrão do Windows é 2) a favor do programa em foco'], '08': ['Prioridade alta para o DWM (janelas do Windows)'], '09': ['Desativar gravação do Xbox e ligar Modo de Jogo'],
  '10': ['Menos CPU reservada ao segundo plano'], '11': ['Desativar aceleração do mouse'], '12': ['Desativar MPO (OverlayTestMode)'],
  '13': ['Ligar agendamento de GPU por hardware (HAGS)', 'Liga o HAGS (HwSchMode=2) e a preempção da GPU; requer reiniciar'],
  '14': ['Mais tolerância antes de reiniciar a GPU (TDR)', 'Aumenta para 10 s o tempo que o Windows espera uma GPU travada antes de reiniciar o driver'],
  '15': ['Cache de memória antigo (LargeSystemCache)'], '16': ['Manter o kernel na RAM'], '17': ['Recursos antigos de TCP (chimney, DCA, NetDMA)'],
  '18': ['SSD: TRIM ligado e sem registro de último acesso'], '19': ['Prioridade alta para o áudio (MMCSS)'], '20': ['Fila de quadros do DWM'],
  '21': ['Chaves de DPC do kernel'], '22': ['Chaves de timer do kernel'], '23': ['Chaves do agendador do kernel'], '24': ['Threads extras do sistema'],
  '25': ['Desativar Dynamic Tick'], '26': ['Forçar o timer da plataforma (sem HPET)'], '27': ['Desativar hibernação'],
  '28': ['Desativar proteções Spectre e Meltdown'], '29': ['Prioridade de disco no perfil de jogos (MMCSS)'], '30': ['Agrupar serviços do Windows (SvcHost)'],
  '31': ['Menus abrem mais rápido'], '32': ['Filas de entrada do mouse e do USB', 'Muda o tamanho das filas do mouse e do controlador USB; não altera o polling rate do mouse'],
  '33': ['GPU de alto desempenho e cache de shaders'], '34': ['Desativar busca indexada e Cortana'], '35': ['Desativar Widgets'], '36': ['Desativar Copilot'],
  '37': ['Barra de tarefas à esquerda e sem extras', 'Alinha o Iniciar à esquerda e oculta pesquisa, visão de tarefas e chat'],
  '38': ['Desativar Nagle na conexão ativa'], '39': ['Remover limite de rede multimídia'],
  '40': ['Privacidade: telemetria, anúncios e localização'], '41': ['Desativar telemetria (DiagTrack)'], '42': ['Plano de energia Alto Desempenho'],
  '43': ['Desativar gravação do Xbox (Game DVR)'], '44': ['Prioridade ao programa em foco'], '45': ['Desativar serviços do Xbox'], '46': ['TCP chimney (obsoleto)'],
  '47': ['Efeitos visuais no modo desempenho'], '48': ['Manter o kernel na RAM'], '49': ['Tela de bloqueio sem câmera e sem apresentação', 'Desativa a câmera e a apresentação de slides na tela de bloqueio'],
  '50': ['Sem sugestões nem apps instalados sozinhos'], '51': ['Sem ID de anúncios e avisos de sincronização'], '52': ['Sem histórico de atividades'],
  '53': ['Desativar pedidos de feedback e logs de diagnóstico'],
  '54': ['Bloquear controles do Windows Update', 'Impede pausar e usar a tela do Windows Update; não evita reinicializações forçadas'],
  '55': ['Loja sem atualizar apps sozinha'], '56': ['Desativar teste de conexão do Windows'], '57': ['Desativar telemetria e Cortana'],
  '58': ['Pacote jogos: sem Xbox e prioridade ao jogo'], '59': ['Remover apps: Notícias, Ajuda, Dicas e Xbox'],
  '60': ['Remover muitos apps (inclui Paint e Captura)'], '61': ['Pacote jogos: sem Game DVR e prioridade MMCSS'], '62': ['Desativar notificações'],
  '63': ['Desativar tarefas de telemetria'], '64': ['Remover Cortana'], '65': ['Desinstalar OneDrive'], '66': ['Desativar muitos serviços do Windows'],
  '67': ['Serviços de usuário em modo manual'], '68': ['Forçar recursos ocultos do Windows'], '69': ['Tempo ocioso dos drivers (WDF)'],
  '70': ['DNS Cloudflare em todas as conexões'], '71': ['Remover reserva de banda do QoS'], '72': ['TCP sem timestamps e com RSS'],
  '73': ['Remover limite de rede no perfil de jogos'], '74': ['Desativar Nagle em todo o sistema'], '75': ['Desativar monitor de uso de rede (NDU)'],
  '76': ['Prioridade da IRQ 8'], '77': ['Janela de recepção TCP'], '78': ['Janela de envio TCP'],
  '79': ['Mais portas de conexão TCP', 'Aumenta o número de portas e libera conexões encerradas mais cedo; não mexe em Flow Control'],
  '80': ['MTU 1500 (só se a rede suportar)'], '81': ['Desativar IPv6'], '82': ['RSS e TCPA pelo registro'], '83': ['Desativar Large Send Offload'],
  '84': ['Desativar moderação de interrupções da rede'], '85': ['Quase sem cache de DNS'],
  '86': ['Limpar temporários e Prefetch'], '87': ['Limpar cache de DNS'], '88': ['Apagar logs de Aplicativo e Sistema'],
  '89': ['Limpar todas as pastas temporárias', 'Apaga os temporários do usuário e do Windows e a pasta Prefetch'],
  '90': ['Limpar cache de miniaturas'], '91': ['Limpar cache do Windows Update'], '92': ['Limpar cache de shaders NVIDIA'], '93': ['Limpar cache de shaders AMD'],
  '94': ['Verificar arquivos do Windows (SFC)'], '95': ['Reparar imagem do Windows (DISM)'], '96': ['Limpar caches, relatórios de erro e minidumps'],
  '97': ['Limpeza em lote (apaga também os logs)'],
  '98': ['Apagar endereços do Internet Explorer', 'Só apaga o histórico de endereços digitados no Internet Explorer; não otimiza o registro'],
  '99': ['Desativar Prefetch'], '100': ['Limpar a pasta Prefetch'], '101': ['Apps de inicialização sem atraso'], '102': ['Desativar Inicialização Rápida'],
  '103': ['Update, busca e SysMain em modo manual'], '104': ['Remover Cortana'], '105': ['Remover apps do fabricante'],
  '106': ['Defender sem verificação agendada'], '107': ['Desativar busca indexada'],
  '108': ['Desativar desfragmentação e TRIM agendados', 'Desliga a tarefa do Windows que desfragmenta HDs e faz TRIM em SSDs'],
  '109': ['Apagar logs de eventos, inclusive Segurança'], '110': ['Desativar aviso de administrador (UAC)'], '111': ['Desativar localização'],
  '112': ['Silenciar avisos do Firewall'], '113': ['Desativar serviços de diagnóstico'], '114': ['Memória virtual gerenciada pelo Windows'],
  '115': ['Desativar cache de compatibilidade'], '116': ['Não apagar a memória virtual ao desligar'], '117': ['Não registrar os apps mais usados'],
  '118': ['Recriar cache de fontes'], '119': ['Desativar notificações push'], '120': ['Desativar manutenção automática'],
  '121': ['Bloquear sincronização do OneDrive'], '122': ['Loja sem atualizar apps sozinha'], '123': ['Bloquear apps em segundo plano'],
  '124': ['Desativar Central de Notificações'], '125': ['Sem histórico de atividades'], '126': ['Não publicar atividades (Linha do Tempo)'],
  '127': ['Sem apps pré-instalados automáticos'], '128': ['Privacidade: anúncios e localização'], '129': ['Sem conteúdo promocional'],
  '130': ['Barra de tarefas sem Chat, Widgets e Busca'], '131': ['Sem sugestões no menu Iniciar'],
  '132': ['Explorador em Este Computador e com extensões'], '133': ['Ocultar recentes e frequentes do Explorador'],
  '134': ['Aceleração gráfica em apps WPF'], '135': ['Desativar transparência'], '136': ['Desativar animações'], '137': ['Desativar sombras'],
  '138': ['Efeitos visuais no modo desempenho'], '139': ['Desativar sons do Windows'],
  '143': ['Não enviar atualizações a outros PCs'], '145': ['Desativar economia de energia do PCIe'], '146': ['Desativar economia de energia da placa de rede'],
  '149': ['Desligar e fechar apps mais rápido'], '150': ['Dicas do mouse instantâneas'], '151': ['Desativar MPO (driver gráfico)'],
};

const CATS = {
  'Desempenho': '01 02 03 04 06 07 08 09 10 11 12 13 14 15 16 18 19 20 21 22 23 24 25 26 28 29 30 32 33 42 43 44 48 58 61 68 69 76 99 101 115 134 140 141 142 144 145 151',
  'Rede': '17 38 39 46 56 70 71 72 73 74 75 77 78 79 80 81 82 83 84 85 143 146 147 148',
  'Privacidade': '40 41 49 50 51 52 53 57 63 106 110 111 112 117 125 126 127 128 129',
  'Aparência': '31 35 36 37 47 62 124 130 131 132 133 135 136 137 138 139 150',
  'Serviços': '05 27 34 45 54 55 59 60 64 65 66 67 102 103 104 105 107 108 113 114 116 119 120 121 122 123 149',
  'Limpeza': '86 87 88 89 90 91 92 93 94 95 96 97 98 100 109 118',
};

// repetido -> equivalente que fica visível. SAME: fazem a mesma coisa, o perfil troca um pelo outro.
const SAME = { '43': '09', '44': '07', '48': '16', '122': '55', '123': '05', '138': '47' };
const DUP = { ...SAME, '46': '17', '57': '41', '73': '39', '86': '89', '100': '89', '104': '64', '107': '34', '125': '52', '126': '40', '127': '50', '128': '40', '129': '50', '131': '50' };

// texto de risco e beneficio que prometiam o que o tweak nao faz
const TEXTS = {
  '54': { riskMsg: 'Você deixa de conseguir pausar atualizações ou usar a tela do Windows Update enquanto o tweak estiver aplicado.', benefit: 'Nenhum ganho de desempenho: só trava esses controles.' },
  '98': { riskMsg: 'Apaga o histórico de endereços do Internet Explorer; não há reversão.', benefit: 'Nenhum ganho de desempenho.' },
};

module.exports = { TEXTS, NAMES, CATS, DUP, SAME };
