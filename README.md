# Alchemy Tweaks (Electron)

**Baixar:** [versão mais nova](https://github.com/D4v1K1ngg/alchemy-tweaks/releases/latest). O `Setup` se atualiza pelo próprio app (Ajuda → Atualizações); o `Portatil` não. Os executáveis não são assinados, então o Windows pode avisar antes de abrir.

**Publicar uma versão:** suba a versão no `package.json`, escreva a entrada em `data/novidades.json`, faça o commit e envie a tag `vX.Y.Z`.

Otimizador e diagnóstico geral de Windows para PCs gamer (analisa o PC, mostra achados com evidência e a correção de cada um): 139 tweaks com risco explícito e reversão por snapshot, diagnóstico de rede,
scan de USB, atualização de apps via winget, ajustes avançados por jogo (prioridade, CFG, MTU, firewall, QoS),
benchmark antes/depois, limpeza de memória/inicialização/apps, verificações de saúde, documentação dos comandos
de cada tweak e tema claro/escuro. Cada tweak tem selo de evidência (sem efeito comprovado / ganho pequeno / não recomendado);
os perfis só contêm tweaks com efeito real e sem perda de segurança.

```
npm install
npm start          # precisa de administrador para aplicar alterações (o app oferece reiniciar elevado)
npm run screens    # captura todas as telas (auditoria visual) em %TEMP%lchemy-shots
npm test           # sintaxe dos 139 tweaks + winget + avançado + firewall/QoS (nada é escrito no sistema)
ELECTRON_RUN_AS_NODE=1 node tools/test-bench.js   # roda o benchmark real (~8 s)
node tools/test-audit.js --winhealth             # auditorias + DISM CheckHealth real (somente leitura)
node tools/test-roundtrip.js 140 141 143 144      # APLICA e REVERTE de verdade e confere que o estado voltou (admin; use em PC de teste)
```

## Estrutura
| Pasta | O que é |
|---|---|
| `src/main.js` | processo principal: janela, IPC, logs, estado dos tweaks aplicados |
| `src/engine.js` | monta/roda scripts PowerShell (prelude de snapshot + blocos Apply/Remove) |
| `src/patches.js` | correções e tweaks novos sobre o `tweaks.json` (evidência, perfis, reversões, #140+) |
| `src/diagnostics.js` | diagnóstico geral somente leitura: disco, estabilidade, drivers/vídeo, Windows, processos, segurança, rede → achados + nota por área |
| `src/audit.js` | auditorias somente leitura: plano de energia (powercfg), memória avançada, link PCIe/Resizable BAR e serviços/tarefas |
| `src/winhealth.js` | saúde do Windows: verificação (DISM, SFC, CHKDSK online) separada dos reparos, que pedem confirmação |
| `src/recommend.js` | tweaks recomendados por hardware (notebook/desktop, HDD/SSD, RAM, GPU, Windows 10/11, Wi‑Fi) e por achado, com o motivo de cada um |
| `src/gamemode.js` | Modo Jogo automático: detecta o jogo, sobe a prioridade dele, reduz apps de segundo plano, alto desempenho e limpeza de standby; restaura tudo ao fechar (e após queda do app) |
| `src/lhm.js` | sensores avançados opcionais (LibreHardwareMonitor): temperatura da CPU, ventoinhas, placa-mãe, GPUs AMD/Intel. Instalar com `npm run get-sensors -- --yes` (vai para `vendor/`, fora do git). A v0.9.6 usa o driver PawnIO (não o WinRing0); a DLL não é assinada, então confira o SHA-256 gravado em `vendor/lhm/SOURCE.json`. Teste a leitura com `node tools/test-lhm.js` como administrador |
| `src/sensors.js` | GPU NVIDIA (nvidia-smi), clock/desempenho da CPU, resolução do timer, bateria e os testes de estresse térmico e latência |
| `src/housekeeping.js` | memória standby, inicialização, apps pré-instalados e verificações de saúde |
| `src/net.js` `usb.js` `apps.js` `advanced.js` `firewall.js` `bench.js` `system.js` | rede, USB, winget, ajustes avançados, firewall/QoS, benchmark e hardware |
| `src/renderer/` | interface (páginas em `pages/`) |
| `data/tweaks.json` | os 139 tweaks extraídos do `.ps1` original (`npm run extract` regera) |
| `data/prelude.ps1` | helpers de rollback (corrigido: o original gravava strings do registro como `{"Length":n}`) |
| `data/usb-db.json` | banco VID/DID de controladores USB |

Escritas no sistema sempre: pedem confirmação, salvam o valor original (`%ProgramData%\AlchemyTweaks\state\rollback-state.json`)
e verificam o resultado. Captura de tela para testes: `ALCHEMY_SHOT=arquivo.png npm start`.
