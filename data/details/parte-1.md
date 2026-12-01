## 01
FAZ: grava três valores no perfil "Games" do agendador multimídia do Windows (MMCSS): prioridade de GPU 8, prioridade 6 e categoria de agendamento "High". Só valem para programas que se registram nesse perfil.
BOM: um jogo que usa o MMCSS pode ter as threads atendidas antes quando o PC está ocupado com outras coisas.
MAL: muitos jogos não usam esse perfil, e aí nada muda. Em quem usa, pode tirar tempo de gravação, chat de voz ou navegador. Ganho pequeno e difícil de medir.
PARA QUEM: testar em PC dedicado a jogo, medindo antes e depois. Não vale como primeira medida contra baixo FPS.

## 02
FAZ: para o serviço SysMain (antigo SuperFetch) e o deixa desativado. Esse serviço observa o uso e pré-carrega na RAM livre o que você costuma abrir, além de cuidar de compressão e otimizações de memória.
BOM: elimina leituras de disco e uso de CPU em segundo plano quando o serviço está se comportando mal (disco em 100% sem motivo).
MAL: programas e jogos usados com frequência podem abrir mais devagar; em HD a perda é clara. A RAM livre que ele usaria como cache não é "desperdício" recuperado: o Windows a devolve sozinho quando um programa precisa.
PARA QUEM: só para quem viu o SysMain causando disco ou CPU altos. Evitar em HD e em PCs com 8 GB ou menos.

## 03
FAZ: muda o SysMain para início manual e grava EnablePrefetcher=0, desligando o Prefetch (o Windows deixa de registrar o que cada programa lê ao abrir para antecipar essas leituras).
BOM: menos escrita e leitura de manutenção; pode ajudar a diagnosticar disco ocupado.
MAL: ligar o PC e abrir programas pode ficar mais lento, porque o Windows perde o mapa do que precisa carregar. Em SSD a diferença é pequena nos dois sentidos; em HD costuma piorar.
PARA QUEM: raramente vale. Não aplicar junto com o #02 sem motivo.

## 04
FAZ: grava ValueMax=0 na definição de "core parking" do plano de energia e executa bcdedit para numproc 0 na inicialização.
BOM: nenhum efeito comprovado. A intenção original era manter todos os núcleos acordados, mas esses valores não fazem isso.
MAL: mexe na configuração de boot e em uma definição de energia do sistema; pode confundir o controle de núcleos e atrapalhar o diagnóstico de problemas.
PARA QUEM: ninguém. Está no app só por compatibilidade com o script antigo.

## 05
FAZ: grava GlobalUserDisabled=1, impedindo que aplicativos da Microsoft Store rodem em segundo plano para o usuário atual. Programas comuns de desktop não são afetados.
BOM: economiza um pouco de memória, CPU e bateria quando há muitos apps da Store instalados.
MAL: apps da Store deixam de notificar, sincronizar e se atualizar sozinhos (e-mail, calendário, mensageiros, vínculo com o celular). Alguns podem parecer quebrados.
PARA QUEM: quem não depende de notificações de apps da Store. Evitar em PCs com pouca RAM não é necessário, mas o ganho para jogos é mínimo.

## 06
FAZ: cria e ativa o plano de energia "Desempenho Máximo" (powercfg) e grava PowerThrottlingOff=1, impedindo o Windows de reduzir a energia de processos em segundo plano.
BOM: reduz o tempo de reação do processador ao sair de baixa frequência; pode melhorar a consistência em jogos sensíveis em desktops.
MAL: processador e outros componentes gastam mais energia e esquentam mais mesmo parados; ventoinhas mais ruidosas; em notebook derruba a bateria. Em CPUs modernas o ganho de FPS costuma ser nulo ou muito pequeno, e em alguns AMD com 3D V-Cache o plano equilibrado funciona melhor.
PARA QUEM: desktop com boa refrigeração, para testar. Não em notebook na bateria.

## 07
FAZ: grava Win32PrioritySeparation=38, mudando como o Windows divide o tempo de CPU: fatias curtas e variáveis, com vantagem para o programa em primeiro plano.
BOM: o jogo em foco pode receber um pouco mais de tempo quando há programas disputando a CPU.
MAL: tarefas de fundo (gravação, transmissão, compilação, download com descompactação) ficam mais lentas. O efeito em FPS costuma ser indetectável.
PARA QUEM: quem joga sem transmitir nem renderizar ao mesmo tempo, medindo o resultado.

