## 67
FAZ: coloca em início manual serviços ligados a Bluetooth (áudio), sincronização, captura, área de transferência na nuvem, escolha de dispositivos, uso de dados, mensagens, índice e dados de contatos e notificações.
BOM: alguns serviços deixam de iniciar sozinhos; ganho de recursos mínimo.
MAL: fones Bluetooth, histórico da área de transferência, notificações, e-mail e calendário podem atrasar ou falhar. O app não tem como desfazer: voltar exige configurar os serviços à mão ou usar o ponto de restauração.
PARA QUEM: quase ninguém, principalmente se usa Bluetooth.

## 68
FAZ: grava três substituições internas de "Feature Management" identificadas só por números, ligando ou mudando recursos não documentados do Windows.
BOM: efeito prometido não é documentado nem verificável.
MAL: o comportamento muda de versão para versão; pode causar instabilidade ou falhas difíceis de rastrear.
PARA QUEM: ninguém sem saber exatamente o que cada número faz na sua versão.

## 69
FAZ: grava IdlePollingTimeout=1 no serviço do framework de drivers (Wdf01000).
BOM: nenhum ganho comprovado de latência.
MAL: pode afetar a economia de energia e a estabilidade de USB e outros dispositivos que usam o framework.
PARA QUEM: ninguém.

## 70
FAZ: define os servidores DNS 1.1.1.1 e 1.0.0.1 (Cloudflare) em todas as conexões ativas.
BOM: pode abrir sites mais rápido se o DNS do provedor for lento ou instável; ajuda em alguns problemas de acesso. Não reduz o ping dentro do jogo.
MAL: quebra nomes de rede local, VPN corporativa, filtros do provedor ou dos pais e telas de login de Wi-Fi. Reverter volta para o automático, perdendo um DNS fixo que você tivesse.
PARA QUEM: quem mediu e viu o DNS atual mais lento, em rede doméstica.

## 71
FAZ: grava a política NonBestEffortLimit=0 do agendador de pacotes.
BOM: praticamente nenhum. A "reserva de 20%" é mito: ela só vale para programas que pedem prioridade QoS e fica livre quando não é usada.
MAL: em rede corporativa com QoS, atrapalha a priorização.
PARA QUEM: ninguém espera ganho real.

## 72
FAZ: via netsh, desliga timestamps TCP e liga o RSS (divisão do processamento de rede entre núcleos).
BOM: o RSS já costuma estar ligado; sem timestamps há um pequeno corte de cabeçalho.
MAL: sem timestamps, conexões muito rápidas ou com perdas podem medir pior o tempo de ida e volta.
PARA QUEM: ganho indetectável em jogos.

## 73
FAZ: grava NetworkThrottlingIndex=FFFFFFFF no perfil Games.
BOM: nenhum comprovado; o valor é lido na chave principal, não nesta.
MAL: sem benefício; repetido do #39.
PARA QUEM: ninguém.

## 74
FAZ: grava globalmente TcpAckFrequency=1, TCPNoDelay=1 e TcpDelAckTicks=0.
BOM: em teoria menos atraso em aplicações TCP interativas; várias dessas chaves só valem por interface.
MAL: mais pacotes pequenos, menor eficiência de transferência; jogos em UDP não mudam.
PARA QUEM: prefira testar o #38 em um caso comprovado.

## 75
FAZ: desativa o driver NDU, que mede o uso de rede por programa. Exige reiniciar.
BOM: evita um vazamento de memória conhecido que esse driver causava em algumas combinações antigas de driver de rede.
MAL: o Gerenciador de Tarefas e as Configurações deixam de mostrar consumo de dados por app; limite de dados pode não funcionar.
PARA QUEM: só quem vê a "memória não paginada" crescer sem parar.

## 76
FAZ: grava Irq8Priority=1 (a IRQ 8 é o relógio de tempo real).
BOM: nenhum; chave sem efeito em Windows moderno.
MAL: nenhum ganho e confunde diagnóstico.
PARA QUEM: ninguém.

## 77
FAZ: grava DefaultReceiveWindow=64240 nos parâmetros TCP.
BOM: nenhum no Windows atual, que ajusta a janela sozinho (autotuning).
MAL: onde for lido, limita a janela e pode reduzir a velocidade em conexões rápidas.
PARA QUEM: ninguém.

## 78
FAZ: grava DefaultSendWindow=64240.
BOM: nenhum comprovado.
MAL: pode limitar o envio em conexões rápidas, se for lido.
PARA QUEM: ninguém.

## 79
FAZ: aumenta o limite de portas temporárias (MaxUserPort=65534) e reduz a espera de conexões encerradas (TcpTimedWaitDelay=30).
BOM: útil para quem abre milhares de conexões (servidores, muitos downloads P2P) e esgota portas.
MAL: sem esse problema, não muda nada; liberar conexões cedo demais pode causar erros raros.
PARA QUEM: casos de esgotamento de portas.

