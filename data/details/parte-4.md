## 109
FAZ: apaga os registros de eventos de Aplicativo, Sistema e Segurança.
BOM: libera pouquíssimo espaço.
MAL: apaga o histórico de segurança (logins, alterações) e de falhas, sem volta; é o que um invasor faria para esconder rastros.
PARA QUEM: NÃO RECOMENDADO.

## 110
FAZ: grava ConsentPromptBehaviorAdmin=0: ações que pedem administrador passam sem perguntar.
BOM: menos janelas de confirmação.
MAL: qualquer programa, inclusive malicioso, ganha poder total sem aviso. Falha grave de segurança.
PARA QUEM: NÃO RECOMENDADO.

## 111
FAZ: política que desliga a localização e para e desativa o serviço lfsvc.
BOM: apps não descobrem onde você está.
MAL: mapas, clima, fuso automático, "Localizar meu dispositivo" e alguns ajustes de Wi-Fi param.
PARA QUEM: desktop de quem prioriza privacidade.

## 112
FAZ: desliga o aviso do Firewall quando um programa é bloqueado ao tentar receber conexões.
BOM: menos pop-ups. O firewall continua ativo.
MAL: um jogo ou programa pode ser bloqueado sem você saber por que o multiplayer não funciona; a regra terá de ser criada à mão.
PARA QUEM: quem entende as regras do firewall.

## 113
FAZ: para e desativa os serviços de diagnóstico do Windows (WdiSystemHost e WdiServiceHost).
BOM: economia insignificante.
MAL: os solucionadores de problemas e diagnósticos de rede e desempenho deixam de funcionar.
PARA QUEM: quase ninguém.

## 114
FAZ: devolve ao Windows o controle do arquivo de paginação (tamanho automático). Vale depois de reiniciar.
BOM: evita jogos e programas fechando por falta de memória virtual quando o tamanho manual é pequeno ou foi desligado, e permite despejos de falha.
MAL: o arquivo pode mudar de tamanho sozinho e ocupar alguns gigabytes. Quem tem um tamanho manual folgado não ganha desempenho com a troca.
PARA QUEM: quem tinha o arquivo desligado ou pequeno demais. É o padrão do Windows.

## 115
FAZ: grava DisableCache=1 no cache de compatibilidade de aplicativos.
BOM: nenhum comprovado.
MAL: pode atrapalhar a compatibilidade com programas antigos.
PARA QUEM: ninguém.

## 116
FAZ: grava ClearPageFileAtShutdown=0, o padrão do Windows.
BOM: desligamento rápido, caso alguém tivesse ligado a limpeza.
MAL: o conteúdo do arquivo de paginação permanece no disco; irrelevante sem exigência de sigilo. Na maioria dos PCs não muda nada.
PARA QUEM: quem tem desligamento muito lento por causa dessa opção.

## 117
FAZ: desliga o rastreio de programas usados para a lista "mais usados" do Iniciar.
BOM: privacidade local.
MAL: o Iniciar deixa de sugerir seus programas frequentes.
PARA QUEM: preferência.

## 118
FAZ: para o serviço de cache de fontes, apaga o cache e inicia de novo.
BOM: corrige fontes embaralhadas ou ausentes.
MAL: a primeira abertura de programas pode demorar um pouco; sem efeito em desempenho.
PARA QUEM: só com problema de fontes.

## 119
FAZ: para e desativa o serviço de notificações push (WpnService).
BOM: nada chega de surpresa.
MAL: notificações de apps, e-mail e alguns recursos do Windows param; a tela de notificações das configurações pode falhar.
PARA QUEM: raramente; prefira o "Não incomodar".

## 120
FAZ: desativa a tarefa de manutenção regular do Agendador.
BOM: evita atividade em horário de uso.
MAL: otimização de disco, verificações e limpezas automáticas deixam de rodar; o PC se degrada com o tempo.
PARA QUEM: não vale; ajuste o horário da manutenção.

## 121
FAZ: política que impede o OneDrive de sincronizar.
BOM: sem sincronização consumindo rede e disco.
MAL: arquivos deixam de ter cópia na nuvem e os que estão só na nuvem ficam inacessíveis; risco de achar que há backup quando não há.
PARA QUEM: quem não usa OneDrive.

## 122
FAZ: Store sem atualização automática de apps.
BOM: sem downloads no meio do jogo.
MAL: apps desatualizados; repetido do #55.
PARA QUEM: use o #55.