## 08
FAZ: usa a chave "Image File Execution Options" para o dwm.exe (o compositor de janelas) começar com prioridade de CPU alta (CpuPriorityClass=3). Vale depois de reiniciar.
BOM: em PCs com CPU sempre cheia, a área de trabalho e janelas podem engasgar menos.
MAL: o compositor passa a disputar CPU com o próprio jogo; pode causar comportamento estranho em tela cheia, sobreposições e troca de janelas.
PARA QUEM: experimental; só para testar um problema específico de fluidez no desktop.

## 09
FAZ: desliga a gravação do Xbox Game Bar (GameDVR_Enabled=0 e AppCaptureEnabled=0) e liga o Modo de Jogo automático.
BOM: acaba com a gravação em segundo plano, que consome GPU, disco e memória; ajuda em PCs modestos.
MAL: você perde a gravação de "últimos momentos" e capturas do Windows+G; quem usa esses recursos vai sentir falta. Gravadores como OBS ou o da placa de vídeo não são afetados.
PARA QUEM: quem não grava pelo Xbox Game Bar.

## 10
FAZ: grava SystemResponsiveness=0 no agendador multimídia. O padrão reserva uma parte da CPU para tarefas de baixa prioridade enquanto há áudio ou vídeo; com valor baixo essa reserva encolhe (o Windows trata valores muito baixos como o mínimo permitido).
BOM: um pouco mais de CPU disponível para o programa multimídia em primeiro plano.
MAL: downloads, antivírus, gravação e outras tarefas de fundo podem engasgar; áudio pode falhar em PC sobrecarregado. Ganho difícil de medir.
PARA QUEM: teste em PC só para jogos.

## 11
FAZ: desliga a "precisão aprimorada do ponteiro" (MouseSpeed e limiares em 0): o cursor passa a andar proporcionalmente ao movimento da mão.
BOM: movimento previsível, o que ajuda a mira em jogos que usam a configuração do Windows.
MAL: o cursor parece mais lento em movimentos rápidos no dia a dia; muda o hábito. Jogos com "entrada bruta" (raw input) já ignoram a aceleração, então neles nada muda. Não reduz atraso de forma relevante, apesar da descrição curta.
PARA QUEM: jogadores de FPS que querem consistência. Vale após sair e entrar na conta.

## 12
FAZ: grava OverlayTestMode=5 no DWM, desligando o Multiplane Overlay (o recurso que deixa a placa compor várias camadas direto para a tela).
BOM: é um remédio conhecido para piscadas, telas pretas ou engasgos ligados a driver e MPO, em especial com vários monitores de taxas diferentes.
MAL: sem o MPO, janelas voltam a passar pelo compositor: pode aumentar a latência e o uso de GPU em vídeo e jogos em janela, e atrapalhar VRR. É chave não documentada.
PARA QUEM: só quem tem o sintoma de piscar ou engasgar. Se não resolver, reverter.

## 13
FAZ: liga o agendamento de GPU acelerado por hardware (HwSchMode=2) e a preempção da GPU. Exige reiniciar e placa com driver compatível.
BOM: a própria placa passa a gerenciar sua fila de trabalho; pode reduzir um pouco a latência e é requisito para geração de quadros em várias placas NVIDIA e AMD.
MAL: em combinações específicas de driver e programas causa travadas, piscadas, falhas em captura ou travamentos. Em muitos PCs recentes já vem ligado, e aí não muda nada.
PARA QUEM: placas recentes que precisam dele (por exemplo para frame generation). Testar sozinho e reverter se surgir instabilidade.

## 14
FAZ: aumenta para 10 segundos o tempo que o Windows espera uma placa de vídeo sem resposta antes de reiniciar o driver (TdrDelay e TdrDdiDelay; o padrão do atraso principal é 2 s).
BOM: evita que cargas pesadas legítimas (render, computação, compilação de shaders) sejam confundidas com travamento.
MAL: quando a placa trava de verdade, a tela fica congelada por mais tempo; pode esconder instabilidade de overclock ou defeito.
PARA QUEM: quem vê o erro "driver parou de responder" em tarefas pesadas e já descartou overclock e temperatura.

