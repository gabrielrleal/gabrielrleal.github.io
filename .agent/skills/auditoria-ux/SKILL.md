---
name: auditoria-ux
description: >-
  Guia padronizado para auditoria completa de usabilidade (UX/UI) dos jogos da
  central Arcana em viewport de TV (1080p/720p via iframe) e Celular (390x844
  e 390x480 com teclado virtual simulado). Use sempre que o usuário pedir
  auditoria de UX/UI, playtest completo ou fechamento de versão de um jogo.
---

# Auditoria de UX/UI Pré-Release — Arcana

Use este procedimento para auditar um jogo da central Arcana ponta a ponta antes de fechar uma versão, sem editar código precipitadamente.

## Execução independente ("Client Agent")
- Em fechamentos de versão ou após PRs grandes, rode esta auditoria preferencialmente em um **subagente ou sessão limpa** sem acesso ao diff nem ao racional de implementação.
- Avalie apenas o jogo rodando no servidor local como um jogador final real (TV + Celular), evitando o viés de quem escreveu o código testar apenas o caminho feliz esperado.

## 1. Preparação
1. Sincronize a `main` atualizada (`git checkout main && git pull --ff-only origin main`).
2. Mapeie os arquivos do jogo em `games/<id>/` e leia os fluxos de TV (`tv-host.js`), Celular (`phone-controller.js`), protocolo (`protocol.js`), CSS (`<id>.css`) e ponto de entrada (`index.html` / `main.js`).
3. Caso o módulo use CSS pré-compilado sem etapa de build (ex.: `tailwind.local.css`), verifique se há classes utilitárias ou arbitrárias usadas no HTML/JS que estejam ausentes no CSS compilado.

## 2. Teste ao vivo no navegador (sem cache)
Suba um servidor HTTP local enviando `Cache-Control: no-store` para garantir que `.js` e `.css` não sejam servidos do cache do navegador, e teste os dois lados em sessão real (com bots/P2P):

- **TV (`1920×1080` e `1280×720`) aberta dentro do iframe da Central Arcana (`/`):**
  - Presença e funcionamento do botão `← Central` (inclusive na Landing) e retorno limpo do foco para a Central.
  - Navegação completa por controle remoto (`Arrow*`, `Enter`, `Escape`/`BrowserBack`), `:focus`/`:focus-visible` nítidos e foco automático no CTA principal de cada fase.
  - Clareza do QR Code e da URL gerada (confirmando que aponta para `./games/<id>/index.html?sala=...`, e não para a raiz da Central).
  - Legibilidade de fontes, contraste à distância de sofá, ausência de cortes horizontais/verticais de texto e ritmo das revelações/placar.
- **Celular (`390×844` e `390×480` simulando teclado virtual aberto):**
  - Zero overflow horizontal (`scrollWidth <= 390`).
  - Ergonomia com uma mão: botões principais acessíveis/visíveis com teclado aberto, campos sem esmagamento, alvos de toque `>= 44px` e clareza do passo atual.
  - Confirmação em ações irreversíveis (ex.: votação em duas etapas), feedbacks claros de erro/envio (sem códigos técnicos como `peer-unavailable`), saída limpa do lobby liberando assento na TV, reconexão após reload e queda do host.
  - Facilidade de baixar/compartilhar artefatos finais (ex.: carta 9:16).
- Confirme **zero erros de console** e **zero HTTP 404** em ambos os viewports; encerre o servidor local ao concluir.

## 3. Diagnóstico priorizado (sem editar código ainda)
Apresente ao usuário o diagnóstico consolidado em 3 grupos:
- **🔴 Críticos / atritos claros de usabilidade** (bugs funcionais, bloqueios de fluxo, cortes/quebras de layout ou falhas graves de rede/foco)
- **🟡 Polimento rápido de alto impacto** (melhorias de contraste, ritmo, tipografia e ergonomia fecháveis em 1 lote)
- **🔵 Ideias legais para o futuro (Backlog)** (expansões e melhorias não bloqueantes)

## 4. Registro e implementação
1. Aguarde o usuário escolher quais itens entram no fechamento e quais vão para o Backlog.
2. Use a skill `criar-issue` para registrar as Issues escolhidas no GitHub e atualize os cards no Kanban **Arcana Roadmap**.
3. Só então crie a branch e implemente seguindo `.agent/rules/workflow.md`, `.agent/rules/performance.md` e validando com `npm run ci` + navegador sem cache.
