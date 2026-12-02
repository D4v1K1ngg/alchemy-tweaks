## N34 | Liberar espaço no disco
PALAVRAS: disco cheio, pouco espaco, limpar arquivos temporarios, sensor de armazenamento, windows old
ACHADOS: disk.free, win.temp, win.winold
FONTE: https://support.microsoft.com/en-us/windows/free-up-drive-space-in-windows-85529ccb-c365-490d-b548-831022bc9b32
CORRIGIR: Configurações, Sistema, Armazenamento; o Sensor de Armazenamento apaga temporários e itens da Lixeira (age no disco do sistema). A limpeza de arquivos do sistema libera mais. Desinstale jogos parados ou mova para outro disco.
EVITAR: apagar Windows.old se ainda quiser voltar à versão anterior. Confira Downloads e Lixeira antes.

## N35 | SSD ou HD: saúde e sinais de falha
PALAVRAS: disco falhando, saude do ssd, smart, desgaste do ssd, hd fazendo barulho
ACHADOS: disk.health, disk.wear, disk.read, disk.err
SINTOMA: lentidão, arquivos que não abrem, erros de leitura, estalos em HD, estado de saúde diferente de saudável.
CORRIGIR: faça backup agora, antes de testar; use a ferramenta do fabricante do disco; troque o disco que reporta falha.
EVITAR: desfragmentar ou rodar verificações pesadas em disco que está falhando. Disco com falha não se conserta com ajuste.

## N36 | TRIM e otimização de unidades
PALAVRAS: desfragmentar o ssd, trim, desfragmentar ssd, otimizar unidades, ssd lento
ACHADOS: disk.trim
SINTOMA: o TRIM avisa o SSD sobre blocos livres; o Windows faz isso na otimização agendada. Em HD, a otimização é a desfragmentação.
CONFIRMAR: tela "Desfragmentar e Otimizar Unidades".
CORRIGIR: mantenha a otimização agendada ligada.
EVITAR: desligar o TRIM ou a manutenção para "poupar o SSD".

## N37 | SSD muito quente
PALAVRAS: temperatura do ssd, nvme quente, dissipador m2
ACHADOS: disk.temp
CAUSAS: NVMe sem dissipador, perto da placa de vídeo, pouco ar; o disco reduz a velocidade quando esquenta.
CORRIGIR: dissipador compatível e ventilação, instalados com o PC desligado.
EVITAR: remover etiquetas do SSD sem conferir a garantia.

## N38 | Arquivo de paginação (memória virtual)
PALAVRAS: pagefile, memoria virtual, arquivo de paginacao, pouca memoria, jogo fecha sem memoria
ACHADOS: disk.pagefile, mem.commit, mem.pagefile
FONTE: https://learn.microsoft.com/en-us/troubleshoot/windows-client/performance/introduction-to-the-page-file
SINTOMA: o limite de memória que os programas podem reservar é a RAM mais os arquivos de paginação; ao atingi-lo há travamentos e programas fechando. O arquivo também permite gravar despejos de falha.
CORRIGIR: deixe gerenciado pelo sistema, com espaço livre no disco.
EVITAR: desativar porque "tem muita RAM".

## N39 | Memória RAM cheia
PALAVRAS: ram cheia, uso de memoria alto, navegador pesado, vazamento de memoria, 90% de ram
ACHADOS: proc.ram, mem.commit, mem.compress
CONFIRMAR: Gerenciador de Tarefas, aba Processos, ordenando por memória; veja se um programa só cresce sem parar.
CORRIGIR: feche abas e programas, reduza a inicialização, atualize o programa que vaza memória; se o uso normal já enche, aumente a RAM.
EVITAR: "limpadores de RAM" contínuos: o Windows usa memória livre como cache de propósito.

## N40 | Processador em uso alto sem jogo aberto
PALAVRAS: cpu 100%, uso de cpu alto parado, processo consumindo, pc lento parado
ACHADOS: proc.cpu
CAUSAS: atualização, indexação ou verificação em andamento, programa travado, navegador, possível programa malicioso.
CONFIRMAR: Gerenciador de Tarefas ordenado por CPU; espere alguns minutos depois de ligar.
CORRIGIR: feche ou atualize o responsável; faça inicialização limpa; verifique vírus se não reconhecer o processo.
EVITAR: encerrar processos do sistema ou desativar o antivírus.

