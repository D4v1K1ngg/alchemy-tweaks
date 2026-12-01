## 33
FAZ: define nas preferências gráficas do usuário o "modo de apresentação moderno" para jogos em janela (SwapEffectUpgradeEnable=1) e GPU de alto desempenho (GpuPreference=2), e grava duas chaves de cache de shaders da NVIDIA.
BOM: jogos DirectX 10/11 em janela podem ganhar menor latência; em notebooks com duas placas, programas tendem a usar a dedicada.
MAL: em notebook gasta mais bateria; sobrescreve preferências globais de vídeo que existiam; as chaves de cache da NVIDIA não são um controle documentado e não aumentam o cache de forma garantida, apesar do nome. Pode atrapalhar se combinado com ajustes de MPO, HAGS ou DWM.
PARA QUEM: testar sozinho. Para só o modo em janela, o #141 é mais seguro.

## 34
FAZ: para e desativa o serviço de indexação (Windows Search) e grava políticas que desligam a Cortana e a busca na web.
BOM: acaba com a atividade de indexação no disco e na CPU.
MAL: a busca do menu Iniciar e do Explorador fica lenta e incompleta; Outlook e outros programas que usam o índice perdem a busca. Em SSD o ganho é mínimo.
PARA QUEM: quem quase não usa a busca e tem HD sofrendo com indexação.

## 35
FAZ: política que desliga os Widgets (notícias e clima) do Windows 11 e encerra o processo.
BOM: menos um processo com navegador embutido consumindo memória e rede.
MAL: você perde o painel de widgets.
PARA QUEM: quem não usa widgets. Só Windows 11.

## 36
FAZ: grava políticas que desligam o Copilot do Windows para o usuário e para a máquina.
BOM: remove o botão e o recurso, com um pouco menos de memória usada.
MAL: perde o assistente integrado; em versões mais novas do Windows, o Copilot é um app separado e a política pode não removê-lo.
PARA QUEM: quem não usa.

## 37
FAZ: alinha a barra de tarefas à esquerda e esconde a caixa de pesquisa, o botão de visão de tarefas e o chat.
BOM: barra mais limpa, no estilo antigo.
MAL: atalhos visíveis somem (as funções continuam por teclado). Nenhum efeito em desempenho.
PARA QUEM: preferência pessoal. Windows 11.

## 38
FAZ: em cada placa de rede ligada, grava TcpAckFrequency=1 e TCPNoDelay=1, fazendo o TCP confirmar cada pacote e não juntar pacotes pequenos (desliga o algoritmo de Nagle).
BOM: pode reduzir o atraso em jogos antigos ou específicos que usam TCP.
MAL: a maioria dos jogos online usa UDP, e neles nada muda; gera mais pacotes, o que pode reduzir a velocidade de transferências e sobrecarregar conexões fracas. Se trocar de placa de rede, precisa reaplicar.
PARA QUEM: só para jogos que comprovadamente usam TCP, medindo o ping antes e depois.

## 39
FAZ: grava NetworkThrottlingIndex=FFFFFFFF, removendo o limite de pacotes processados enquanto há reprodução multimídia.
BOM: nenhum ganho confiável em jogos no Windows atual.
MAL: processar rede sem limite pode aumentar interrupções e causar estalos de áudio em redes muito rápidas.
PARA QUEM: ninguém, salvo transferências acima de gigabit com mídia aberta, após medir.

## 40
FAZ: política de telemetria no mínimo, ID de publicidade desligado, histórico de atividades sem envio e acesso à localização negado para o usuário.
BOM: o Windows coleta e envia menos dados sobre você.
MAL: mapas, clima, "Localizar meu dispositivo", fuso automático e apps que pedem localização deixam de funcionar; em edições Home o nível mínimo de telemetria é limitado pelo próprio Windows.
PARA QUEM: quem prioriza privacidade e não usa localização.

## 41
FAZ: grava a política de telemetria zero e para e desativa o serviço DiagTrack (Experiências do Usuário Conectado e Telemetria).
BOM: menos envio de dados e menos atividade em segundo plano.
MAL: o Programa Windows Insider, algumas ferramentas de suporte e relatórios de diagnóstico deixam de funcionar; atualizações podem reativar o serviço. Não muda FPS.
PARA QUEM: privacidade.

## 42
FAZ: cria e ativa o plano de energia "Alto desempenho".
BOM: o processador evita baixar muito a frequência, com resposta mais imediata em desktops.
MAL: mais consumo, calor e ruído; em notebook, bateria bem menor. Em CPUs modernas o plano Equilibrado costuma entregar o mesmo FPS.
PARA QUEM: desktop; desnecessário se o plano atual já for de alto desempenho.

