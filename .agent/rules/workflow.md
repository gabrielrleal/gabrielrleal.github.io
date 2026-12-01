# Regras de Fluxo de Trabalho e Qualidade — Arcana

## 1. GitHub Flow e Branches
- Nunca faça commit direto na `main`. Sempre sincronize a `main` (`git checkout main && git pull --ff-only origin main`) e crie uma branch nova por tarefa com prefixo semântico (`feat/`, `fix/`, `perf/`, `refactor/`, `chore/`).
- Use **Conventional Commits** em português (ex.: `feat(kukukaya): ...`, `fix(launcher): ...`).
- Abra o Pull Request padronizado via `gh pr create` referenciando a Issue (`Closes #<num>`) quando aplicável.
- **Nunca execute `gh pr merge` (nem ofereça fazer o merge pelo chat):** pare sempre no PR pronto com CI verde para que o humano revise o diff e faça o merge manualmente no GitHub.
- Em tarefas autônomas (`/goal`, `/schedule` ou agente na nuvem), trabalhe apenas em Issues marcadas com a label `ready-for-ai`.
- **Kanban (GitHub Projects — Arcana Roadmap #5):** mantenha os cards sincronizados com o estado real via `gh project item-edit` — mova para `In progress` ao iniciar a branch/implementação, para `In review` ao abrir o PR e confirme `Done` após o merge na `main` (se faltar permissão no `gh`, peça `gh auth refresh -s project`).
- **Tags de release:** ao fechar uma versão ou marco estável na `main`, crie uma tag semântica anotada (`git tag -a vX.Y.Z -m "..."` e `git push origin vX.Y.Z`) para facilitar comparações, `git bisect` e rollback.

## 2. Validação obrigatória antes de abrir PR
- Antes de alterar contratos P2P (`js/protocol.js`) ou máquinas de estado (`game-state.js`), mapeie **antes vs. depois + arquivos impactados** (TV, Celular e testes) para evitar alterações parciais.
- Execute sempre `npm run ci` (`npm run check` + `npm run test:coverage`) e confirme 100% de aprovação.
- Quando houver alteração visual, de navegação ou de fluxo de jogo, valide no navegador real em servidor HTTP local **sem cache** (`Cache-Control: no-store`) ou com reload forçado, confirmando **zero erros de console** e **zero HTTP 404**:
  - **TV (`1920×1080` e `1280×720`):** abrindo o jogo **dentro do iframe da Central Arcana** (verificando QR Code/link de convite, foco e botão `← Central`).
  - **Celular (`390×844` e `390×480` simulando teclado virtual):** garantindo zero overflow horizontal e CTA principal visível.

## 3. Testes unitários
- Toda alteração em arquivos JS de lógica (`launcher.js`, `games/**/*.js` exceto `vendor/`, `scripts/**/*.js`) deve incluir ou atualizar testes em `tests/*.test.js` usando `node:test` e `node:assert/strict` (zero dependências externas).
- Só utilize a label `no-tests-needed` para exceções justificadas (ex.: ajuste puramente visual/CSS ou texto).

## 4. Segurança, Controle Remoto (TV) e UX Mobile
- Valide e sanitize todos os payloads recebidos via P2P (`js/protocol.js`) e previna XSS usando `textContent` ou `escapeHtml` ao renderizar textos de jogadores.
- Além de `:focus-visible`, garanta **`:focus` visível** nos botões da TV/Landing (foco programático nem sempre aciona `:focus-visible`), suporte às teclas de controle remoto (`Arrow*`, `Enter`, `Escape`, `BrowserBack`, `XF86Back`) e foco automático no CTA principal a cada transição de fase.
- **UX Mobile e resiliência P2P:** mantenha alvos de toque `>= 44px`, confirmação em duas etapas para ações irreversíveis (ex.: voto), mensagens amigáveis para erros de rede/PeerJS (sem expor códigos técnicos), saída limpa do lobby liberando assento na TV e reconexão por nome ao recarregar o celular no meio da partida.

## 5. Idioma e Didática
- Escreva respostas, comentários de código, commits, Issues e PRs em **português do Brasil (pt-BR)**.
- Ao tomar decisões técnicas relevantes, explique brevemente o **porquê** e os **trade-offs** escolhidos.

## 6. Melhoria Contínua (Retrospectiva Opcional)
- Ao concluir uma Issue ou PR, só sugira ajustes em `.agent/` se tiver ocorrido retrabalho real, bug não óbvio ou correção do usuário cujo aprendizado seja **reutilizável** em tarefas/jogos futuros e ainda não esteja coberto. **Se nada passar nesse critério, não sugira nada.**
- Prefira sempre a menor mudança de maior sinal: (1) 1 linha em regra existente (`workflow.md` ou `performance.md`), (2) ajuste em skill existente, e só por último criar uma nova skill (para fluxos multi-etapas repetíveis).
- Nunca misture edições em `.agent/` dentro de um PR de feature/fix; apresente a sugestão em 1–2 linhas ao final e, se aprovada, abra um commit/PR `chore(agent): ...` separado.
