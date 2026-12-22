# Créditos de Arte — Tallgarden

Os **95 sprites Top-Down Oblíquo 3/4 (`16×16`)** empacotados em `games/tallgarden/assets/atlas.png` (~5 KB, paleta indexada **Noir Tabletop & Realismo Mágico** com contorno externo escuro para legibilidade em TV) foram construídos e harmonizados a partir de ativos gratuitos sob licença **Creative Commons Zero (CC0 1.0 Universal — Domínio Público)** e composições autorais em 2 camadas:

- **1-Bit Pack** — por **Kenney** (`https://kenney.nl/assets/1-bit-pack`)
  - Uso: miniaturas Top-Down `16×16` dos 4 heróis, 6 arquétipos de NPC, elenco surreal/estranho (`npc_escrivao`, `npc_fiscal`, `npc_gato`, `npc_fantasma`, `npc_fungo`, `npc_automato`, `npc_corvo`, `npc_arquivista`, etc.), mobília, portas/escadas/barco, relíquias, ícones e efeitos, colorizados e contornados em 2 frames pelo gerador local.
  - Licença: [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/)

- **Superfícies, Adornos e Carimbos de 2ª Camada (Tallgarden v2)**
  - Uso: superfícies `16×16` (`prop_balcao`, `prop_mesa`, `prop_altar`), 12 adornos/auras de personagem (`adorn_*`, `aura_*`), 10 carimbos de superfície (`stamp_*`), `prop_porta_penumbra` e tiles arquiteturais procedurais Top-Down `16×16` gerados em `tools/tallgarden/build-atlas.mjs` e `games/tallgarden/js/sprites.js` (CC0).

> Os arquivos brutos originais (`.zip` e tilesheets completos) permanecem fora do controle de versão em `tools/tallgarden/raw-assets/`, e apenas o subconjunto curado é empacotado localmente via `node tools/tallgarden/build-atlas.mjs`.
