## N47 | Sem internet: ordem de verificação
PALAVRAS: sem internet, rede caiu, nao conecta, redefinir rede, winsock reset, ip reset
FONTE: https://support.microsoft.com/en-us/help/10741
CONFIRMAR: teste outro aparelho; reinicie modem e roteador.
CORRIGIR: como administrador, nesta ordem: netsh winsock reset, netsh int ip reset, ipconfig /release, ipconfig /renew, ipconfig /flushdns. A Redefinição de rede é o último passo.
EVITAR: redefinir a rede sem saber que ela remove adaptadores e configurações; VPN e comutadores virtuais precisam ser reinstalados.

## N48 | Wi-Fi fraco ou caindo
PALAVRAS: wifi lento, wifi caindo, sinal fraco, esquecer rede, driver wifi
ACHADOS: net.wifi
FONTE: https://support.microsoft.com/en-us/help/10741
CONFIRMAR: compare perto do roteador e com cabo.
CORRIGIR: esqueça a rede e conecte de novo; use o solucionador de rede; atualize o driver pelo fabricante; desligue a economia de energia do adaptador; prefira 5 GHz perto do roteador.
EVITAR: desinstalar o driver sem ter outro à mão.

## N49 | Ping alto em jogos
PALAVRAS: ping alto, lag online, perda de pacotes, jitter, bufferbloat
CAUSAS: downloads ou upload na rede, Wi-Fi, rota ou servidor distante, roteador que enfileira dados (bufferbloat).
CONFIRMAR: rode o teste de internet do app; compare com cabo e em horários diferentes.
CORRIGIR: use cabo; pause downloads e sincronizações; ative controle de filas (QoS/SQM) no roteador, se houver; escolha o servidor mais próximo.
EVITAR: crer que ajuste do Windows muda a rota até o servidor.

## N50 | DNS: quando trocar
PALAVRAS: dns, sites demoram para abrir, 1.1.1.1, 8.8.8.8, flushdns
ACHADOS: net.dns
SINTOMA: o DNS traduz nomes em endereços; um DNS lento atrasa a abertura de sites, mas não muda o ping dentro da partida.
CONFIRMAR: o diagnóstico do app mede o tempo de resposta.
CORRIGIR: troque só se a medição mostrar vantagem; dá para voltar ao automático.
EVITAR: trocar em rede de empresa ou escola, que pode depender do DNS próprio.

## N51 | Sem som ou som no aparelho errado
PALAVRAS: sem som, audio nao funciona, fone nao reconhece, saida de audio
FONTE: https://support.microsoft.com/en-us/windows/troubleshoot-audio-problems-in-windows-73025246-b61c-40fb-671a-2535c7cd56c8
CONFIRMAR: em Configurações, Som, veja o dispositivo de saída, volume e mudo.
CORRIGIR: use o solucionador de áudio; atualize pelo Windows Update ou fabricante; reverta o driver se quebrou após atualização; desinstale o dispositivo e reinicie para reinstalar.
EVITAR: instalar pacotes de driver genéricos.

## N52 | Áudio chiando ou distorcido
PALAVRAS: chiado, som estalando, audio cortando, distorcido, melhorias de audio
FONTE: https://support.microsoft.com/windows/fix-distorted-or-crackling-audio-in-windows-5304e452-38a6-4f3b-83cd-664beb3e68aa
CORRIGIR: desative os aprimoramentos de áudio; teste outro formato padrão nas opções avançadas do dispositivo; reinicie os serviços Windows Audio e Construtor de Pontos de Extremidade; teste outro cabo ou porta.
EVITAR: desativar serviços de áudio de forma permanente.

## N53 | Bluetooth desconectando
PALAVRAS: bluetooth caindo, fone bluetooth, controle bluetooth, interferencia usb 3
FONTE: https://support.microsoft.com/en-us/help/14169
CAUSAS: driver antigo; interferência de dispositivos sem blindagem em portas USB 3.0; distância e bateria.
CORRIGIR: solucionador de Bluetooth; driver do fabricante; remova e pareie de novo; afaste o receptor de dispositivos USB 3.0; reinstale o adaptador pelo Gerenciador de Dispositivos.
EVITAR: usar vários receptores Bluetooth ao mesmo tempo.

