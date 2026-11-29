# Guia de Code Review — Arcana (Central de Jogos para TV)

## Idioma e tom
- Escreva todos os comentários de revisão e resumos em **português do Brasil (pt-BR)**.
- Seja objetivo, construtivo e explique brevemente o **porquê** de cada recomendação (este repositório também serve como ambiente de aprendizado de boas práticas de engenharia).

## 1. Performance e fluidez em Smart TVs (60fps)
- Priorize baixa latência e bundle leve (o launcher deve permanecer abaixo de 30 KB no total).
- Sinalize efeitos CSS custosos em GPUs fracas de TV, como `backdrop-filter`, animações contínuas em `filter: drop-shadow(...)` ou animações infinitas em SVGs grandes.
- Prefira animações compostas por GPU (`transform` e `opacity`) e respeite `@media (prefers-reduced-motion: reduce)`.
- Exija fallback de unidades modernas quando relevante (ex.: `height: 100vh;` antes de `height: 100dvh;`).
- Garanta que ao sair de um jogo no launcher, o `iframe` e timers/áudios sejam limpos para não vazar memória na TV.

## 2. Zero dependências externas sem aprovação
- Rejeite novos `<script src="https://...">`, `<link href="https://...">` ou pacotes `npm` adicionados sem justificativa explícita no PR.
- Todos os recursos de runtime (CSS, JS, bibliotecas de jogo) devem ser locais ou vendorizados dentro do módulo do jogo.

## 3. Arquitetura e separação de responsabilidades
- Mantenha a lógica da **tela da TV (Host)** separada da lógica da **tela do jogador (Controller)** (ex.: `tv-host.js` vs `phone-controller.js`).
- Prefira ES Modules nativos com grafo de dependências sem ciclos, evitando variáveis globais implícitas em `window`.
- Cada jogo deve permanecer isolado em `games/<id>/` e registrado em `games.json` sem exigir acoplamento específico no launcher.

## 4. Rede P2P (PeerJS) e segurança
- Otimize o tráfego de rede: envie apenas eventos e deltas necessários, nunca reenvie o estado inteiro sem necessidade.
- Sempre valide mensagens/payloads recebidos de conexões P2P (tipos esperados, campos obrigatórios e limites de texto).
- Previna XSS ao renderizar textos enviados por jogadores (use `textContent` ou `escapeHtml`).

## 5. Experiência em TV (controle remoto e acessibilidade)
- Elementos interativos na TV devem ter `:focus-visible` nítido a distância de sofá.
- Verifique suporte às teclas de controle remoto (`Arrow*`, `Enter`, `Escape`, `BrowserBack`, `XF86Back`).

## 6. Testes e validação
- Toda lógica pura nova (estados, validações, utilitários, protocolo de mensagens) deve vir acompanhada de testes unitários em `tests/` rodando com `node --test`.
- Confirme que `npm run ci` (`npm run check && npm test`) passa sem erros.
