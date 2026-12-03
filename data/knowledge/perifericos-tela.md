## N73 | Impressora não imprime
PALAVRAS: impressora nao imprime, impressora offline, problema na impressora, nao encontra a impressora
FONTE: https://support.microsoft.com/en-us/windows/fix-printer-connection-and-printing-problems-in-windows-fb830bff-7702-6349-33cd-9443fe987f73
CONFIRMAR: cabo ou rede, papel, tinta e se aparece offline; teste imprimir de outro aparelho.
CORRIGIR: use o solucionador de impressora do app Obter Ajuda; defina a impressora padrão; reinstale com o driver do fabricante.
EVITAR: driver de site que não seja do fabricante.

## N74 | Fila de impressão travada
PALAVRAS: fila de impressao travada, spooler, documento preso na fila, servico de spooler parou
FONTE: https://support.microsoft.com/en-us/windows/fix-print-job-stuck-in-queue-errors-in-windows-9ee21bad-4488-45b5-b497-2d8299bd74aa
CORRIGIR: cancele os documentos; se não saírem, em services.msc pare o Spooler de Impressão, esvazie a pasta C:\Windows\System32\spool\PRINTERS, inicie o serviço e religue a impressora.
CONFIRMAR: o serviço deve ficar em execução depois.
EVITAR: apagar outras pastas do spool.

## N75 | HDR: ativar e imagem lavada
PALAVRAS: hdr, cores lavadas, imagem apagada com hdr, calibrar hdr, opcao hdr nao aparece
FONTE: https://support.microsoft.com/help/4040263
CONFIRMAR: a tela e o driver precisam suportar HDR10; com as telas duplicadas o HDR não funciona.
CORRIGIR: Configurações, Sistema, Tela, HDR; use o app Windows HDR Calibration em monitor externo; atualize o driver de vídeo; ligue o HDR também no menu do monitor.
EVITAR: julgar a calibração com efeitos de imagem do monitor ligados.

## N76 | Monitor piscando ou sem sinal
PALAVRAS: monitor piscando, sem sinal, tela preta ao ligar, flicker, cabo displayport
ACHADOS: drv.refresh
CAUSAS: cabo ruim ou longo, taxa acima do que o cabo aguenta, taxa variável com flicker, driver.
CONFIRMAR: troque cabo e porta; teste taxa menor e o monitor em outro aparelho.
CORRIGIR: cabo certificado, saída da placa dedicada, desligar a taxa variável se o flicker sumir, atualizar driver.
EVITAR: abrir o monitor: há capacitores com carga.

## N77 | Dois monitores
PALAVRAS: dois monitores, segunda tela, tela duplicada ou estendida, fps cai com segundo monitor
CONFIRMAR: em Configurações, Tela, veja se as duas aparecem, a taxa de cada uma e o modo estender.
CORRIGIR: Win+P escolhe o modo; defina a principal e ajuste a taxa de cada tela; feche vídeos na segunda se o jogo engasgar.
EVITAR: supor que taxas diferentes sempre causam problema: meça com captura.

## N78 | Microfone não funciona
PALAVRAS: microfone nao funciona, ninguem me ouve, mic mudo, permissao do microfone, discord sem voz
FONTE: https://support.microsoft.com/windows/hardware/drivers/fix-microphone-problems
CONFIRMAR: o dispositivo de entrada certo em Som e o botão de mudo do fone.
CORRIGIR: Privacidade e segurança, Microfone: libere o acesso, inclusive para aplicativos da área de trabalho; selecione o microfone dentro do programa; atualize o driver.
EVITAR: instalar "amplificadores" de microfone desconhecidos.

## N79 | Webcam não funciona
PALAVRAS: camera nao funciona, webcam preta, 0xa00f4244, camera nao detectada
FONTE: https://support.microsoft.com/help/13753
CONFIRMAR: chave física da câmera, outra porta USB e o app Câmera do Windows.
CORRIGIR: solucionador de câmera; Privacidade e segurança, Câmera, liberar também apps da área de trabalho; reiniciar; reverter ou reinstalar o driver; 0xA00F4244 indica câmera não detectada.
EVITAR: deixar o antivírus desligado depois de um teste.

## N80 | Teclado ou mouse com atraso ou falhando
PALAVRAS: teclado falhando, tecla travando, mouse com atraso, periferico sem fio falhando
CAUSAS: bateria fraca, interferência em sem fio, hub sem energia, software do periférico, economia de energia USB.
CONFIRMAR: teste em outro PC e por cabo.
CORRIGIR: porta direta na placa-mãe, receptor perto do aparelho e longe de portas USB 3.0, firmware do fabricante.
EVITAR: vários programas de periféricos ao mesmo tempo.

## N81 | Controle de videogame no PC
PALAVRAS: controle nao reconhecido, gamepad, controle xbox, dualsense no pc, joystick
CONFIRMAR: em "Configurar controladores de jogo USB" (joy.cpl) veja se botões e eixos respondem.
CORRIGIR: teste com cabo; atualize o firmware pelo app do fabricante; no Steam, ajuste o Steam Input; no Bluetooth, remova e pareie de novo.
EVITAR: dois mapeadores ativos juntos: geram comando duplicado.