## N54 | Dispositivo USB não reconhecido
PALAVRAS: usb nao reconhecido, mouse parou, teclado desconecta, porta usb
ACHADOS: drv.errors, drv.disabled
CONFIRMAR: teste outra porta, cabo e outro PC; veja o Gerenciador de Dispositivos.
CORRIGIR: ligue direto na placa-mãe; desinstale o dispositivo com erro e reconecte; atualize o driver de chipset; se só acontece depois de um tempo parado, desligue a suspensão seletiva de USB.
EVITAR: forçar conector ou usar hub sem alimentação para aparelhos que gastam muito.

## N55 | Mouse e sensibilidade em jogos
PALAVRAS: mouse acelerando, precisao do ponteiro, polling rate, mouse travando
SINTOMA: a "precisão do ponteiro" do Windows aplica aceleração; muitos jogos leem o mouse direto e ignoram. Polling muito alto pode pesar em alguns jogos.
CONFIRMAR: tela USB do app e teste no próprio jogo.
CORRIGIR: ligue o mouse direto na placa-mãe; reduza o polling se houver engasgo ao mexer; atualize o firmware pelo fabricante.
EVITAR: mudar várias opções de uma vez.

## N56 | Dispositivo com erro no Gerenciador
PALAVRAS: ponto de exclamacao, dispositivo desconhecido, erro de driver, codigo 43
ACHADOS: drv.errors, drv.disabled, drv.chipset, drv.net, drv.unsigned
CONFIRMAR: propriedades do dispositivo mostram o código do erro e o fabricante.
CORRIGIR: driver do site do fabricante do PC ou da placa-mãe; Windows Update; reative o que foi desativado sem querer.
EVITAR: programas que "atualizam todos os drivers" e drivers sem assinatura.

## N57 | Remover vírus ou programa malicioso
PALAVRAS: virus, malware, microsoft defender offline, programa estranho, propaganda abrindo
ACHADOS: sec.av
FONTE: https://learn.microsoft.com/en-us/defender-endpoint/microsoft-defender-offline
CORRIGIR: salve o trabalho; Segurança do Windows, Proteção contra vírus, Opções de verificação, Microsoft Defender Offline (cerca de 15 minutos, reinicia o PC). Veja o resultado no Histórico de proteção. Libere espaço se não conseguir remover.
CONFIRMAR: se a mesma ameaça voltar, pode ser reinstalada a cada reinício.
EVITAR: "removedores" de anúncios. Com dano irreversível, pode ser preciso restaurar o PC a partir de backup; troque senhas por outro aparelho.

## N58 | UAC, firewall e antivírus ligados
PALAVRAS: uac, controle de conta, firewall, antivirus desligado, desativar protecao para ganhar fps
ACHADOS: sec.uac, sec.fw, sec.av
SINTOMA: o UAC evita que programas ganhem poder de administrador sem perguntar; firewall e antivírus barram conexões e arquivos perigosos. Desligá-los quase não traz desempenho.
CORRIGIR: religue o que o diagnóstico apontar, pelo painel de Segurança do Windows e pelo controle de conta, e reinicie.
EVITAR: desativar proteções para instalar ou "otimizar" algo.

## N59 | Chave de recuperação do BitLocker
PALAVRAS: bitlocker, chave de recuperacao, disco criptografado, pedindo chave apos bios
FONTE: https://support.microsoft.com/help/4026181
CONFIRMAR: a chave pode estar na conta Microsoft (aka.ms/myrecoverykey), em conta de trabalho ou escola, em pendrive ou impressa; confira os 8 primeiros dígitos do ID mostrado.
CORRIGIR: guarde a chave antes de atualizar a BIOS ou trocar peças.
EVITAR: depender do suporte: a Microsoft não recupera chave perdida; sem ela pode ser preciso redefinir e perder os arquivos.

## N60 | Inicialização Segura e TPM
PALAVRAS: secure boot, inicializacao segura, tpm, anti cheat exige secure boot, requisitos windows 11
ACHADOS: sec.sb, sec.tpm
FONTE: https://support.microsoft.com/en-us/windows/windows-11-and-secure-boot-a8ff1202-c0d9-42f5-940f-843abef64fad
SINTOMA: a Inicialização Segura só deixa software assinado carregar no boot; a Microsoft recomenda ligá-la.
CORRIGIR: Configurações, Sistema, Recuperação, Inicialização avançada, Configurações de firmware UEFI; o modo precisa ser UEFI, não Legacy/CSM. O TPM costuma aparecer na BIOS como fTPM ou PTT.
EVITAR: mudar o modo de boot sem backup e sem conferir se o disco está em GPT: o Windows pode deixar de iniciar.
