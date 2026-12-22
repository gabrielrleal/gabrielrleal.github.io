# 📖 Era Uma Vez... o Caos

Party game narrativo de sofá para **TV + Celular** integrado à Central **Arcana**.
Com estética minimalista de livro ilustrado, o jogo transforma cada partida em uma história interativa contínua — onde os amigos reagem em **1 toque** no celular e a TV anima o caos resultante, conectando capítulos em uma campanha infinita até o grupo decidir encerrar e compartilhar a **Crônica da Noite**.

> **Pasta no repositório:** `games/masmorra-do-caos/` (registrado em `games.json` com o título **Era Uma Vez... o Caos**).

---

## 📸 Capturas de Tela

| Tela Inicial (Landing) | Lobby na TV (1280×720) | Controle no Celular (390×844) |
| :---: | :---: | :---: |
| ![Tela Inicial](docs/print-landing.png) | ![Lobby na TV](docs/print-tv-lobby.png) | ![Controle no Celular](docs/print-phone.png) |

### Fluxo de Gameplay na TV

| Apresentação do Elenco (`intro_cast`) | Cena e Visitante (`scene_setup`) | Escolha / Reação (`scene_choose`) |
| :---: | :---: | :---: |
| ![Apresentação do Elenco](docs/print-gameplay-intro.png) | ![Cena e Visitante](docs/print-gameplay-scene.png) | ![Escolha de Reação](docs/print-gameplay-choose.png) |

| Revelação e Desfecho (`scene_reveal`) | Fim de Capítulo (`chapter_end`) |
| :---: | :---: |
| ![Revelação e Desfecho](docs/print-gameplay-reveal.png) | ![Fim de Capítulo](docs/print-gameplay-chapter-end.png) |

---

## ⚙️ Parametrização (`js/config.js`)

Todos os limites de partida, prefixo de rede e tempos de leitura na TV ficam centralizados em `games/masmorra-do-caos/js/config.js` (`GAME_CONFIG`):

| Parâmetro | Padrão | Descrição |
| :--- | :--- | :--- |
| `minPlayers` | `2` | Mínimo de jogadores para iniciar a partida |
| `maxPlayers` | `6` | Máximo de jogadores suportados na sala |
| `climaxChapter` | `4` | Capítulo em que o clímax da história é ativado |
| `peerPrefix` | `'arcana-euv-'` | Prefixo usado na criação da sala PeerJS |
| `roomCodeLength` | `4` | Quantidade de caracteres do código da sala |
| `timers.introTitleMs` | `4000` | Tempo de exibição do título de abertura (ms) |
| `timers.introCastStepMs` | `2000` | Intervalo entre a apresentação de cada personagem (ms) |
| `timers.introCastDoneMs` | `3500` | Pausa após apresentar todo o elenco (ms) |
| `timers.sceneSetupMs` | `7000` | Tempo de leitura da narração inicial da cena (ms) |
| `timers.sceneChooseSeconds` | `30` | Tempo limite para escolha no celular (segundos) |
| `timers.sceneChooseBotsOnlyMs` | `2500` | Tempo de espera quando há apenas bots na sala (ms) |
| `timers.sceneRevealMs` | `5500` | Tempo de leitura do desfecho da cena (ms) |
| `timers.chapterEndVoteMs` | `25000` | Tempo automático da votação de destino no celular (ms) |
| `timers.countdownTickWarningSeconds` | `5` | Segundos finais em que o som de contagem toca |

---

## 🎮 Como Jogar

1. **Lobby na TV:** abra o jogo em modo TV. Escaneie o QR Code (ou digite o código de 4 letras) no celular para entrar, ou clique em **🤖 Completar com Bots** para testar solo. Mínimo de **2** e máximo de **6** pessoas.
2. **Abertura Cinematográfica:** a tela abre num quadro limpo com o título no centro e apresenta cada personagem do elenco um por um (*"Era uma vez um grupo formado por X pessoas..."*).
3. **Cena Autocontida + 1 Toque no Celular:** surge uma situação ilustrada (um lugar + um visitante inesperado). Cada jogador escolhe no celular, em **1 toque**, uma entre **4 reações** (`caos`, `charme`, `fuga` ou `drama`).
4. **Revelação & Desfecho:** a TV revela a reação de cada personagem (com pose, expressão e balão de fala) e entrega o desfecho combinado da cena, guardando memórias e vínculos para os capítulos seguintes.
5. **Exploração Infinita ou Crônica Final:** ao fim de cada capítulo, o grupo escolhe na TV para qual **lugar vizinho** seguir — ou clica em **🏁 Encerrar e Ver História** para gerar o livro completo da noite (com título automático, rota percorrida, destaques e botão **📋 Copiar História**).

