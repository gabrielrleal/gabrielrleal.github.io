---
name: criar-issue
description: >-
  Cria Issues padronizadas no GitHub do projeto Arcana via gh CLI a partir de
  ideias soltas, bugs ou listas de playtest. Use esta skill sempre que o
  usuário pedir para registrar uma tarefa, bug, melhoria ou transformar notas
  de playtest em Issues no Kanban.
---

# Criar Issue Padronizada no Arcana

Use este procedimento para transformar ideias brutas, relatos de bug ou notas de playtest em Issues claras, acionáveis e prontas para entrar automaticamente no Kanban do GitHub.

## 1. Triagem antes de criar

1. **Classifique o tipo e a label:**
   - `fix` — bug ou comportamento quebrado (prioridade alta)
   - `feat` — nova funcionalidade ou novo jogo
   - `perf` — otimização de performance em TV (60fps, bundle) ou rede P2P (PeerJS)
   - `refactor` — melhoria interna de arquitetura/testabilidade sem mudar comportamento
   - `chore` — CI, docs, skills, regras ou manutenção
   - `ready-for-ai` — adicione também esta label se a Issue puder ser executada de forma autônoma (`/goal`, `/schedule` ou agente na nuvem)
2. **Agrupar vs. separar:**
   - Ajustes rápidos de polimento na mesma área (ex.: 3–6 retoques de UI/texto de um playtest) → **agrupe em 1 única Issue** (ex.: `fix(kukukaya): polimento pós-playtest #1`).
   - Bugs críticos independentes ou features maiores → **separe em Issues distintas** (1 Issue = 1 PR pequeno e revisável).
3. **Clarificação mínima:** só faça 1–2 perguntas rápidas se o pedido estiver realmente ambíguo; se já estiver claro, crie direto.

## 2. Padrão de título e corpo

- **Título (Conventional Commits):** `<tipo>(<escopo>): <resumo curto e imperativo>`
  - Exemplos: `fix(kukukaya): interromper áudio ao clicar em Central`, `refactor(kukukaya): extrair regras de pontuação para módulo puro`.
- **Corpo da Issue (Markdown enxuto):**

```markdown
## Objetivo
<1–2 frases explicando o problema ou melhoria e o porquê.>

## Arquivos prováveis
- `caminho/do/arquivo.js`

## Critérios de aceite
- [ ] <comportamento esperado verificável 1>
- [ ] <comportamento esperado verificável 2>
- [ ] Testes unitários atualizados em `tests/` (ou justificar label `no-tests-needed` se for apenas UI/docs)
- [ ] `npm run ci` passando e fluxo validado no navegador sem erros de console
```

## 3. Criação via GitHub CLI (`gh`)

1. Verifique rapidamente se já não existe uma Issue duplicada aberta:
   ```bash
   gh issue list --state open --limit 20
   ```
2. Crie a Issue com a label correspondente (o workflow *Auto-add* do GitHub Projects colocará o card automaticamente no Kanban; prefira `--body-file` ou aspas simples `--body '...'` para evitar que o `zsh` execute crases como subshell):
   ```bash
   gh issue create --title '<título>' --label <label> --body '<corpo>'
   ```
3. Atualize o card no Kanban **Arcana Roadmap** (Project `#5`) via `gh project item-edit` conforme o andamento (`In progress` ao iniciar a branch/implementação, `In review` ao abrir o PR e `Done` após o merge). Se o `gh` acusar falta de escopo de projeto, peça `gh auth refresh -s project`.
4. Retorne ao usuário o(s) link(s) da(s) Issue(s) criada(s) e, se for o caso, pergunte se deseja iniciar a implementação em uma nova branch (`<tipo>/<slug>`) fechando a Issue com `Closes #<num>`.
