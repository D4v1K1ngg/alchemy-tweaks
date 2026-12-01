## N14 | Processador quente: o que é normal
PALAVRAS: temperatura cpu, processador esquentando, 90 graus, thermal throttling, tjmax
ACHADOS: hw.cpu.temp
FONTE: https://intel.com/content/www/us/en/support/articles/000005597.html
SINTOMA: cada modelo tem um limite próprio; ao chegar nele o processador reduz a velocidade para se proteger e, se não bastar, desliga. Picos sob carga pesada ou teste de estresse podem ser normais.
CONFIRMAR: veja o limite do seu modelo no site do fabricante e a temperatura durante o uso real. Preocupa ficar no limite no uso comum, perder desempenho ou desligar.
CORRIGIR: cooler bem preso, fluxo de ar do gabinete, poeira, curva das ventoinhas, BIOS atualizada.
EVITAR: comparar com outro modelo de processador.

## N15 | Limpeza física e pasta térmica
PALAVRAS: poeira, limpar pc, trocar pasta termica, cooler sujo, esquentando depois de meses
ACHADOS: hw.cpu.temp, hw.gpu.temp, hw.fans
CONFIRMAR: temperatura subiu com o tempo sem mudança de uso; poeira nos filtros e dissipadores.
CORRIGIR: desligue, tire da tomada e limpe com ar, segurando as ventoinhas; pasta térmica só se a temperatura continuar alta e você souber desmontar.
EVITAR: aspirador encostado nas placas, abrir peças em garantia sem conferir o termo.

## N16 | Placa de vídeo quente ou reduzindo velocidade
PALAVRAS: temperatura gpu, placa de video esquentando, throttling gpu, hotspot, fps cai depois de um tempo
ACHADOS: hw.gpu.temp, hw.gpu.throttle
CAUSAS: pouco ar no gabinete, poeira, curva de ventoinha silenciosa demais, limite de energia ou temperatura atingido.
CONFIRMAR: capture um jogo no app e veja temperatura e frequência no mesmo período.
CORRIGIR: melhore a ventilação, limpe a placa, ajuste a curva no programa do fabricante, limite o FPS para gastar menos.
EVITAR: overclock ou aumento de voltagem para "compensar".

## N17 | Ventoinha barulhenta ou parada
PALAVRAS: barulho no pc, ventoinha parada, cooler nao gira, rpm zero
ACHADOS: hw.fans
CAUSAS: temperatura alta, curva agressiva na BIOS, rolamento gasto; muitas placas de vídeo e fontes param a ventoinha em baixa carga de propósito.
CONFIRMAR: veja se a ventoinha gira sob carga e a leitura de rotação.
CORRIGIR: ajuste a curva na BIOS; confira o conector; troque a ventoinha com ruído mecânico.
EVITAR: travar a rotação no mínimo para ter silêncio.

## N18 | Notebook esquentando e bateria
PALAVRAS: notebook quente, bateria viciada, relatorio de bateria, autonomia baixa
ACHADOS: hw.battery
FONTE: https://learn.microsoft.com/en-us/windows-hardware/design/device-experiences/powercfg-command-line-options
CONFIRMAR: powercfg /batteryreport gera um relatório em HTML com o histórico da bateria; powercfg /energy observa o sistema por 60 segundos, de preferência com o PC ocioso e programas fechados.
CORRIGIR: saídas de ar livres, superfície firme, modo de energia adequado; bateria muito abaixo da capacidade original pede troca.
EVITAR: usar sobre cama ou almofada.

## N19 | PC acorda sozinho ou não dorme
PALAVRAS: acorda sozinho, nao entra em suspensao, hibernar, tela nao apaga, modern standby
FONTE: https://learn.microsoft.com/en-us/windows-hardware/design/device-experiences/powercfg-command-line-options
CONFIRMAR: powercfg /lastwake mostra o que acordou; powercfg /requests lista o que impede a suspensão; powercfg /sleepstudy relata o modo de espera moderno.
CORRIGIR: no Gerenciador de Dispositivos, tire de mouse ou placa de rede a permissão de acordar o PC; feche o programa que segura a energia.
EVITAR: desligar serviços do sistema às cegas.

## N20 | Fonte de alimentação: sinais de problema
PALAVRAS: fonte fraca, fonte queimando, desliga sob carga, potencia da fonte
ACHADOS: stab.unexpected
SINTOMA: desligamentos secos em jogo, sem tela azul, mais comuns após trocar a placa de vídeo.
CONFIRMAR: compare a potência e os conectores com a recomendação do fabricante da placa; veja o Kernel-Power 41.
CORRIGIR: fonte de boa procedência com folga; cabos dedicados à placa, bem encaixados, sem adaptadores duvidosos.
EVITAR: abrir a fonte: há risco de choque mesmo desligada.

## N21 | Planos de energia e desempenho
PALAVRAS: plano de energia, alto desempenho, equilibrado, cpu nao sobe o clock
SINTOMA: o plano equilibrado já eleva a frequência quando há carga; o de alto desempenho costuma mudar pouco em jogos e gasta mais parado.
CONFIRMAR: compare no mesmo jogo, com a captura do app.
CORRIGIR: em notebook, use na tomada o modo de melhor desempenho; confira se o programa do fabricante não está em modo silencioso.
EVITAR: manter alto desempenho na bateria.

## N22 | BIOS: atualizar com segurança
PALAVRAS: atualizar bios, firmware da placa mae, bios update
ACHADOS: stab.whea
CONFIRMAR: modelo exato da placa-mãe e versão atual; leia o que a versão nova corrige.
CORRIGIR: baixe só do site do fabricante, com energia estável, seguindo o manual; guarde antes a chave do BitLocker.
EVITAR: atualizar sem motivo durante instabilidade de energia, desligar no meio ou usar arquivo de outro modelo. Há risco de o PC não ligar.

## N23 | Memória abaixo da velocidade (XMP ou EXPO)
PALAVRAS: xmp, expo, docp, memoria em 4800, velocidade da ram, perfil de memoria
ACHADOS: perf.ram
FONTE: https://www.amd.com/en/products/processors/technologies/expo.html
SINTOMA: sem o perfil, a memória roda em velocidade padrão, menor que a da embalagem.
CORRIGIR: na BIOS, escolha o perfil XMP (Intel) ou EXPO (AMD), de preferência o primeiro, salve e confira a velocidade no Gerenciador de Tarefas. Veja a lista de compatibilidade da placa-mãe.
EVITAR: achar que é garantido: é overclock; a AMD avisa que pode anular a garantia. Instabilidade: volte ao padrão.

## N24 | Memória em canal único
PALAVRAS: dual channel, canal unico, um pente so, onde encaixar a memoria
ACHADOS: mem.channels
SINTOMA: com um pente ou pentes no mesmo canal, jogos limitados pela memória rendem menos.
CORRIGIR: dois pentes iguais nos slots que o manual indica para canal duplo (muitas vezes o 2º e o 4º), com o PC desligado e fora da tomada.
EVITAR: misturar kits diferentes esperando estabilidade garantida.
