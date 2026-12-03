## N91 | Aumentar a memória RAM
PALAVRAS: comprar mais ram, upgrade de memoria, qual memoria compativel, misturar pentes
CONFIRMAR: modelo da placa-mãe, tipo (DDR4 ou DDR5), slots livres e a lista de compatibilidade do fabricante.
CORRIGIR: prefira um kit completo em canal duplo; instale com o PC desligado e fora da tomada; depois confira a velocidade e teste a memória.
EVITAR: misturar kits e esperar que o perfil XMP/EXPO fique estável. Com quatro pentes a velocidade máxima pode cair.

## N92 | Instalar um SSD e clonar o Windows
PALAVRAS: instalar ssd, clonar disco, trocar hd por ssd, nvme novo nao aparece
CONFIRMAR: o tipo de encaixe (M.2 NVMe, M.2 SATA ou SATA) que a placa aceita.
CORRIGIR: disco novo precisa ser inicializado (GPT) e formatado no Gerenciamento de Disco; para clonar, use a ferramenta do fabricante; instalação limpa evita herdar problemas.
EVITAR: formatar o disco errado: confira tamanho e modelo antes.

## N93 | Trocar a placa de vídeo
PALAVRAS: trocar placa de video, nova gpu, instalar placa nova, fonte aguenta
CONFIRMAR: potência e conectores da fonte, comprimento no gabinete.
CORRIGIR: desligue e tire da tomada; troque a placa, ligue os cabos da fonte até o fim e instale o driver novo; troca de marca pede remover o driver antigo.
EVITAR: adaptadores de energia duvidosos e cabo mal encaixado, que pode aquecer.

## N94 | PC não liga ou não dá vídeo
PALAVRAS: pc nao liga, nao da video, luzes acendem mas sem imagem, bipes, debug led
CAUSAS: energia, cabo do monitor na saída errada, memória mal encaixada, BIOS que não reconhece peça nova.
CONFIRMAR: luzes de diagnóstico ou bipes e o manual da placa-mãe.
CORRIGIR: fora da tomada, reencaixe memória e placa; teste um pente; limpe a CMOS conforme o manual. A primeira inicialização após trocar a memória pode demorar.
EVITAR: mexer com o PC energizado ou abrir a fonte.

## N95 | Fluxo de ar do gabinete
PALAVRAS: fluxo de ar, onde colocar ventoinhas, gabinete quente, pressao positiva
ACHADOS: hw.fans
CORRIGIR: entrada na frente ou embaixo, saída atrás e em cima; filtros limpos; cabos fora do caminho; PC longe de parede e de nicho fechado.
CONFIRMAR: compare as temperaturas em jogo antes e depois.
EVITAR: todas as ventoinhas soprando para o mesmo ambiente fechado.

## N96 | Configurações da BIOS que importam
PALAVRAS: o que ativar na bios, virtualizacao, svm, c-states, bios padrao
CONFIRMAR: anote o estado atual antes de mudar.
CORRIGIR: úteis: perfil de memória XMP/EXPO, Resizable BAR, virtualização (se usar máquinas virtuais ou Integridade da Memória) e boot UEFI. Se algo der errado, carregue os padrões.
EVITAR: desligar economias do processador ou mexer em voltagem por tutorial.

## N97 | Processador com núcleos "estacionados" e clocks baixos
PALAVRAS: core parking, nucleos estacionados, clock baixo parado, desestacionar nucleos
SINTOMA: reduzir clock e pausar núcleos quando não há carga é normal e economiza energia; sob carga eles voltam.
CONFIRMAR: o que importa é o clock durante o jogo.
CORRIGIR: plano equilibrado e drivers do chipset em dia; em AMD com cache 3D de dois blocos, mantenha o Modo de Jogo.
EVITAR: ferramentas que forçam tudo no máximo sem medir ganho.

## N98 | Rede por cabo presa em 100 Mbps
PALAVRAS: internet limitada em 100 mega, link 100mbps, cabo de rede, velocidade menor que o plano
CONFIRMAR: em Configurações, Rede, veja a velocidade do link; 100 Mbps com porta gigabit aponta para cabo, porta ou roteador.
CORRIGIR: troque o cabo por Cat 5e ou melhor, outra porta; atualize o driver da placa.
EVITAR: forçar velocidade e duplex manualmente.

## N99 | VPN, firewall e tipo de NAT em jogos
PALAVRAS: nat restrito, nat estrito, nao consigo entrar na partida, vpn atrapalha jogo, abrir portas
CONFIRMAR: teste sem VPN; veja se o jogo informa o tipo de NAT.
CORRIGIR: permita o jogo no firewall do Windows; no roteador, ligue UPnP ou encaminhe só as portas que o jogo pede.
EVITAR: desligar o firewall ou expor o PC inteiro (DMZ).

## N100 | Navegador lento
PALAVRAS: chrome, navegador lento, chrome pesado, extensoes, muitas abas, edge travando
CAUSAS: extensões demais, abas ativas, cache problemático, perfil corrompido.
CONFIRMAR: teste em janela anônima, sem extensões.
CORRIGIR: remova extensões que não usa, atualize o navegador, limpe o cache do site com problema, ligue a suspensão de abas.
EVITAR: extensões "aceleradoras" desconhecidas, que costumam ser propaganda.

## N101 | Golpes e programas indesejados
PALAVRAS: propaganda no windows, programa que apareceu sozinho, pop up, otimizador milagroso, aviso falso de virus
ACHADOS: sec.av
CONFIRMAR: veja programas instalados recentemente e extensões do navegador.
CORRIGIR: desinstale o que não reconhece, faça verificação com o antivírus e redefina o navegador se a página inicial mudou.
EVITAR: ligar para números de "suporte" que aparecem em pop-up ou instalar o que o aviso pede.
