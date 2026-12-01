## N01 | Tela azul (erro de parada): por onde começar
PALAVRAS: tela azul, bsod, stop code, codigo de parada, travou e reiniciou, crash do windows
ACHADOS: stab.crash
FONTE: https://learn.microsoft.com/windows-hardware/drivers/debugger/bug-checks--blue-screens-
CAUSAS: driver com defeito ou recém instalado, memória instável, disco com erro, arquivos do Windows corrompidos, superaquecimento.
CONFIRMAR: anote o nome do código na tela; veja o registro do Sistema no Visualizador de Eventos no horário da falha; procure o código na referência de bug check da Microsoft.
CORRIGIR: remova ou atualize o driver ou programa instalado pouco antes; atualize o Windows; teste a memória; verifique vírus.
EVITAR: instalar "otimizadores" de driver. Um código isolado raramente prova a causa: procure repetição.

## N02 | Códigos de tela azul mais comuns
PALAVRAS: 0x1a memory_management, 0x9f driver_power_state_failure, 0x1e kmode_exception, 0x7b inaccessible_boot_device
ACHADOS: stab.crash
FONTE: https://learn.microsoft.com/en-us/troubleshoot/windows-server/performance/troubleshoot-stop-errors-guidance
CAUSAS: MEMORY_MANAGEMENT (0x1A) aponta para memória; DRIVER_POWER_STATE_FAILURE (0x9F) para driver ou firmware em suspensão; KMODE_EXCEPTION_NOT_HANDLED (0x1E) costuma citar um driver; INACCESSIBLE_BOOT_DEVICE (0x7B) é o Windows sem acesso ao disco de inicialização.
CORRIGIR: no 0x1A rode o Diagnóstico de Memória do Windows; no 0x9F procure firmware e driver do fabricante; no 0x1E desative ou remova o driver citado; no 0x7B verifique cabos, modo do controlador na BIOS e use a recuperação.
EVITAR: tratar o código como veredito sem conferir o arquivo citado.

## N03 | Desligou ou reiniciou sozinho (Kernel-Power 41)
PALAVRAS: desligou sozinho, reiniciou do nada, kernel power, evento 41, apagou durante o jogo
ACHADOS: stab.unexpected
FONTE: https://learn.microsoft.com/en-us/troubleshoot/windows-client/performance/event-id-41-restart
SINTOMA: o evento 41 só diz que o PC reiniciou sem desligar direito; não diz o motivo.
CONFIRMAR: nos detalhes do evento, BugcheckCode diferente de zero indica tela azul (o número é decimal: 159 vale 0x9F). PowerButtonTimestamp diferente de zero indica botão de energia segurado. Os dois zerados, ou sem evento, apontam para energia ou hardware. Veja também o evento 6008.
CORRIGIR: com os dois zerados, confira fonte (potência e cabos), tomada, temperatura e memória; desfaça overclock; um nobreak ajuda em quedas de energia.
EVITAR: trocar peças antes de conferir esses campos.

## N04 | Erros WHEA (hardware avisando o Windows)
PALAVRAS: whea, erro de hardware, whea logger, instabilidade, overclock instavel
ACHADOS: stab.whea
CAUSAS: erro relatado pelo próprio hardware: overclock ou perfil de memória instável, temperatura alta, fonte, barramento PCIe, ou peça com defeito.
CONFIRMAR: veja no Visualizador de Eventos a fonte WHEA-Logger e o componente citado; observe se acontece sob carga.
CORRIGIR: volte BIOS ao padrão (sem overclock e sem perfil de memória) e observe; atualize BIOS e drivers do chipset; persistindo, acione a garantia.
EVITAR: aumentar voltagens por tentativa.

## N05 | Driver de vídeo parou de responder (TDR)
PALAVRAS: driver de video parou, tela preta no jogo, tdr, nvlddmkm, video_tdr_failure, 0x116, 0x117, jogo fecha sozinho
ACHADOS: stab.gpu, drv.gpu
FONTE: https://learn.microsoft.com/windows-hardware/drivers/display/timeout-detection-and-recovery
SINTOMA: a tela pisca ou fica preta e o Windows avisa que o driver foi recuperado; se a recuperação falhar, surge a tela azul 0x116.
CAUSAS: driver, temperatura da placa de vídeo, overclock, fonte ou cabo de energia da placa.
CONFIRMAR: horários no Visualizador de Eventos; temperatura da placa durante o jogo (use a captura do app).
CORRIGIR: atualize ou volte o driver pelo site do fabricante; remova overclock; limpe poeira; confira os cabos de energia da placa com o PC desligado.
EVITAR: mudar o tempo limite do TDR no registro: esconde o problema.

## N06 | Instalação limpa do driver de vídeo
PALAVRAS: reinstalar driver nvidia, driver limpo, ddu, atualizar driver de video, artefatos apos atualizar
ACHADOS: drv.gpu, stab.gpu
CAUSAS: restos de versões antigas ou instalação corrompida.
CORRIGIR: baixe antes o driver do site do fabricante; no instalador da NVIDIA escolha a opção personalizada e marque instalação limpa. O DDU é um programa de terceiros para casos teimosos, usado no Modo de Segurança.
EVITAR: baixar driver de sites de download. A instalação limpa apaga as configurações do painel do driver.