---

## 🏗️ Arquitetura e Arquivos

```text
games/masmorra-do-caos/
├── index.html              # Landing, TV (Lobby / Livro / Crônica), Celular e Modais
├── masmorra-do-caos.css    # Layout editorial 100dvh sem scroll na TV + estilo mobile
├── game-state.js           # Máquina de estados (StoryState) e histórico da campanha
├── js/
│   ├── main.js             # Roteamento de telas, eventos DOM e navegação por controle remoto
│   ├── config.js           # Parâmetros centralizados (jogadores, sala e tempos de leitura)
│   ├── tv-host.js          # Controlador da TV, timers de ritmo, PeerJS host e renderização
│   ├── phone-controller.js # Controle P2P no celular (entrada, 1 toque, reconexão e cópia)
│   ├── protocol.js         # Validação/sanitização de mensagens e buildStateDelta()
│   ├── world-data.js       # Grafo de 9 lugares, 10 visitantes, estilos e opções procedurais
│   ├── story-director.js   # Mini-gramática Tracery + Diretor de Drama (Utility AI) + Callbacks
│   ├── illustrations.js    # Engine SVG em camadas (cenários, personagens com poses, NPCs)
│   ├── sound.js            # Efeitos sonoros leves via Web Audio API
│   └── utils.js            # Helpers (escapeHtml, toast, carregamento de scripts, invite URL)
└── vendor/
    ├── peerjs.min.js       # Rede P2P WebRTC (TV <-> Celular)
    └── qrcode.min.js       # Geração local de QR Code no Lobby
```

### Máquina de Estados (`StoryState`)

```mermaid
stateDiagram-v2
    [*] --> lobby
    lobby --> intro_title: startStory()
    intro_title --> intro_cast: advanceIntro()
    intro_cast --> scene_setup: todos apresentados
    scene_setup --> scene_choose: openChoices()
    scene_choose --> scene_reveal: beginReveal()
    scene_reveal --> chapter_end: todas reações exibidas
    chapter_end --> scene_setup: startNextChapter(placeId)
    chapter_end --> chronicle: finishStory()
    chronicle --> lobby: reset()
```

---

## 🧠 Engine Procedural (Projetada para Smart TV)

O jogo roda **100% client-side em HTML5/JS puro** (`< 10 MB RAM`, sem servidor nem chamadas pagas de LLM), combinando três técnicas clássicas de geração procedural leve:

### 1. Grafo de Mundo Coerente (`world-data.js`)
Em vez de sortear cenários aleatórios sem relação, os **9 lugares** formam um grafo de adjacência. Ao fim de cada capítulo, o jogo oferece até **2 destinos vizinhos** (priorizando lugares ainda não visitados):

```mermaid
flowchart LR
    taverna[🍺 Taverna] --- mercado[🍎 Mercado]
    taverna --- porto[⚓ Porto]
    taverna --- porao[🪜 Porão]
    mercado --- praca[🏛️ Praça Central]
    mercado --- ponte[🌉 Ponte]
    porto --- navio[⛵ Navio]
    porto --- ponte
    ponte --- praca
    praca --- banquete[🎂 Banquete Real]
    banquete -- "Caos (presos!)" --> masmorra[⛓️ Masmorra]
    masmorra --- porao
    masmorra --- praca
```

- **Consequência causal:** causar caos no **Banquete Real** (`chaosRedirect: 'masmorra'`) aciona os guardas e força a ida do grupo para a **Masmorra do Castelo**, mantendo coerência narrativa.
- **10 Visitantes por região (`cidade`, `porto`, `estrada`, `nobreza`, `subterraneo`):** Valentão, Ganso Furioso, Guarda Real, Vendedor, Nobre Esnobe, Bardo, Marujo, Mago, Gato de Coroa e Carcereiro.

### 2. Mini-Gramática Generativa estilo Tracery (`story-director.js`)
A função `expandGrammar(template, grammar, context, rng)` expande tokens `#regra#` recursivamente e interpola `{variaveis}`, combinando ganchos de transição (`hook_*`), detalhes sensoriais (`detalhe_ambiente`), entradas de visitantes (`entrada_*`) e variações de desfecho (`fecho_*`).