## 80
FAZ: guarda o MTU atual, testa com ping se pacotes de 1500 bytes passam sem fragmentar e só então força MTU 1500 nas conexões ativas.
BOM: corrige um MTU que tenha sido reduzido sem necessidade.
MAL: em PPPoE, VPN ou túneis que exigem menos, causa páginas abrindo pela metade e quedas; o teste é um único destino. Não aumenta velocidade.
PARA QUEM: NÃO RECOMENDADO; use Avançado → MTU para medir o valor certo.

## 81
FAZ: desliga o protocolo IPv6 em todos os adaptadores.
BOM: contorna um provedor ou VPN com IPv6 defeituoso.
MAL: quebra recursos do Windows, jogos que preferem IPv6, descoberta de rede local e Xbox; piora a conexão em operadoras que usam CGNAT em IPv4. A Microsoft desaconselha.
PARA QUEM: NÃO RECOMENDADO.

## 82
FAZ: grava EnableRSS=1 e EnableTCPA=1 no registro.
BOM: nenhum comprovado: o RSS é controlado pelo netsh e pelo driver, e o TCPA (chimney) foi retirado.
MAL: sem ganho; pode confundir ajustes de driver.
PARA QUEM: ninguém.

## 83
FAZ: desliga o Large Send Offload (a placa deixa de dividir blocos grandes em pacotes; a CPU passa a fazer isso).
BOM: resolve instabilidade ou lentidão de envio em drivers com defeito.
MAL: mais uso de CPU, em especial em redes gigabit ou superiores; sem defeito, tende a piorar.
PARA QUEM: só para diagnosticar problema de envio.

## 84
FAZ: desliga a moderação de interrupções nas placas de rede que oferecem a opção.
BOM: cada pacote é avisado na hora, o que pode reduzir décimos de milissegundo de latência.
MAL: muito mais interrupções: uso de CPU maior, possível piora de FPS e de DPC em downloads; reconecta a placa ao aplicar.
PARA QUEM: quem prioriza latência de rede e tem CPU sobrando, medindo.

## 85
FAZ: limita a vida do cache de DNS a 1 segundo.
BOM: mudanças de endereço são vistas na hora.
MAL: quase toda conexão passa a consultar o DNS de novo, deixando a navegação mais lenta e aumentando a dependência do servidor. O contrário de uma otimização, apesar da descrição antiga.
PARA QUEM: apenas desenvolvedores testando DNS.

## 86
FAZ: apaga os temporários do usuário e do Windows e o conteúdo do Prefetch.
BOM: libera espaço.
MAL: sem volta; instalações em andamento podem falhar; programas abrem mais devagar até o Prefetch se refazer. Repetido do #89.
PARA QUEM: prefira a limpeza do Check-up, que só apaga arquivos antigos.

## 87
FAZ: executa ipconfig /flushdns.
BOM: resolve sites que mudaram de endereço ou entradas corrompidas.
MAL: as próximas consultas são feitas de novo (insignificante). Não acelera nada em uso normal.
PARA QUEM: quando um site não abre só neste PC.

## 88
FAZ: apaga os registros de eventos de Aplicativo e de Sistema.
BOM: libera pouquíssimo espaço.
MAL: apaga as provas de travamentos, erros de disco e de driver, sem volta; o diagnóstico do Alchemy perde histórico.
PARA QUEM: NÃO RECOMENDADO.

## 89
FAZ: apaga tudo em TEMP do usuário, C:\Windows\Temp, LOCALAPPDATA\Temp e Prefetch.
BOM: libera espaço, às vezes vários gigabytes.
MAL: sem volta; apaga também arquivos recentes (instalações em andamento podem quebrar); a primeira abertura de programas fica mais lenta sem o Prefetch.
PARA QUEM: com programas fechados. A limpeza do Check-up é mais cuidadosa.

## 90
FAZ: fecha o Explorador, apaga o cache de miniaturas e reabre.
BOM: corrige miniaturas erradas ou em branco; libera um pouco de espaço.
MAL: janelas do Explorador se fecham; miniaturas são recriadas, deixando pastas com muitas fotos lentas na primeira visita.
PARA QUEM: quando as miniaturas estão com problema.

## 91
FAZ: para o Windows Update e apaga toda a pasta SoftwareDistribution.
BOM: destrava atualizações com erro e libera espaço.
MAL: perde o histórico de atualizações visível e downloads em andamento; a próxima busca demora mais.
PARA QUEM: quando o Windows Update falha repetidamente.

## 92
FAZ: apaga os caches de shaders da NVIDIA.
BOM: corrige travadas ou artefatos depois de trocar de driver ou com cache corrompido; libera espaço.
MAL: os jogos recompilam shaders: carregamentos mais longos e travadinhas nas primeiras sessões. Sem volta.
PARA QUEM: depois de atualizar driver, se houver sintoma.

