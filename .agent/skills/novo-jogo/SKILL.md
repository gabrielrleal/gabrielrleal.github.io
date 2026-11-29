---
name: novo-jogo
description: >-
  Guia padronizado para criar, integrar e validar um novo jogo na central
  Arcana (TV + Celular). Use esta skill sempre que o usuário pedir para
  criar ou adicionar um novo jogo em games/ e registrá-lo em games.json.
---

# Criar um Novo Jogo na Central Arcana

Siga este procedimento sempre que adicionar um novo jogo à central Arcana, garantindo compatibilidade com Smart TVs (60fps + controle remoto), zero dependências externas e aprovação automática no CI.

## 1. Estrutura obrigatória de arquivos

Crie uma pasta isolada em `games/<id>/` (com `<id>` em lowercase e hífens, ex.: `games/quiz/`):

```text
games/<id>/
├── index.html              # Apenas HTML semântico (landing, #screen-tv, #screen-phone)
├── <id>.css                # Estilos locais (cacheável pela TV; fallback 100vh antes de 100dvh)
├── game-state.js           # Máquina de estados pura (UMD ou ESM) testável em Node
└── js/
    ├── data.js             # Constantes, baralhos/perguntas, timers e bots de teste
    ├── protocol.js         # Validação/sanitização de payloads P2P e deltas mínimos
    ├── tv-host.js          # Lógica exclusiva da TV (Host)
    ├── phone-controller.js # Lógica exclusiva do Celular (Controller)
    └── main.js             # Bootstrap (<script type="module" src="./js/main.js">)
```

## 2. Registro no catálogo (`games.json`)

Adicione uma entrada válida em `games.json` (sem IDs duplicados):

```json
{
  "id": "<id>",
  "title": "Nome do Jogo",
  "description": "Descrição curta para o card na TV.",
  "icon": "🎲",
  "path": "./games/<id>/index.html",
  "enabled": true
}
```

> Use `"enabled": false` enquanto o jogo estiver em desenvolvimento se não quiser exibi-lo na TV ainda.

## 3. Regras obrigatórias de TV, Rede e Integração

1. **Integração com o Launcher (`arcana:close`):**
   - Forneça botão `← Central` e trate `Escape`, `BrowserBack` e `XF86Back` enviando `window.parent.postMessage({ type: 'arcana:close' }, targetOrigin)`.
   - Limpe `setInterval`, `setTimeout`, conexões PeerJS e áudio ao sair para não vazar memória na TV.
2. **Performance 60fps em Smart TVs:**
   - **Zero CDN:** não adicione `<script src="https://...">` nem `<link href="https://...">` (o CI bloqueia).
   - Evite `backdrop-filter`, animações em `filter: drop-shadow(...)` e animações infinitas em SVGs grandes. Prefira `transform` e `opacity`, com suporte a `@media (prefers-reduced-motion: reduce)`.
   - Use `defer` em eventuais bibliotecas vendorizadas em `games/<id>/vendor/`.
3. **Controle remoto:**
   - Destaque `:focus-visible` nítido (outline visível à distância de sofá) e dê foco inicial automático no botão principal da TV.
4. **Rede P2P (quando multiplayer):**
   - Separe estritamente Host (`tv-host.js`) e Controller (`phone-controller.js`).
   - Valide e sanitize todos os payloads em `js/protocol.js` e trafegue apenas eventos/deltas mínimos.
   - Sempre use `textContent` ou `escapeHtml` ao renderizar texto de jogadores (prevenção de XSS).
5. **Modo Teste Rápido com Bots:**
   - Inclua opção de preencher com bots no lobby da TV para permitir validação rápida sem múltiplos celulares.

## 4. Testes e Validação obrigatória

1. Crie testes unitários em `tests/<id>.test.js` (usando `node:test` e `node:assert/strict`, zero dependências) cobrindo máquina de estados, protocolo/validações e utilitários puros.
2. Execute o pipeline completo local:
   ```bash
   npm run ci
   ```
   Verifique que `scripts/ci-check.js` (catálogo, orçamento do launcher, zero-CDN, sintaxe JS e ESM) e `npm run test:coverage` (piso mínimo de cobertura) passam 100%.
3. Valide o jogo rodando em servidor HTTP local (`python3 -m http.server 4174`), testando abertura pelo launcher, fluxo da TV com bots, zero erros de console e zero HTTP 404.
4. Abra o Pull Request usando o fluxo GitHub Flow (`feat/<id>`) referenciando a Issue (`Closes #<num>`).