## 123
FAZ: bloqueia apps da Store em segundo plano.
BOM: pequena economia.
MAL: sem notificações e sincronização desses apps; repetido do #05.
PARA QUEM: use o #05.

## 124
FAZ: política que remove a Central de Notificações.
BOM: interface mais enxuta.
MAL: você não consegue rever avisos nem usar os atalhos rápidos daquele painel; no Windows 11 pode afetar calendário e ajustes rápidos.
PARA QUEM: raramente.

## 125
FAZ: desliga o histórico de atividades e o envio.
BOM: privacidade.
MAL: perde continuidade entre aparelhos; repetido do #52.
PARA QUEM: use o #52.

## 126
FAZ: política para não publicar atividades.
BOM: privacidade.
MAL: sem Linha do Tempo; repetido do #40.
PARA QUEM: opcional.

## 127
FAZ: impede a instalação silenciosa de apps pré-instalados.
BOM: menos apps indesejados.
MAL: quase nada; repetido do #50.
PARA QUEM: use o #50.

## 128
FAZ: desliga o ID de publicidade e a localização por política.
BOM: privacidade.
MAL: quebra apps com localização; repetido do #40.
PARA QUEM: ver #40.

## 129
FAZ: desliga os recursos de consumidor (conteúdo promocional).
BOM: sem propagandas e instalações sugeridas.
MAL: quase nada; repetido do #50.
PARA QUEM: use o #50.

## 130
FAZ: esconde Chat, Widgets e a caixa de pesquisa da barra de tarefas.
BOM: barra limpa.
MAL: atalhos visíveis somem. Só aparência.
PARA QUEM: preferência.

## 131
FAZ: desliga sugestões no menu Iniciar.
BOM: Iniciar sem propaganda.
MAL: nada relevante; repetido do #50.
PARA QUEM: use o #50.

## 132
FAZ: o Explorador abre em "Este Computador" e mostra extensões de arquivo.
BOM: ver a extensão ajuda a reconhecer arquivos falsos como "foto.jpg.exe".
MAL: renomear arquivos exige cuidado para não apagar a extensão.
PARA QUEM: recomendável para quase todos.

## 133
FAZ: esconde arquivos recentes e pastas frequentes no Explorador.
BOM: privacidade em PC compartilhado.
MAL: você perde o acesso rápido ao que abriu.
PARA QUEM: preferência.

## 134
FAZ: grava DisableHWAcceleration=0, mantendo a aceleração por hardware em apps WPF (o padrão).
BOM: corrige quem tinha a aceleração desligada.
MAL: com driver problemático, artefatos em programas WPF. Na maioria dos PCs não muda nada.
PARA QUEM: só se a aceleração tiver sido desligada.

## 135
FAZ: desliga a transparência do Windows.
BOM: leve alívio em vídeo integrado fraco.
MAL: só estética; sem ganho em PC com placa dedicada.
PARA QUEM: PCs fracos ou preferência.

## 136
FAZ: desliga animações de janelas e da barra.
BOM: sensação de resposta mais imediata.
MAL: transições bruscas; sem ganho de FPS. Vale após sair da conta.
PARA QUEM: preferência.

## 137
FAZ: desliga sombras de ícones e grava uma máscara fixa de preferências visuais.
BOM: interface mais simples.
MAL: a máscara sobrescreve várias preferências visuais de uma vez, não só sombras. Sem ganho perceptível.
PARA QUEM: preferência.

## 138
FAZ: "melhor desempenho" nos efeitos visuais.
BOM: menos efeitos em PC fraco.
MAL: aparência pobre; repetido do #47.
PARA QUEM: use o #47.

## 139
FAZ: muda o esquema de sons para "nenhum".
BOM: silêncio nos eventos do sistema.
MAL: você deixa de ouvir avisos (erro, dispositivo conectado, bateria). Sem ganho de desempenho.
PARA QUEM: preferência.

## 140
FAZ: liga o Modo de Jogo do Windows (AutoGameModeEnabled e AllowAutoGameMode), guardando o valor anterior.
BOM: durante o jogo o Windows prioriza o jogo e evita instalar drivers e reiniciar; ajuda na consistência. Recurso oficial.
MAL: em casos raros um programa de gravação ou transmissão perde prioridade; se notar, desligue.
PARA QUEM: praticamente todo PC de jogos. Normalmente já vem ligado.