## 93
FAZ: apaga os caches de shaders e OpenCL da AMD.
BOM: mesmo caso do #92 em placas AMD.
MAL: travadinhas e carregamentos mais longos até reconstruir.
PARA QUEM: só placas AMD com sintoma.

## 94
FAZ: abre uma janela de administrador executando sfc /scannow, que confere e repara arquivos protegidos do Windows.
BOM: conserta arquivos do sistema corrompidos.
MAL: demora de 5 a 15 minutos; o resultado aparece na janela, o app não o lê. Se a imagem do Windows estiver danificada, rode o DISM antes.
PARA QUEM: erros estranhos do Windows.

## 95
FAZ: abre uma janela executando DISM /RestoreHealth, que repara o repositório de componentes usando o Windows Update.
BOM: conserta a base usada pelo SFC e pelas atualizações.
MAL: pode levar mais de 30 minutos e precisa de internet; falha se o Windows Update estiver bloqueado.
PARA QUEM: quando a verificação aponta corrupção.

## 96
FAZ: apaga downloads do Windows Update, cache de Otimização de Entrega, relatórios de erro (WER), cache de internet do Windows e minidumps.
BOM: libera espaço.
MAL: sem volta; apaga os despejos usados para investigar telas azuis.
PARA QUEM: PC estável com pouco espaço.

## 97
FAZ: faz de uma vez a limpeza de temporários, Prefetch, DNS, registros de eventos, miniaturas e cache do Windows Update.
BOM: libera espaço.
MAL: junta todos os riscos, inclusive apagar os registros de eventos usados em diagnóstico; fecha o Explorador. Sem volta.
PARA QUEM: NÃO RECOMENDADO.

## 98
FAZ: apaga a lista de endereços digitados no Internet Explorer.
BOM: só privacidade em um navegador aposentado.
MAL: nenhum ganho de desempenho; não há volta. Não "otimiza o registro".
PARA QUEM: irrelevante.

## 99
FAZ: grava EnablePrefetcher=0, desligando o Prefetch.
BOM: nenhum ganho comprovado em SSD.
MAL: abertura de programas e inicialização podem piorar, principalmente em HD.
PARA QUEM: quase ninguém.

## 100
FAZ: apaga o conteúdo da pasta Prefetch.
BOM: nenhum ganho duradouro.
MAL: o Windows reaprende tudo: inicialização e programas mais lentos por alguns dias de uso.
PARA QUEM: ninguém, salvo diagnóstico.

## 101
FAZ: grava StartupDelayInMSec=0, tirando o atraso que o Explorador aplica antes de abrir os programas de inicialização.
BOM: os programas que iniciam com o Windows aparecem alguns segundos antes.
MAL: com muitos programas, todos disputam disco e CPU ao mesmo tempo, o que pode travar os primeiros instantes, em especial em HD.
PARA QUEM: SSD com poucos programas na inicialização.

## 102
FAZ: grava HiberbootEnabled=0, desligando a inicialização rápida.
BOM: cada desligamento zera o sistema; resolve problemas com dual boot, drivers e dispositivos que não "acordam".
MAL: ligar o PC pode demorar mais, sobretudo em HD.
PARA QUEM: quem tem problemas ao ligar ou usa dois sistemas.

## 103
FAZ: coloca em manual os serviços BITS, Windows Update, busca e SysMain.
BOM: eles não iniciam junto com o Windows (BITS e Update já se iniciam quando necessários).
MAL: busca e pré-carregamento deixam de funcionar até algo iniciá-los; atualizações podem atrasar.
PARA QUEM: pouco útil.

## 104
FAZ: política contra a Cortana e remoção do app para o usuário.
BOM: remove um recurso pouco usado.
MAL: repetido do #64; reinstalar pela Store se quiser de volta.
PARA QUEM: irrelevante em Windows atual.

## 105
FAZ: remove apps pré-instalados cujos pacotes pertencem a Dell, HP, ASUS e Lenovo.
BOM: tira propagandas e utilitários que ficam em segundo plano.
MAL: pode apagar o programa que controla teclas especiais, ventoinhas, carga da bateria, áudio ou atualizações de firmware; sem desfazer pelo app.
PARA QUEM: revisar a lista antes; evitar em notebook.

## 106
FAZ: define o Defender para nunca fazer a verificação agendada, mantendo a proteção em tempo real.
BOM: evita verificações em horário de jogo.
MAL: ameaças que já estejam no disco podem ficar sem detecção; enfraquece a segurança. É melhor mudar o horário.
PARA QUEM: NÃO RECOMENDADO.

## 107
FAZ: para e desativa a indexação (Windows Search).
BOM: menos atividade de disco.
MAL: busca lenta e incompleta; repetido do #34.
PARA QUEM: raramente.

## 108
FAZ: desliga a tarefa agendada que desfragmenta HDs e executa o TRIM periódico em SSDs.
BOM: nenhum ganho real.
MAL: HDs se fragmentam e ficam lentos; SSDs perdem a otimização semanal.
PARA QUEM: NÃO RECOMENDADO.
