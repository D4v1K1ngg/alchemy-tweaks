## N82 | Verificar arquivos do jogo
PALAVRAS: verificar integridade, arquivos do jogo corrompidos, textura faltando, jogo quebrado na steam
ACHADOS: stab.app
FONTE: https://help.steampowered.com/faqs/view/0C48-FCBD-DA71-93EB
SINTOMA: texturas ou conteúdo faltando e fechamentos podem ser arquivos danificados.
CORRIGIR: na Steam, Propriedades do jogo, Arquivos instalados, verificar integridade; outras lojas têm opção parecida (Verificar ou Reparar).
CONFIRMAR: se sempre falhar a verificação, olhe a saúde do disco.
EVITAR: apagar a pasta do jogo sem salvar os saves.

## N83 | DLSS, FSR e XeSS (upscaling)
PALAVRAS: dlss, fsr, xess, upscaling, resolucao dinamica, qualidade ou desempenho
SINTOMA: o jogo renderiza em resolução menor e reconstrói a imagem; ganha FPS quando o limite é a placa de vídeo.
CORRIGIR: comece em "Qualidade"; use "Desempenho" em 4K ou se faltar FPS.
CONFIRMAR: se o FPS não muda, o limite é o processador.
EVITAR: esperar ganho em jogo limitado pela CPU.

## N84 | Geração de quadros e latência
PALAVRAS: frame generation, geracao de quadros, multi frame generation, reflex, fps alto mas atrasado
FONTE: https://www.nvidia.com/en-au/geforce/news/reflex-2-even-lower-latency-gameplay-with-frame-warp/
SINTOMA: quadros gerados aumentam a fluidez, não a resposta aos comandos, e podem somar atraso; o Reflex reduz a latência.
CORRIGIR: use com Reflex ligado e FPS base já confortável.
CONFIRMAR: compare a sensação no jogo, não só o contador.
EVITAR: geração de quadros em jogo competitivo se o atraso incomodar.

## N85 | Resizable BAR e Smart Access Memory
PALAVRAS: resizable bar, rebar, smart access memory, above 4g decoding
SINTOMA: permite o processador acessar toda a memória da placa de uma vez; o ganho varia por jogo.
CONFIRMAR: o diagnóstico do app e o programa da placa mostram se está ativo.
CORRIGIR: na BIOS, ligue Above 4G Decoding e Re-Size BAR (os nomes variam), com boot UEFI e BIOS e driver atuais.
EVITAR: mudar o modo de boot só por isso, sem backup.

## N86 | Compilação de shaders
PALAVRAS: shader cache, compilando shaders, travadas na primeira vez, engasgo em area nova
SINTOMA: engasgos ao ver efeitos novos, que diminuem ao repetir a área; comum após trocar de driver ou atualizar o jogo.
CORRIGIR: espere a pré-compilação terminar; mantenha o cache de shaders ligado e com espaço no disco.
CONFIRMAR: repita o mesmo trecho e compare capturas.
EVITAR: limpar o cache de shaders como "otimização" rotineira: ele será recriado, com engasgos.

## N87 | Anti-cheat e jogo que não abre
PALAVRAS: anti cheat, vanguard, easy anti cheat, battleye, jogo nao abre erro de anticheat
CAUSAS: anti-cheat desatualizado ou corrompido, driver de ferramenta em conflito, requisitos como Secure Boot ou TPM.
CONFIRMAR: leia o código exato do erro no site do jogo.
CORRIGIR: reinstale o anti-cheat pelo reparo do jogo, feche programas de monitoramento e overclock, atualize Windows e driver.
EVITAR: qualquer "bypass": leva a banimento.

## N88 | Gravar e transmitir sem perder muito FPS
PALAVRAS: obs, gravar gameplay, live perde fps, nvenc, stream travando
CONFIRMAR: veja se o codificador usado é o da placa de vídeo e o uso de GPU durante a gravação.
CORRIGIR: use o codificador por hardware (NVENC, AMF ou Quick Sync), reduza resolução ou quadros da saída e limite o FPS do jogo para sobrar folga.
EVITAR: codificar na CPU em processador já no limite.

## N89 | Jogo instalado em HD ou disco cheio
PALAVRAS: esta no hd, jogo no hd, carregamento lento, mover jogo para ssd, textura demora a aparecer
ACHADOS: disk.free
CORRIGIR: mova o jogo para um SSD pela própria loja; deixe espaço livre para atualizações, que podem precisar de várias vezes o tamanho do patch.
CONFIRMAR: veja a unidade do jogo na tela Jogos do app.
EVITAR: mover a pasta na mão sem avisar a loja.

## N90 | Configurações gráficas que mais pesam
PALAVRAS: o que reduzir nos graficos, ray tracing, sombras, qual configuracao pesa mais, ganhar fps no jogo
SINTOMA: ray tracing, sombras, efeitos volumétricos e resolução costumam pesar na placa; distância de visão e multidões pesam no processador.
CORRIGIR: mude uma opção por vez e meça o mesmo trecho; reduza primeiro as de maior custo e menor diferença visual.
EVITAR: copiar configuração de outra pessoa sem medir.