## 141
FAZ: acrescenta SwapEffectUpgradeEnable=1 às preferências gráficas sem apagar as outras: jogos DirectX 10/11 em janela ou sem borda usam o modo de apresentação moderno (flip).
BOM: menos latência em janela e permite VRR e recursos como Auto HDR nesses jogos.
MAL: alguns jogos antigos podem mostrar artefatos em janela; reverter resolve.
PARA QUEM: quem joga em janela ou sem borda no Windows 11.

## 142
FAZ: desliga a Integridade de Memória (HVCI) e a segurança baseada em virtualização (VBS). Exige reiniciar.
BOM: pode recuperar alguns por cento de desempenho em jogos limitados pela CPU, mais em processadores antigos.
MAL: remove uma proteção importante contra drivers maliciosos e invasões ao núcleo; alguns jogos com anti-cheat exigem VBS; recursos como isolamento de credenciais e subsistemas virtuais podem mudar. Alto risco.
PARA QUEM: só PC dedicado a jogos, sabendo o que está abrindo mão, e medindo se houve ganho.

## 143
FAZ: política DODownloadMode=0: as atualizações vêm direto da Microsoft e o PC não envia partes delas a outros PCs.
BOM: não usa seu upload em segundo plano, o que evita atraso em jogos online.
MAL: em casa com vários PCs, cada um baixa tudo da internet.
PARA QUEM: quase qualquer PC.

## 144
FAZ: no plano de energia atual, desliga a suspensão seletiva de USB (tomada e bateria), guardando os valores.
BOM: mouse, teclado, controle e áudio USB não "dormem" nem demoram a voltar.
MAL: um pouco mais de consumo, relevante em notebook na bateria. Vale para o plano atual: trocar de plano desfaz o efeito.
PARA QUEM: desktops e quem tem dispositivos USB que desconectam.

## 145
FAZ: desliga a economia de energia do barramento PCIe no plano atual.
BOM: placa de vídeo e SSD NVMe não entram em estado de baixo consumo, evitando pequenos atrasos ao voltar.
MAL: mais consumo e calor ocioso; ganho pequeno.
PARA QUEM: desktop com engasgos ligados a PCIe, medindo.

## 146
FAZ: nas placas de rede físicas ativas, desliga EEE e Green Ethernet, guardando os valores anteriores; a placa reconecta por alguns segundos.
BOM: evita microcortes e latência quando a placa entra em economia.
MAL: queda curta de conexão ao aplicar e pouco mais de consumo. Sem efeito em Wi-Fi ou se a placa não tiver a opção.
PARA QUEM: desktop no cabo.

## 147
FAZ: define 1.1.1.1 e 1.0.0.1 como DNS só do adaptador que tem a internet, guardando o DNS anterior, e limpa o cache.
BOM: resolução de nomes possivelmente mais rápida; volta exata ao que era.
MAL: nomes de rede corporativa podem parar de resolver; não muda o ping do jogo.
PARA QUEM: quem mediu o 1.1.1.1 mais rápido.

## 148
FAZ: o mesmo do #147 com 8.8.8.8 e 8.8.4.4 (Google).
BOM: alternativa estável de DNS.
MAL: mesmos cuidados do #147; suas consultas passam pelo Google.
PARA QUEM: quem mediu e preferiu esse.

## 149
FAZ: reduz os tempos de espera para encerrar programas e serviços e liga o encerramento automático ao desligar.
BOM: desligar e fechar programas travados fica mais rápido.
MAL: ao desligar, programas são fechados sem perguntar: risco real de perder trabalho não salvo; serviços lentos podem ser cortados no meio de uma gravação.
PARA QUEM: quem salva tudo antes e sofre com desligamento lento.

## 150
FAZ: zera o tempo de espera do mouse parado sobre um item.
BOM: nenhum efeito comprovado em desempenho; em alguns programas as dicas aparecem na hora.
MAL: a interface pode parecer agitada; muitos programas ignoram o valor.
PARA QUEM: preferência.

## 151
FAZ: grava DisableMultiplaneOverlay=1 nos drivers gráficos, outra forma de desligar o MPO além do #12. Exige reiniciar.
BOM: contorna piscadas e engasgos ligados a overlays.
MAL: pode aumentar o uso de GPU e a latência em vídeo e janelas.
PARA QUEM: só com o sintoma; reverter se não resolver.