## N41 | Disco em 100% no Gerenciador de Tarefas
PALAVRAS: disco 100%, hd lento, windows travando disco
ACHADOS: disk.
CAUSAS: sistema em HD, atualização ou indexação em andamento, disco quase cheio, disco com defeito.
CONFIRMAR: Monitor de Recursos mostra o processo que lê e grava; veja a saúde do disco.
CORRIGIR: aguarde tarefas de manutenção; libere espaço; com sistema em HD, um SSD é a mudança que mais melhora.
EVITAR: desativar serviços em massa.

## N42 | Inicialização lenta
PALAVRAS: demora para ligar, pc demora para ligar, boot lento, programas iniciando com o windows
ACHADOS: win.startup
CAUSAS: muitos programas na inicialização, sistema em HD, disco cheio, atualização pendente.
CONFIRMAR: Gerenciador de Tarefas, aba Aplicativos de inicialização, coluna de impacto.
CORRIGIR: desative o que não precisa abrir sozinho (dá para religar); mantenha antivírus e drivers.
EVITAR: desinstalar o que não reconhece sem pesquisar.

## N43 | Reinício pendente e tempo ligado
PALAVRAS: reinicio pendente, pc ligado ha dias, inicializacao rapida, reiniciar
ACHADOS: win.reboot, win.uptime
SINTOMA: atualizações e reparos só terminam após reiniciar; com a Inicialização Rápida, "Desligar" não zera o sistema como "Reiniciar".
CORRIGIR: use Reiniciar; salve o trabalho antes.
EVITAR: acumular reinícios pendentes antes de instalar drivers.

## N44 | Erros no Windows Update
PALAVRAS: windows update erro, atualizacao falha, 0x80070057, 0x80080005, nao atualiza
ACHADOS: win.updates
FONTE: https://learn.microsoft.com/en-us/troubleshoot/windows-client/deployment/troubleshoot-windows-update-issues
CAUSAS: arquivos corrompidos, permissões, configuração incorreta, falta de espaço.
CORRIGIR: rode o solucionador de problemas do Windows Update; libere espaço; repare com DISM e SFC; se persistir, instale o pacote pelo Catálogo do Microsoft Update. A redefinição manual dos componentes é o último recurso.
EVITAR: scripts de redefinição de origem desconhecida e desligar as atualizações.

## N45 | Windows sem suporte
PALAVRAS: windows 10 fim do suporte, versao antiga, atualizar para windows 11
ACHADOS: win.eol
SINTOMA: o suporte ao Windows 10 terminou em 14 de outubro de 2025; sem atualizações de segurança o risco cresce. Programas de extensão podem mudar: confira no site da Microsoft.
CORRIGIR: atualize para uma versão com suporte se o PC atender aos requisitos; faça backup antes.
EVITAR: instaladores modificados para pular requisitos de segurança.

## N46 | Backup antes de mexer
PALAVRAS: backup, ponto de restauracao, antes de formatar, perder arquivos
CORRIGIR: copie documentos, fotos e saves para outro disco ou nuvem; crie um ponto de restauração antes de ajustes; anote chaves e logins.
CONFIRMAR: abra alguns arquivos da cópia.
EVITAR: tratar ponto de restauração como backup: ele não guarda seus arquivos pessoais. O app tem um checklist em Configurar PC.

## N61 | Mitos sobre memória virtual e RAM
PALAVRAS: arquivo de paginacao grande, memoria virtual manual, calculo de memoria virtual, valor de memoria virtual, limpador de ram, paginacao prioriza disco, liberar ram, mito
ACHADOS: disk.pagefile
SINTOMA: tamanho grande do arquivo de paginação NÃO faz o Windows preferir o disco à RAM: só aumenta o limite de memória que os programas podem reservar e ocupa espaço. O que leva dados ao disco é falta de RAM.
CORRIGIR: tamanho manual folgado é válido; o automático é o mais simples. Nenhum dos dois cura travadas quando sobra memória.
EVITAR: tratar fórmulas de "tantas vezes a RAM" como regra, desligar a paginação, usar limpadores de RAM: memória livre usada como cache é normal.
