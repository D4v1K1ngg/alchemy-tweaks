# Alchemy Tweaks (Electron)

Otimizador de Windows para PCs gamer: 139 tweaks com risco explícito e reversão por snapshot, diagnóstico de rede,
scan de USB, atualização de apps via winget e ajustes avançados por jogo.

```
npm install
npm start          # precisa de administrador para aplicar alterações (o app oferece reiniciar elevado)
npm test           # sintaxe dos 139 tweaks + parser do winget + módulo avançado (nada é escrito no sistema)
```

## Estrutura
| Pasta | O que é |
|---|---|
| `src/main.js` | processo principal: janela, IPC, logs, estado dos tweaks aplicados |
| `src/engine.js` | monta/roda scripts PowerShell (prelude de snapshot + blocos Apply/Remove) |
| `src/net.js` `usb.js` `apps.js` `advanced.js` `system.js` | módulos de rede, USB, winget, ajustes avançados e hardware |
| `src/renderer/` | interface (páginas em `pages/`) |
| `data/tweaks.json` | os 139 tweaks extraídos do `.ps1` original (`npm run extract` regera) |
| `data/prelude.ps1` | helpers de rollback (corrigido: o original gravava strings do registro como `{"Length":n}`) |
| `data/usb-db.json` | banco VID/DID de controladores USB |

Escritas no sistema sempre: pedem confirmação, salvam o valor original (`%ProgramData%\AlchemyTweaks\state\rollback-state.json`)
e verificam o resultado. Captura de tela para testes: `ALCHEMY_SHOT=arquivo.png npm start`.
