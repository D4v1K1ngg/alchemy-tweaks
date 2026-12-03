## N62 | Restauração do Sistema e pontos de restauração
PALAVRAS: ponto de restauracao, restauracao do sistema, voltar o windows para antes, rstrui
SINTOMA: um ponto de restauração guarda arquivos de sistema, drivers e registro de um momento; não é cópia dos seus documentos.
CONFIRMAR: em "Criar um ponto de restauração", a proteção precisa estar ativada no disco do sistema.
CORRIGIR: crie um ponto antes de mudar drivers ou ajustes; para voltar, abra Restauração do Sistema (também pelo ambiente de recuperação) e escolha o ponto anterior ao problema.
EVITAR: tratar o ponto como backup dos arquivos pessoais ou interromper a restauração.

## N63 | Redefinir o Windows
PALAVRAS: redefinir o pc, restaurar de fabrica, resetar o windows, manter meus arquivos, formatar pelo proprio windows
FONTE: https://support.microsoft.com/help/12415
SINTOMA: a redefinição reinstala o Windows, mantendo os arquivos pessoais ou removendo tudo; nos dois casos programas e configurações saem.
CORRIGIR: antes, faça backup e anote a chave do BitLocker; escolha "Manter meus arquivos" ou "Remover tudo" e o download pela nuvem ou a reinstalação local.
CONFIRMAR: só depois de tentar reparo e restauração do sistema.
EVITAR: iniciar sem backup, mesmo na opção que mantém arquivos.

## N64 | Backup dos arquivos
PALAVRAS: como fazer backup, historico de arquivos, copia de seguranca, imagem do sistema, nao perder fotos
SINTOMA: um único disco falha sem aviso; backup é ter outra cópia fora dele.
CORRIGIR: copie documentos, fotos e saves para um disco externo e, se puder, para a nuvem; o Histórico de Arquivos faz cópias periódicas; para imagem completa há programas dedicados.
CONFIRMAR: restaure um arquivo de teste de vez em quando.
EVITAR: deixar a única cópia no mesmo disco, ou o disco de backup sempre conectado.

## N65 | Ativação do Windows depois de trocar peças
PALAVRAS: windows nao ativado, ativacao, trocou a placa mae, reativar windows, chave do produto
FONTE: https://support.microsoft.com/en-us/help/20530
CONFIRMAR: veja em Configurações, Sistema, Ativação; a edição instalada (Home ou Pro) precisa ser a mesma da licença.
CORRIGIR: antes da troca, vincule a conta Microsoft à licença; depois use a solução de problemas de ativação e informe que houve mudança de hardware, ou digite a sua chave.
EVITAR: "ativadores": são ilegais e costumam trazer malware.

## N66 | Relógio errado
PALAVRAS: hora errada, data errada, sincronizar relogio, fuso horario, certificado invalido por data
FONTE: https://support.microsoft.com/en-us/article/dfaa7122-479f-5b98-2a7b-fa0b6e01b261
SINTOMA: data errada causa erro de certificado em sites e falha de login em jogos.
CORRIGIR: Configurações, Hora e idioma, Data e hora: ligue o ajuste automático, confira o fuso e sincronize.
CONFIRMAR: se a hora zera toda vez que o PC é desligado da tomada, a bateria CR2032 da placa-mãe pode estar fraca.
EVITAR: deixar a data errada "para contornar" licença de programa.

## N67 | Suspender, hibernar ou desligar
PALAVRAS: diferenca entre suspender e hibernar, hibernacao, inicializacao rapida, desligar ou suspender
FONTE: https://support.microsoft.com/help/13770
SINTOMA: suspender mantém a sessão na memória e volta rápido; hibernar grava no disco, gasta menos e volta mais devagar.
CORRIGIR: pausa curta, suspenda; longa em notebook, hiberne; para limpar o estado, use Reiniciar.
CONFIRMAR: a opção de hibernar pode estar oculta nas configurações de energia.
EVITAR: puxar da tomada com o PC suspenso.

## N68 | Proteger as contas
PALAVRAS: conta invadida, verificacao em duas etapas, phishing, golpe, senha vazou, passkey
FONTE: https://support.microsoft.com/en-us/help/12408
CORRIGIR: ligue a verificação em duas etapas, prefira chave de acesso ou aplicativo autenticador, mantenha dados de recuperação atualizados e use senha única por serviço.
CONFIRMAR: confira o endereço da página antes de digitar a senha; a entrada da Microsoft é em login.live.com.
EVITAR: informar código recebido a alguém: suporte verdadeiro não pede. Se caiu em golpe, troque a senha em outro aparelho.

## N69 | Integridade da Memória e driver incompatível
PALAVRAS: integridade da memoria, isolamento de nucleo, driver nao pode ser carregado, driver incompativel, vbs
ACHADOS: drv.unsigned
FONTE: https://support.microsoft.com/help/4526424
SINTOMA: a proteção bloqueia drivers vulneráveis ou antigos e o Windows avisa que não pode carregar.
CORRIGIR: procure versão nova do driver no Windows Update ou no fabricante; remova o programa antigo que o instalou.
CONFIRMAR: exige virtualização ligada na BIOS.
EVITAR: desligar a proteção como primeira saída: é redução de segurança, não correção.

## N70 | Visualizador de Eventos e Monitor de Confiabilidade
PALAVRAS: visualizador de eventos, como ver os erros, monitor de confiabilidade, logs do windows, eventvwr
CONFIRMAR: o Monitor de Confiabilidade (perfmon /rel) mostra falhas por dia, em linguagem simples; no Visualizador de Eventos, veja Logs do Windows, Sistema e Aplicativo, no horário do problema.
CORRIGIR: anote origem, ID do evento e horário; o que se repete junto do sintoma é a pista.
EVITAR: se assustar com avisos isolados: um Windows saudável também registra erros.

## N71 | Gerenciador de Tarefas e Monitor de Recursos
PALAVRAS: gerenciador de tarefas, monitor de recursos, o que esta usando meu pc, resmon, desempenho
CONFIRMAR: na aba Desempenho veja CPU, memória, disco e GPU durante o problema; em Processos, ordene pela coluna que está alta; o Monitor de Recursos (resmon) mostra arquivos e conexões por processo.
CORRIGIR: aja sobre o programa responsável, não sobre o número total.
EVITAR: encerrar processos do sistema que você não conhece.

## N72 | Erros de DLL ausente ou 0xc000007b
PALAVRAS: dll nao encontrada, msvcp140, vcruntime140, 0xc000007b, visual c++, jogo nao abre falta arquivo
ACHADOS: stab.app
FONTE: https://learn.microsoft.com/cpp/windows/latest-supported-vc-redist
CAUSAS: pacote Visual C++ ausente ou corrompido, ou mistura de versões de 32 e 64 bits.
CORRIGIR: instale os pacotes Visual C++ x64 e x86 mais novos, baixados da página da Microsoft; repare o programa ou verifique os arquivos do jogo.
EVITAR: baixar DLL avulsa de sites: é fonte comum de malware.
