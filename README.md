# Alchemy Tweaks (Electron)

Otimizador de Windows para PCs gamer: 139 tweaks com risco explícito e reversão por snapshot, diagnóstico de rede,
scan de USB, atualização de apps via winget, ajustes avançados por jogo (prioridade, CFG, MTU, firewall, QoS),
benchmark antes/depois, documentação dos comandos de cada tweak e tema claro/escuro.

```
npm install
npm start          # precisa de administrador para aplicar alterações (o app oferece reiniciar elevado)
npm test           # sintaxe dos 139 tweaks + winget + avançado + firewall/QoS (nada é escrito no sistema)
ELECTRON_RUN_AS_NODE=1 node tools/test-bench.js   # roda o benchmark real (~8 s)
```

## Estrutura
| Pasta | O que é |
|---|---|
| `src/main.js` | processo principal: janela, IPC, logs, estado dos tweaks aplicados |
| `src/engine.js` | monta/roda scripts PowerShell (prelude de snapshot + blocos Apply/Remove) |
| `src/net.js` `usb.js` `apps.js` `advanced.js` `firewall.js` `bench.js` `system.js` | rede, USB, winget, ajustes avançados, firewall/QoS, benchmark e hardware |
| `src/renderer/` | interface (páginas em `pages/`) |
| `data/tweaks.json` | os 139 tweaks extraídos do `.ps1` original (`npm run extract` regera) |
| `data/prelude.ps1` | helpers de rollback (corrigido: o original gravava strings do registro como `{"Length":n}`) |
| `data/usb-db.json` | banco VID/DID de controladores USB |

Escritas no sistema sempre: pedem confirmação, salvam o valor original (`%ProgramData%\AlchemyTweaks\state\rollback-state.json`)
e verificam o resultado. Captura de tela para testes: `ALCHEMY_SHOT=arquivo.png npm start`.
