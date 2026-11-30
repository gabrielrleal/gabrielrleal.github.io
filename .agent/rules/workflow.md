# Regras de Fluxo de Trabalho e Qualidade — Arcana

## 1. GitHub Flow e Branches
- Nunca faça commit direto na `main`. Sempre sincronize a `main` (`git checkout main && git pull --ff-only origin main`) e crie uma branch nova por tarefa com prefixo semântico (`feat/`, `fix/`, `perf/`, `refactor/`, `chore/`).
- Use **Conventional Commits** em português (ex.: `feat(kukukaya): ...`, `fix(launcher): ...`).
- Abra o Pull Request padronizado via `gh pr create` referenciando a Issue (`Closes #<num>`) quando aplicável.
- **Nunca faça merge automático na `main`:** pare no PR pronto com CI verde para aprovação humana.
- Em tarefas autônomas (`/goal`, `/schedule` ou agente na nuvem), trabalhe apenas em Issues marcadas com a label `ready-for-ai`.

## 2. Validação obrigatória antes de abrir PR
- Execute sempre `npm run ci` (`npm run check` + `npm run test:coverage`) e confirme 100% de aprovação.
- Quando houver alteração visual, de navegação ou de fluxo de jogo, valide no navegador real em servidor HTTP local confirmando **zero erros de console** e **zero HTTP 404**.

## 3. Testes unitários
- Toda alteração em arquivos JS de lógica (`launcher.js`, `games/**/*.js` exceto `vendor/`, `scripts/**/*.js`) deve incluir ou atualizar testes em `tests/*.test.js` usando `node:test` e `node:assert/strict` (zero dependências externas).
- Só utilize a label `no-tests-needed` para exceções justificadas (ex.: ajuste puramente visual/CSS ou texto).

## 4. Segurança e Controle Remoto (TV)
- Valide e sanitize todos os payloads recebidos via P2P (`js/protocol.js`) e previna XSS usando `textContent` ou `escapeHtml` ao renderizar textos de jogadores.
- Mantenha `:focus-visible` nítido à distância de sofá e suporte às teclas de controle remoto (`Arrow*`, `Enter`, `Escape`, `BrowserBack`, `XF86Back`).

## 5. Idioma e Didática
- Escreva respostas, comentários de código, commits, Issues e PRs em **português do Brasil (pt-BR)**.
- Ao tomar decisões técnicas relevantes, explique brevemente o **porquê** e os **trade-offs** escolhidos.