## N07 | Programa ou jogo fecha sozinho
PALAVRAS: jogo crashando, programa fecha, app para de funcionar, erro de aplicacao
ACHADOS: stab.app
CAUSAS: arquivos do jogo corrompidos, overlay ou programa injetando no jogo, driver de vídeo, memória cheia ou instável.
CONFIRMAR: no Visualizador de Eventos (Aplicativo), veja o módulo que falhou; teste sem overlays.
CORRIGIR: verifique os arquivos pela loja do jogo; atualize jogo e driver; faça inicialização limpa para achar o programa em conflito.
EVITAR: executar tudo como administrador ou desligar o antivírus como "solução".

## N08 | Inicialização limpa: achar o programa que causa o problema
PALAVRAS: clean boot, inicializacao limpa, conflito de programas, msconfig, problema so com windows normal
ACHADOS: stab.app, win.startup
FONTE: https://support.microsoft.com/en-us/topic/how-to-perform-a-clean-boot-in-windows-da2f9573-6eec-00ad-2f8a-a97a1807f3dd
CONFIRMAR: no msconfig, aba Serviços, marque "Ocultar todos os serviços Microsoft" e desative os demais; no Gerenciador de Tarefas desative os itens de inicialização, anotando quais; reinicie e teste.
CORRIGIR: religue metade de cada vez, reiniciando, até achar o culpado.
EVITAR: esquecer de voltar ao normal: msconfig, Inicialização normal, reativar serviços e itens. Alguns recursos ficam indisponíveis durante o teste.

## N09 | Reparar arquivos do Windows (DISM e SFC)
PALAVRAS: sfc scannow, dism restorehealth, arquivos corrompidos, imagem do windows, reparar windows
ACHADOS: win.image, stab.crash
FONTE: https://support.microsoft.com/article/79aa86cb-ca52-166a-92a3-966e85d4094e
CORRIGIR: em um terminal como administrador, primeiro DISM.exe /Online /Cleanup-image /Restorehealth (usa o Windows Update); depois sfc /scannow, sem fechar a janela antes de 100%. O app faz isso na tela Saúde do Windows.
CONFIRMAR: se o SFC não conseguir corrigir algum arquivo, os detalhes ficam em CBS.log.
EVITAR: interromper no meio. Se nada resolver, a reinstalação pode ser necessária.

## N10 | Verificar o disco (chkdsk)
PALAVRAS: chkdsk, erro de disco, sistema de arquivos corrompido, setores defeituosos, ntfs
ACHADOS: disk.err, stab.disk
FONTE: https://learn.microsoft.com/en-us/windows-server/administration/windows-commands/chkdsk
CONFIRMAR: chkdsk sem opções só relata; chkdsk C: /scan verifica com o Windows ligado (NTFS).
CORRIGIR: /f corrige erros e /r também procura setores ruins; ambos precisam bloquear o volume, então no disco do sistema são agendados para o reinício.
EVITAR: interromper. Faça backup antes; em disco com sinais de falha, copie os dados primeiro. Em SSD, não é preciso repetir /r com frequência.

## N11 | Testar a memória RAM
PALAVRAS: teste de memoria, mdsched, ram com defeito, telas azuis aleatorias
ACHADOS: win.ram, stab.crash
CONFIRMAR: o Diagnóstico de Memória do Windows (mdsched) reinicia o PC e testa; o resultado aparece depois no Visualizador de Eventos. Um teste sem erro não garante memória perfeita.
CORRIGIR: desative o perfil XMP/EXPO e teste de novo; teste um pente por vez, com o PC desligado e fora da tomada; com erro confirmado, acione a garantia.
EVITAR: mexer em voltagem.

## N12 | Windows não inicia: ambiente de recuperação
PALAVRAS: windows nao liga, tela de reparo, modo de seguranca, winre, reparo de inicializacao, loop de boot
FONTE: https://support.microsoft.com/windows/windows-recovery-environment-0eb14733-6301-41cb-8d26-06a12b42770b
CONFIRMAR: entre pelo Shift + Reiniciar, ou interrompendo a inicialização duas vezes, ou por um pendrive de instalação.
CORRIGIR: tente Reparo de Inicialização; depois Configurações de Inicialização para o Modo de Segurança, onde dá para remover driver ou programa recente; Restauração do Sistema também está ali.
EVITAR: começar sem a chave de recuperação do BitLocker, se o disco for criptografado.

## N13 | Modo de Segurança: usar e sair
PALAVRAS: modo seguro, modo de seguranca, sair do modo de seguranca, preso no modo seguro
FONTE: https://support.microsoft.com/help/12376
SINTOMA: o Modo de Segurança inicia o Windows com o mínimo de arquivos e drivers; se o problema some, a causa está no que ficou de fora.
CORRIGIR: para sair, reinicie. Se voltar sempre ao modo seguro, desmarque a opção de inicialização segura na aba Inicialização do msconfig.
EVITAR: avaliar desempenho nesse modo.