## 43
FAZ: desliga a gravação em segundo plano do Xbox Game Bar (mesmo efeito de parte do #09).
BOM: menos uso de GPU e disco enquanto joga.
MAL: perde a captura pelo Windows+G.
PARA QUEM: é repetido: prefira o #09.

## 44
FAZ: grava Win32PrioritySeparation=38, igual ao #07.
BOM: vantagem pequena ao programa em foco.
MAL: tarefas de fundo mais lentas; repetido, aplicar os dois não soma.
PARA QUEM: use o #07, se for o caso.

## 45
FAZ: para e desativa os serviços do Xbox: autenticação (XblAuthManager), salvamento na nuvem (XblGameSave), rede (XboxNetApiSvc) e acessórios (XboxGipSvc).
BOM: quatro serviços a menos em segundo plano (ganho de recursos desprezível, pois ficam parados quando não usados).
MAL: quebra Game Pass, jogos da Microsoft Store, login Xbox, saves na nuvem (risco de perder progresso sincronizado) e controles ou acessórios Xbox sem fio. Jogos como Forza dependem disso.
PARA QUEM: só quem nunca usa nada da Microsoft/Xbox. Evitar se tiver jogos que pedem login Xbox.

## 46
FAZ: via netsh, autotuning normal e "TCP chimney" ligado, recurso retirado do Windows.
BOM: nenhum ganho comprovado.
MAL: onde ainda existir, pode causar instabilidade de rede.
PARA QUEM: ninguém; repetido do #17.

## 47
FAZ: grava VisualFXSetting=2, a opção "ajustar para obter melhor desempenho".
BOM: menos animações; pode ajudar em PCs muito fracos ou com vídeo integrado antigo.
MAL: a interface fica com aparência pobre (fontes e janelas sem suavização em alguns casos). Em PC atual não há ganho perceptível; pode exigir sair da conta.
PARA QUEM: máquinas fracas.

## 48
FAZ: grava DisablePagingExecutive=1, igual ao #16.
BOM: nenhum comprovado.
MAL: ocupa RAM sem ganho; repetido.
PARA QUEM: ninguém.

## 49
FAZ: desliga a câmera e a apresentação de slides na tela de bloqueio.
BOM: ninguém abre a câmera sem desbloquear o PC; fotos suas não aparecem na tela bloqueada.
MAL: perde esses atalhos.
PARA QUEM: privacidade, qualquer PC.

## 50
FAZ: desliga o "Content Delivery Manager" (sugestões, apps promovidos e instalação silenciosa) e os recursos de consumidor na nuvem.
BOM: o Windows para de instalar jogos e apps que você não pediu e de mostrar propagandas no Iniciar e nas configurações.
MAL: some o conteúdo sugerido, como o "Destaque do Windows" na tela de bloqueio.
PARA QUEM: praticamente qualquer pessoa.

## 51
FAZ: desliga o identificador de publicidade, a política ligada à conta Microsoft para anúncios e os avisos de provedores de sincronização no Explorador.
BOM: anúncios menos personalizados e menos propaganda do OneDrive no Explorador.
MAL: pode ocultar avisos úteis de sincronização.
PARA QUEM: privacidade.

## 52
FAZ: desliga o feed e o envio do histórico de atividades e a opção de atividade em segundo plano da busca.
BOM: o Windows não guarda nem envia o que você abriu para sua conta.
MAL: recursos que continuam atividades entre aparelhos deixam de funcionar.
PARA QUEM: privacidade.

## 53
FAZ: desliga pedidos de opinião, limita a telemetria, e impede o início dos registradores de diagnóstico Diagtrack-Listener e SQMLogger; também nega o envio da lista de idiomas a sites.
BOM: menos coleta e menos pop-ups de pesquisa.
MAL: menos informação disponível quando for preciso investigar um problema do Windows.
PARA QUEM: privacidade, ciente da limitação no suporte.

## 54
FAZ: políticas que tiram o acesso à tela do Windows Update e ao botão de pausar.
BOM: nenhum para o desempenho.
MAL: você deixa de conseguir pausar ou conferir atualizações; NÃO impede reinicializações forçadas, ao contrário do que o nome antigo sugeria. Dá falsa sensação de controle.
PARA QUEM: ninguém. NÃO RECOMENDADO.

## 55
FAZ: política para a Microsoft Store não baixar atualizações de apps sozinha.
BOM: nada baixa no meio do jogo.
MAL: apps da Store ficam desatualizados, com falhas e brechas corrigidas só quando você atualizar à mão.
PARA QUEM: quem lembra de atualizar manualmente.

## 56
FAZ: desliga o teste de conectividade do Windows (NCSI).
BOM: o PC deixa de consultar servidores da Microsoft para saber se há internet.
MAL: o ícone pode dizer "sem internet" mesmo conectado, apps que confiam nisso se recusam a conectar e a tela de login de Wi-Fi de hotel não abre sozinha.
PARA QUEM: quase ninguém.

## 57
FAZ: combinação do #41 com a política que desliga a Cortana.
BOM: privacidade.
MAL: os mesmos do #41, mais a perda da Cortana; repetido.
PARA QUEM: use o #41.

## 58
FAZ: desativa os quatro serviços do Xbox e grava Win32PrioritySeparation=38 e SystemResponsiveness=0.
BOM: junta ajustes de prioridade que podem favorecer o jogo em foco.
MAL: carrega todos os problemas do #45 (Game Pass, saves na nuvem, controles Xbox) e do #10; mudar tudo junto impede saber o que ajudou ou quebrou.
PARA QUEM: evitar o pacote; aplicar itens separados e medir.

## 59
FAZ: remove do usuário os apps Notícias, Obter Ajuda, Dicas e Xbox (app antigo).
BOM: libera um pouco de espaço e tira apps pouco usados.
MAL: não dá para desfazer pelo Alchemy; é preciso reinstalar pela Store. Recursos ligados ao app Xbox podem deixar de funcionar.
PARA QUEM: quem tem certeza de que não usa nenhum deles.

## 60
FAZ: remove e desprovisiona (para novos usuários) uma lista grande: apps Zune (Música/Filmes), Ajuda, Dicas, Office Hub, Visualizador 3D, Pessoas, Skype, Paciência, Alarmes, Hub de Feedback, Mapas, Vincular ao Celular, Clima, Notícias, Gravador de Som, Paint e Ferramenta de Captura.
BOM: menos apps instalados.
MAL: remove ferramentas que muita gente usa (Paint, Captura de Tela, Gravador, Alarmes, Media Player); sem desfazer pelo app, e o desprovisionamento afeta contas novas. Ganho de desempenho nulo.
PARA QUEM: quase ninguém; prefira remover um a um na Limpeza.

## 61
FAZ: desliga a gravação do Game DVR e configura o perfil "Games" do MMCSS (prioridade de GPU, prioridade, categoria, prioridade de disco e não tarefa de fundo), sem mexer no HAGS. Guarda os valores anteriores.
BOM: junta o útil do #09 com o #01 e #29, com volta exata ao que era.
MAL: perde a gravação do Windows; o ganho do MMCSS é pequeno e depende do jogo; várias mudanças de uma vez.
PARA QUEM: desktop gamer que não grava pelo Windows, medindo jogo a jogo.

## 62
FAZ: desliga todas as notificações do tipo balão (ToastEnabled=0).
BOM: nada interrompe o jogo ou o trabalho.
MAL: você deixa de ver avisos importantes (antivírus, atualizações, mensagens, bateria). O modo "Não incomodar" resolve sem esconder tudo.
PARA QUEM: só quem entende que vai perder avisos.

## 63
FAZ: desativa tarefas agendadas de avaliação de compatibilidade, coleta do programa de experiência, diagnóstico de disco e proxy do autochk.
BOM: evita picos de disco e CPU do "Compatibility Appraiser" e reduz coleta.
MAL: atualizações de versão do Windows ficam sem dados de compatibilidade; perde parte do diagnóstico automático de disco; o Windows pode reativá-las.
PARA QUEM: quem sofre com o processo de telemetria usando disco.

## 64
FAZ: desinstala o app Cortana para todos os usuários e grava a política que a desliga.
BOM: remove um app pouco usado.
MAL: reversão pode exigir reinstalação pela Store; em versões novas a Cortana já foi aposentada.
PARA QUEM: irrelevante em Windows atual.

## 65
FAZ: encerra e desinstala o OneDrive.
BOM: acaba a sincronização em segundo plano e os avisos do OneDrive.
MAL: pastas que só existem na nuvem deixam de estar acessíveis no PC; backup automático de Área de Trabalho e Documentos para. Arquivos podem parecer "sumidos". Sem desfazer pelo app. Antes, baixe tudo e desative o backup.
PARA QUEM: quem não usa OneDrive e já conferiu os arquivos.

## 66
FAZ: para e desativa dezenas de serviços: telemetria, mapas, localização, biometria, fax, telefone, relatórios de erro, câmeras e scanners, cartões inteligentes, sensores, compartilhamento de internet, descoberta de rede, VPN SSTP, telefonia, cofre de credenciais, carteira, diagnóstico, WebClient, proxy automático, dispositivos portáteis, notificações e Xbox.
BOM: menos serviços carregados; o ganho de FPS é praticamente nulo, pois quase todos ficam ociosos.
MAL: quebra login por digital ou rosto, scanner, celular via cabo (MTP), VPN, hotspot, notificações, Game Pass, proxy corporativo, solução de problemas e senhas salvas. É a causa típica de "algo parou de funcionar" meses depois.
PARA QUEM: ninguém em uso comum. Alto risco.
