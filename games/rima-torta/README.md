# 🎤 Rima Torta

Jogo multiplayer local (TV + Celular) para a central **Arcana** focado em criação colaborativa de versos às cegas.

## Modos de Jogo

1. **⚔️ Batalha de Mote (`battle`)**
   - Tema sugerido/votado pela galera → a TV mostra um **mote** (primeira linha) e **todos** escrevem a resposta terminando na mesma rima. 1 verso por jogador (3–8), sem sobrescrita nem vagas vazias.
2. **🔄 Composição Circular (`circle`)**
   - Carta de contexto sorteada → sementes → roda de rimas → cada um escreve partes de um poema coletivo (o esquema garante ≥ 1 verso por jogador).

**Regras gerais:** mínimo de 3 jogadores (bots completam). Verso pode ser editado até o fim do tempo; quando todos enviam, sobram 8 s de respiro. Votação anônima (não vale votar no próprio verso nem em "Tempo Esgotado"): 100 pts por voto + 50 de bônus ao **Verso da Rodada** (empate → quem enviou primeiro). Revelação estilo karaokê com cor por família de rima e leitura por voz (pt-BR, desligável).

## Estrutura de Arquivos

- `index.html` — telas semânticas (`#screen-landing`, `#screen-tv`, `#screen-phone`) sem CDNs externos
- `rima-torta.css` — estilos para TV (foco visível para controle remoto) e Celular (alvos `>= 44px` e CTA `sticky`)
- `game-state.js` — máquina de estados pura (`LOBBY`, `THEME_SUBMIT`, `THEME_VOTE`, `SEEDS`, `RHYME_WHEEL`, `VERSES`, `REVEAL`, `VOTE`, `RESULTS`)
- `js/data.js` — pares de rimas, constantes e respostas de bots
- `js/protocol.js` — validação e sanitização de payloads P2P
- `js/tv-host.js` — lógica da TV, QR Code e bots (`🤖 Completar com Bots`)
- `js/phone-controller.js` — controle no celular (textarea com prévia, contador, 💡 dica, edição), reconexão por nome (só se o original caiu) e voto em duas etapas
- `js/main.js` — bootstrap e integração `arcana:close`

## Telas do Jogo

### 1. Tela Inicial (Landing)
![Tela Inicial](./docs/01-landing.png)

### 2. Lobby da TV (com Bots e QR Code)
![Lobby da TV](./docs/02-tv-lobby.png)

### 3. Fase de Escrita (Carta de Contexto + Temporizador)
![Fase de Escrita](./docs/03-tv-verses.png)

### 4. Revelação Anônima (Verso a Verso)
![Revelação Anônima](./docs/04-tv-reveal-secret.png)

### 5. Votação por Categoria (Anônima)
![Votação por Categoria](./docs/06-tv-vote.png)

### 6. Autores Revelados, Votos & Pódio
![Placar da Rodada](./docs/07-tv-results.png)

### 7. Celular — Entrada na Sala (`390×844`)
![Entrada pelo Celular](./docs/08-mobile-join.png)

### 8. Celular — Escrita com Final Travado
![Escrita no Celular](./docs/09-mobile-write.png)

### 9. Celular — Espera Pós-Envio
![Espera no Celular](./docs/10-mobile-wait.png)

### 10. Celular — Votação (Próprio Verso Desabilitado)
![Votação no Celular](./docs/11-mobile-vote.png)

## Testes e Validação

```bash
npm run ci
```

Testes unitários em `tests/rima-torta.test.js` cobrindo a máquina de estados e o protocolo.
