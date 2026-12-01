## N25 | Travadas e engasgos em jogos
PALAVRAS: stutter, travadinhas, engasgo, fps instavel, 1% low baixo, jogo travando
CAUSAS: compilação de shaders na primeira vez, disco lento ou cheio, memória cheia, programas em segundo plano, temperatura, limite do processador.
CONFIRMAR: capture no app: compare FPS médio com 1% low e veja temperatura, memória e uso no momento da travada.
CORRIGIR: mude uma coisa por vez e capture a mesma cena; instale o jogo em SSD; feche gravadores e navegadores; atualize driver e jogo.
EVITAR: aplicar vários ajustes juntos: não dá para saber o que ajudou ou piorou.

## N26 | Gargalo: processador ou placa de vídeo
PALAVRAS: gargalo, bottleneck, gpu em baixo uso, cpu limitando, o que fazer upgrade
CONFIRMAR: placa de vídeo perto de 100% indica limite na placa; placa folgada com FPS baixo indica processador, memória ou limite de FPS. Baixar a resolução quase não muda o FPS quando o limite é o processador.
CORRIGIR: no limite da placa, reduza resolução ou efeitos ou use upscaling; no do processador, reduza distância de visão e simulação.
EVITAR: comprar peça sem medir no jogo que importa. Calculadoras de gargalo na internet não medem nada.

## N27 | Otimizações para jogos em janela (Windows 11)
PALAVRAS: jogo em janela, janela sem bordas, latencia em janela, flip model, auto hdr
FONTE: https://support.microsoft.com/en-us/topic/3f006843-2c7e-4ed0-9a5e-f9389e535952
SINTOMA: a opção passa jogos DirectX 10 e 11 em janela para o modo de apresentação moderno, reduzindo latência e permitindo VRR e Auto HDR em telas compatíveis.
CORRIGIR: Configurações, Sistema, Tela, Elementos gráficos. Ligar o Auto HDR liga esta opção junto.
EVITAR: manter ligada em jogo antigo que passar a mostrar artefatos.

## N28 | Agendamento de GPU por hardware e taxa variável
PALAVRAS: hags, hardware accelerated gpu scheduling, vrr, gsync, freesync, tela rasgando
FONTE: https://devblogs.microsoft.com/directx/updates-in-graphics-and-gaming/
SINTOMA: o HAGS passa parte do agendamento da placa para o próprio hardware, aliviando o processador; só aparece com placa e driver compatíveis. VRR sincroniza a tela com o jogo em monitor compatível.
CONFIRMAR: o ganho varia: compare no seu jogo. Mudar o HAGS exige reiniciar.
CORRIGIR: ative VRR no monitor, no driver e no Windows quando houver tela rasgando.
EVITAR: esperar mais FPS médio garantido.

## N29 | Monitor abaixo da taxa de atualização
PALAVRAS: 60hz, monitor 144hz, 165hz, taxa de atualizacao, tela nao esta fluida
ACHADOS: drv.refresh
FONTE: https://support.microsoft.com/article/c8ea729e-0678-015c-c415-f806f04aae5a
CORRIGIR: Configurações, Sistema, Tela, Tela avançada, escolha a taxa do monitor. Taxas com asterisco mudam também a resolução.
CONFIRMAR: se a taxa não aparece, confira cabo, porta usada na placa, modo no menu do monitor e driver.
EVITAR: ligar o monitor na saída da placa-mãe quando há placa de vídeo dedicada.

## N30 | Modo de Jogo, gravação e sobreposições
PALAVRAS: game mode, modo de jogo, xbox game bar, gravacao em segundo plano, overlay consumindo fps
CAUSAS: gravação em segundo plano e várias sobreposições ao mesmo tempo gastam processador e placa e podem causar conflito.
CORRIGIR: deixe o Modo de Jogo ligado; desligue a gravação contínua que você não usa; mantenha só uma sobreposição.
CONFIRMAR: capture antes e depois no mesmo trecho.
EVITAR: remover componentes do Xbox se usa jogos da loja da Microsoft.

## N31 | Limitar FPS e latência
PALAVRAS: input lag, atraso, limitar fps, vsync, reflex, anti lag
CAUSAS: com a placa no limite, a fila de quadros aumenta o atraso; VSync sem taxa variável também pode atrasar.
CORRIGIR: use a redução de latência do jogo (NVIDIA Reflex, AMD Anti-Lag) quando houver; em tela com VRR, limite o FPS um pouco abaixo da taxa do monitor.
EVITAR: tratar ajustes de registro como solução de latência sem medir.

## N32 | Desempenho caiu depois de uma atualização
PALAVRAS: fps caiu, piorou depois de atualizar, driver novo pior, windows update piorou
CONFIRMAR: compare capturas antes e depois no app e veja o que mudou na data (driver, Windows, jogo).
CORRIGIR: no Gerenciador de Dispositivos use "Reverter driver"; instale a versão anterior pelo site do fabricante; atualizações do Windows podem ser removidas no histórico quando houver essa opção.
EVITAR: bloquear o Windows Update de vez.

## N33 | Overclock e undervolt
PALAVRAS: overclock, undervolt, afterburner, instavel depois de overclock
ACHADOS: stab.whea, stab.gpu
SINTOMA: ganho depende do chip; instabilidade pode aparecer só dias depois.
CORRIGIR: ao primeiro travamento, tela azul ou erro WHEA, volte tudo ao padrão.
EVITAR: aumentar voltagem seguindo valores de terceiros. Pode danificar peças e afetar a garantia; o app não orienta esse ajuste.