## 15
FAZ: grava LargeSystemCache=0 e SecondLevelDataCache=0 no gerenciador de memória.
BOM: nenhum efeito comprovado no Windows 10/11; LargeSystemCache=0 já é o padrão e o outro valor era para processadores de décadas atrás.
MAL: não melhora nada e dá a falsa impressão de otimização; se alguém tinha outro valor de propósito (servidor), ele é sobrescrito.
PARA QUEM: ninguém.

## 16
FAZ: grava DisablePagingExecutive=1 (pede para o núcleo e drivers não irem para o arquivo de paginação) e ClearPageFileAtShutdown=0.
BOM: nenhum ganho mensurável em PCs atuais com RAM suficiente.
MAL: reserva RAM que o sistema administraria melhor sozinho; em PC com pouca memória pode piorar. Altera só essas duas chaves.
PARA QUEM: ninguém, salvo depuração de drivers.

## 17
FAZ: com netsh, ajusta o TCP: autotuning normal, liga "chimney", DCA e NetDMA e desliga timestamps. Várias dessas opções foram removidas do Windows moderno.
BOM: nenhum ganho comprovado em jogos; o comando de recursos removidos simplesmente falha ou é ignorado.
MAL: onde ainda é aceito, o descarregamento antigo pode causar conexões instáveis com certos drivers.
PARA QUEM: ninguém. Latência de rede em jogos depende da rota, do Wi-Fi e do bufferbloat, não dessas chaves.

## 18
FAZ: garante o TRIM ligado (o Windows avisa o SSD sobre blocos livres) e desliga o registro da data de último acesso dos arquivos no NTFS.
BOM: mantém o desempenho de escrita do SSD ao longo do tempo e evita pequenas gravações a cada leitura de arquivo.
MAL: programas raros que dependem da data de último acesso (alguns backups ou ferramentas de limpeza) deixam de tê-la. Reverter volta ao padrão do app, não necessariamente ao valor que havia.
PARA QUEM: praticamente qualquer PC com SSD.

## 19
FAZ: eleva no agendador multimídia o perfil "Audio": prioridade 6 e categoria "High".
BOM: pode reduzir estalos quando o áudio disputa CPU com um jogo pesado.
MAL: o áudio passa a interromper outras tarefas com mais força; em estúdio (DAW), transmissão ou placas USB específicas pode piorar. Se não há estalos, não há o que ganhar.
PARA QUEM: quem tem áudio picotando em jogo, depois de checar drivers.

## 20
FAZ: grava no DWM FrameLatency=2, ForceDirectDrawSync=0 e MaxQueuedPresentBuffers=1, tentando encurtar a fila de quadros do compositor.
BOM: em teoria, menos atraso em programas em janela; efeito não confiável, chaves pouco documentadas.
MAL: pode causar artefatos, engasgos, problemas ao alternar janelas ou tela piscando.
PARA QUEM: experimento isolado; reverter ao primeiro sintoma.

## 21
FAZ: zera o tempo limite e o período do vigia de DPC e força fila de DPC de profundidade 1, entre outras chaves do kernel.
BOM: nenhum benefício comprovado; várias chaves são ignoradas pelo Windows atual.
MAL: onde valem, aumentam muito o número de interrupções e podem causar travamentos, áudio picotando e piora de latência; mexer no vigia dificulta achar o driver culpado.
PARA QUEM: ninguém. Contra latência alta, atualize o driver apontado por uma medição de DPC.

## 22
FAZ: grava DistributeTimers, SerializeTimerExpiration e InterruptSteeringDisabled no kernel, além de MaximumTunnelEntries=0 no sistema de arquivos.
BOM: nenhum efeito comprovado.
MAL: pode concentrar temporizadores e interrupções de forma pior que o padrão, afetando frametime e compatibilidade; MaximumTunnelEntries=0 muda um comportamento do NTFS que alguns programas usam ao salvar arquivos.
PARA QUEM: ninguém.

## 23
FAZ: grava PriorityControl=50, QuantumLength=20 e DisableOverlappedExecution=0 sob a chave do kernel, tentando mudar o agendador.
BOM: nenhum efeito comprovado: não são chaves que o agendador atual leia.
MAL: risco sem retorno; confunde diagnósticos.
PARA QUEM: ninguém.

