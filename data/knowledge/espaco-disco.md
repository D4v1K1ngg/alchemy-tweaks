## N102 | O que ocupa o disco do Windows
PALAVRAS: pasta windows grande, winsxs, pasta installer, driverstore, o que ocupa o disco c
ACHADOS: disk.free
SINTOMA: a pasta Windows costuma ter dezenas de GB; WinSxS parece maior do que é, porque repete arquivos por ligação.
CORRIGIR: use a limpeza do próprio Windows (Armazenamento, Arquivos temporários) e a tela Espaço em disco do app.
CONFIRMAR: veja as maiores pastas na análise antes de decidir.
EVITAR: apagar à mão WinSxS, Installer, System32 ou DriverStore: quebra atualizações, desinstalações ou o sistema.

## N103 | AppData e caches de programas
PALAVRAS: appdata gigante, pasta appdata, cache de programa, local roaming
ACHADOS: disk.free
SINTOMA: AppData guarda configurações, saves e caches de cada programa e pode passar de dezenas de GB.
CORRIGIR: limpe o cache pelo próprio programa (navegador, launcher, editor) ou desinstale o que não usa.
CONFIRMAR: abra as subpastas maiores e identifique o programa pelo nome.
EVITAR: apagar a pasta inteira: perde configurações, logins e saves.

## N104 | Windows.old, hibernação e paginação
PALAVRAS: windows old, hiberfil sys, pagefile sys, arquivo de hibernacao, posso apagar pagefile
ACHADOS: disk.free, win.winold
SINTOMA: Windows.old é o sistema anterior; hiberfil.sys serve à hibernação; pagefile.sys é a memória virtual.
CORRIGIR: Windows.old sai em Configurações, Armazenamento; a hibernação se desliga nas opções de energia; a paginação se ajusta nas propriedades do sistema.
CONFIRMAR: só remova Windows.old se não for voltar à versão anterior.
EVITAR: apagar pagefile.sys ou hiberfil.sys como arquivos comuns.

## N105 | Arquivos duplicados e backups antigos
PALAVRAS: arquivos duplicados, backup antigo ocupando espaco, fotos repetidas, videos antigos de celular
ACHADOS: disk.free
SINTOMA: cópias de celular e backups antigos costumam repetir fotos e vídeos e ocupar muito.
CORRIGIR: junte tudo em um lugar, confira se há cópia em outro disco ou na nuvem e só então apague a repetida.
CONFIRMAR: abra alguns arquivos das duas cópias antes.
EVITAR: apagar a única cópia; nome igual não garante conteúdo igual.