### 3. Diretor de Drama / Utility AI (`story-director.js`)
O Diretor mantém **métricas dramáticas** (`chaos`, `fame`, `heat`) e **vínculos com visitantes** (`relationships[intruderId] = { status: 'rival' | 'ally', placeName, leadName, chapter }`):
- **Suspeita alta (`heat >= 2`):** aumenta a pontuação do **Guarda Real** e dispara a entrada com cartaz de `"PROCURADOS"`.
- **Fama alta (`fame >= 2`):** atrai **Bardo** e **Nobre Esnobe**.
- **Callbacks recorrentes:** após **2+ capítulos**, um rival ou aliado antigo ganha bônus alto para reaparecer em outro lugar lembrando do que aconteceu (*"o mesmo Ganso Furioso de Taverna — que ainda não esqueceu o que Ana aprontou!"*).

---

## 🎨 Engine Visual e Responsividade na TV

- **Zero scroll na TV:** `.screen-landing` e `.screen-tv` usam `height: 100dvh; overflow: hidden`. O palco `#tv-book` usa CSS Grid (`auto minmax(0, 1fr) auto auto`) e `.story-svg` escala proporcionalmente (`aspect-ratio: 960 / 400; max-width: 100%; max-height: 100%`) para caber em 720p, 1080p, 4K, ultrawide ou iframe.
- **Composição SVG em camadas (`illustrations.js`):**
  1. Fundo e iluminação com gradientes (`warmWall`, `skySoft`) recortados por `<clipPath id="stageClip">`.
  2. Cenário arquitetônico e objeto interativo do lugar (que reage no desfecho).
  3. Efeitos de cena (`chaos_boom`, `cheers`, `spotlight`).
  4. Visitante paramétrico (`renderIntruderSvg`) com silhueta e adereços próprios.
  5. Personagens do grupo com braços articulados por reação (`caos`, `charme`, `fuga`, `drama`).
  6. Mesa frontal (quando aplicável) + pílulas de nome legíveis na frente.
  7. Camada superior dedicada para balões de fala (`renderSpeechBubbleLayer`), posicionada acima das cabeças com trava lateral nas bordas.

---

## 📡 Protocolo P2P (`protocol.js`)

Comunicação via PeerJS com prefixo `arcana-euv-<CODIGO>`.

**Celular → TV:**
- `{ type: 'join', name, styleId, reconnectId }`
- `{ type: 'choose', optionId }` (`'caos' | 'charme' | 'fuga' | 'drama'`)
- `{ type: 'leave' }`

**TV → Celular:**
- `{ type: 'joined', playerId, name }`
- `{ type: 'state', phase, chapterNumber, narration, scene, chosenPlayerIds, players, storyTitle, chapters, awards, shareText }`
- `{ type: 'error', message }`

---

## 🧪 Como Rodar e Testar

### Servidor local
Na raiz do repositório:
```bash
python3 -m http.server 8765
```
Acesse `http://localhost:8765/games/masmorra-do-caos/`.

### Testes automatizados
```bash
node --test tests/masmorra-do-caos.test.js
```
A suíte valida:
- Integridade do grafo de 9 lugares e compatibilidade regional dos 10 visitantes.
- Fluxo completo (abertura, escolhas, destinos vizinhos, rota na crônica e campanha infinita de 12+ capítulos).
- Consequência causal (`Banquete Real + Caos → Masmorra`).
- Validação do protocolo P2P e geração de delta.
- Renderização SVG de todos os lugares e visitantes sem `undefined` ou `NaN`.
- Expansão recursiva da gramática Tracery e callbacks de rivais/aliados no Diretor de Drama.

---

## 🗺️ Próximos Passos (Roadmap)

- **Comédia combinatória & social:** cruzar escolhas conflitantes no mesmo desfecho, opções citando amigos reais da sala pelo nome, reações ao vivo (`😂`, `😱`, `👏`) no celular e "Objetivo Absurdo da Noite" sorteado na abertura.
- **Consequências visuais persistentes:** marcas e acessórios ganhos durante a história permanecendo nos personagens nas cenas seguintes.
- **Polimento audiovisual & viralidade:** criador visual do personagem no celular, transições suaves de movimento na cena, sons dedicados por evento/visitante, mini-mapa ilustrado na escolha de destino e exportação da Crônica Final como **card PNG** para WhatsApp/Stories.