## 24
FAZ: pede threads de trabalho extras ao sistema (críticas e atrasadas), em número igual ao de processadores lógicos.
BOM: nenhum ganho comprovado em desktop; o Windows já ajusta essas filas sozinho.
MAL: mais threads significam mais trocas de contexto; pode afetar I/O e serviços.
PARA QUEM: ninguém em uso doméstico.

## 25
FAZ: executa bcdedit para desligar o "tick dinâmico": o relógio do sistema passa a interromper em intervalo fixo, mesmo com o PC ocioso. Exige reiniciar.
BOM: em poucos sistemas deixa o temporizador mais regular.
MAL: mais consumo e calor parado, bateria pior em notebook; pode piorar engasgos em vez de melhorar.
PARA QUEM: experimento para quem mede latência; não combinar com o #26 sem uma medição de base.

## 26
FAZ: remove "useplatformclock" da inicialização (não força o HPET) e liga "useplatformtick", usando o relógio da plataforma para o tick. Exige reiniciar.
BOM: pode ajudar quem tinha o HPET forçado por outro programa.
MAL: pode piorar FPS, frametime e resposta do sistema; efeito muda de placa-mãe para placa-mãe.
PARA QUEM: só com medição antes e depois, sozinho.

## 27
FAZ: desliga a hibernação (powercfg) e apaga o hiberfil.sys.
BOM: libera vários gigabytes no disco do sistema (proporcional à RAM) e desliga a "inicialização rápida", o que evita alguns problemas de estado acumulado.
MAL: some a opção Hibernar; sem a inicialização rápida, ligar o PC pode demorar mais, principalmente em HD. Em notebook, perde a proteção de hibernar quando a bateria acaba.
PARA QUEM: desktop com pouco espaço no disco do sistema. Evitar em notebook.

## 28
FAZ: grava FeatureSettingsOverride e máscara em 3, desligando as proteções do Windows contra Spectre variante 2 e Meltdown. Exige reiniciar.
BOM: pode recuperar algum desempenho em processadores antigos em cargas com muitas chamadas ao sistema; em CPUs recentes o ganho em jogos é praticamente nulo.
MAL: abre falhas de segurança reais: um programa ou até uma página maliciosa pode ler memória que não deveria (senhas, chaves). Alguns anti-cheats e programas exigem as proteções.
PARA QUEM: ninguém em PC com internet. NÃO RECOMENDADO.

## 29
FAZ: completa o perfil "Games" do agendador multimídia com prioridade de acesso a disco alta (SFIO Priority) e marca que não é tarefa de fundo.
BOM: jogos registrados no MMCSS podem ter leituras atendidas antes quando há outra atividade de disco.
MAL: ganho pequeno e incerto; pode atrasar gravação ou cópias em andamento.
PARA QUEM: teste de baixo risco, junto do #01 só depois de medir.

## 30
FAZ: aumenta o limite SvcHostSplitThresholdInKB para 32 GB, fazendo o Windows voltar a agrupar vários serviços no mesmo processo svchost.
BOM: menos processos na lista e economia pequena de memória.
MAL: se um serviço travar, derruba os vizinhos; fica mais difícil descobrir qual consome CPU; perde isolamento de segurança entre serviços. Não aumenta FPS.
PARA QUEM: não vale em PC com 16 GB ou mais.

## 31
FAZ: reduz o atraso para abrir submenus (MenuShowDelay=20; o padrão é 400 ms).
BOM: a interface parece mais ágil.
MAL: menus podem abrir sem querer quando o mouse passa por cima. Só sensação; não muda desempenho. Vale após sair da conta.
PARA QUEM: gosto pessoal.

## 32
FAZ: muda o tamanho da fila de dados do mouse para 100, ajusta TreatAbsoluteAsRelative e a profundidade de fila do controlador USB (xHCI). Não altera a taxa de resposta (polling) do mouse.
BOM: eventual melhora em casos raros de perda de eventos; sem ganho confiável.
MAL: fila pequena demais pode perder movimentos em mouses de 1000 Hz ou mais; mudanças no USB podem afetar outros dispositivos. Exige reiniciar.
PARA QUEM: só para testar um problema específico de entrada.
