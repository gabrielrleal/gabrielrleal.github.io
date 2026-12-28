// Dados, pares de rimas, versos de bots e constantes do Rima Torta

export const GAME_CONFIG = {
  MIN_PLAYERS: 3, // com 2 jogadores a votação vira empate garantido
  MAX_PLAYERS: 8,
  MAX_VERSES: 16,
  VERSES_PER_POEM: 4,
  VERSES_TIMER_SEC: 60,
  ALL_DONE_GRACE_SEC: 8, // todos enviaram: tempo extra para editar antes da revelação
  REVEAL_AUTO_SEC: 8,
  POINTS_PER_VOTE: 100,
  BEST_VERSE_BONUS: 50,
  VERSE_MAX_CHARS: 90,
};

// Mote da Batalha: primeira linha fixa; todos escrevem a resposta terminando em `rhyme`
export const MOTES = [
  { line: 'Toda noite eu fico olhando pela janela', rhyme: 'panela' },
  { line: 'Meu coração bate forte como um tambor', rhyme: 'amor' },
  { line: 'Acordei cedo e já comecei o dia errado', rhyme: 'atrasado' },
  { line: 'Prometi que esse ano eu ia virar atleta', rhyme: 'bicicleta' },
  { line: 'Fui na feira comprar só um pé de alface', rhyme: 'disfarce' },
  { line: 'Minha avó jura que já dançou com o rei do baião', rhyme: 'violão' },
  { line: 'No grupo da família alguém mandou figurinha', rhyme: 'cozinha' },
  { line: 'O wi-fi caiu bem na hora da reunião', rhyme: 'confusão' },
  { line: 'Saí de casa sem guarda-chuva e sem casaco', rhyme: 'buraco' },
  { line: 'Eu juro que dessa vez eu começo a dieta', rhyme: 'chupeta' },
  { line: 'O cachorro do vizinho late a noite inteira', rhyme: 'geladeira' },
  { line: 'Na festa da firma o chefe pegou o microfone', rhyme: 'telefone' },
];

export function pickRandomMote() {
  return MOTES[Math.floor(Math.random() * MOTES.length)];
}

// Rimas ricas (mesma terminação tônica, palavras soltas que fecham bem um verso)
export const RHYME_PAIRS = [
  ['saudade', 'cidade'],
  ['paixão', 'violão'],
  ['buzina', 'esquina'],
  ['pijama', 'drama'],
  ['fogão', 'feijão'],
  ['boleto', 'esqueleto'],
  ['chinelo', 'martelo'],
  ['sardinha', 'vizinha'],
  ['batata', 'gravata'],
  ['janela', 'panela'],
  ['domingo', 'bingo'],
  ['mochila', 'fila'],
  ['tesouro', 'besouro'],
  ['estrela', 'novela'],
  ['segredo', 'medo'],
  ['feitiço', 'chouriço'],
];

export const BOT_NAMES = [
  'MC Botinho',
  'Poeta Lata',
  'Rima AI',
  'DJ Circuito',
  'Bardo 3000',
  'Verso Binário',
  'Trovador.js',
  'Lírica 8-Bit',
];

// Inícios que funcionam com QUALQUER palavra final (terminam em ":" / "gritando")
export const BOT_VERSE_STARTERS = [
  'Acordei bem cedo e só pensava em uma coisa:',
  'Minha tia apareceu na porta gritando',
  'No meio do trânsito alguém pichou no muro:',
  'O papagaio da vizinha só aprendeu a dizer',
  'Fui pagar a conta e o caixa respondeu:',
  'Sem querer mandei um áudio pro chefe dizendo',
  'O médico olhou o exame e falou baixinho:',
  'No fim da festa o DJ gritou bem alto:',
];

// Dicas para quem trava no celular
export const HINT_STARTERS = [
  'Ninguém acreditou quando eu disse',
  'No meio da madrugada eu lembrei de',
  'Minha mãe sempre avisou sobre',
  'Foi aí que apareceu do nada',
  'Eu daria tudo por mais um pouco de',
  'O segredo da vida inteira é',
  'Juro que ontem eu sonhei com',
  'Perdi o ônibus por causa de',
];

export function pickHint() {
  return HINT_STARTERS[Math.floor(Math.random() * HINT_STARTERS.length)];
}

export const CONTEXT_CARDS = [
  {
    id: 'medieval',
    emoji: '🐉',
    title: 'Fantasia Medieval',
    situation: 'Um cavaleiro tentando justificar sua derrota para o rei.',
  },
  {
    id: 'novela',
    emoji: '💔',
    title: 'Novela Mexicana',
    situation: 'Uma declaração de amor com uma traição inesperada.',
  },
  {
    id: 'piratas',
    emoji: '🏴‍☠️',
    title: 'Piratas',
    situation: 'Uma ameaça ao capitão que roubou o tesouro do bando.',
  },
  {
    id: 'corporativo',
    emoji: '💼',
    title: 'Reunião Corporativa',
    situation: 'Um funcionário tentando explicar por que não entregou o projeto.',
  },
  {
    id: 'futebol',
    emoji: '⚽',
    title: 'Vestiário no Intervalo',
    situation: 'O técnico tentando motivar um time que está perdendo de 5 a 0.',
  },
  {
    id: 'alien',
    emoji: '👽',
    title: 'Abdução Alienígena',
    situation: 'Tentando convencer os ETs a devolverem você antes do jantar.',
  },
];

export const VOTE_CATEGORIES = [
  {
    id: 'funny',
    emoji: '😂',
    title: 'Verso mais engraçado',
    description: 'A frase que provocou a maior gargalhada.',
  },
  {
    id: 'absurd',
    emoji: '🤯',
    title: 'Maior absurdo',
    description: 'A frase mais inesperada, sem compromisso com a lógica.',
  },
  {
    id: 'dramatic',
    emoji: '🎭',
    title: 'Mais dramático',
    description: 'O verso com maior carga de novela e exagero.',
  },
];

export function pickRandomContextCard() {
  return CONTEXT_CARDS[Math.floor(Math.random() * CONTEXT_CARDS.length)];
}

export function pickRandomVoteCategory() {
  return VOTE_CATEGORIES[Math.floor(Math.random() * VOTE_CATEGORIES.length)];
}

export const RHYME_SCHEMES = {
  2: [
    { name: 'Quadra', pattern: 'ABBA' },
    { name: 'Mourão', pattern: 'AABB' },
  ],
  3: [
    { name: 'Sextilha', pattern: 'AABCCB' },
    { name: 'Sextilha de Cordel', pattern: 'ABCBDB' },
  ],
  4: [
    { name: 'Martelo Agalopado', pattern: 'ABBAACCDDC' },
    { name: 'Oitava', pattern: 'ABABCCDD' },
    { name: 'Setilha', pattern: 'ABCBCCB' },
  ],
};

/** Escolhe um esquema; `minLines` garante pelo menos 1 verso por jogador. */
export function getRhymeScheme(familyCount, minLines = 0) {
  const key = familyCount >= 4 ? 4 : familyCount === 3 ? 3 : 2;
  const all = Object.values(RHYME_SCHEMES).flat();
  let pool = RHYME_SCHEMES[key].filter((s) => s.pattern.length >= minLines);
  if (!pool.length) pool = all.filter((s) => s.pattern.length >= minLines);
  if (!pool.length) pool = [all.reduce((a, b) => (b.pattern.length > a.pattern.length ? b : a))];
  return pool[Math.floor(Math.random() * pool.length)];
}

export function analyzePoemHighlights(verses) {
  const valid = (verses || []).filter(Boolean);
  if (!valid.length) return [];

  const highlights = [];
  const sortedByLen = [...valid].sort((a, b) => a.fullText.length - b.fullText.length);
  const shortest = sortedByLen[0];
  const longest = sortedByLen[sortedByLen.length - 1];

  if (shortest) {
    highlights.push({ badge: '⚡ Direto ao Ponto', author: shortest.authorName });
  }
  if (longest && longest.slotIndex !== shortest?.slotIndex) {
    highlights.push({ badge: '📜 Textão Poético', author: longest.authorName });
  }
  if (longest && shortest && longest.fullText.length - shortest.fullText.length <= 18) {
    highlights.push({ badge: '🎓 No Ritmo!', author: 'Grupo todo' });
  }

  return highlights;
}

export function pickRandomRhymePairs(count = 2) {
  const pool = [...RHYME_PAIRS];
  const picked = [];
  while (picked.length < count && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}

// Falas de bot por contexto — todas aceitam qualquer palavra final
export const CONTEXT_BOT_LINES = {
  medieval: [
    'Majestade, o dragão fugiu gritando',
    'Na batalha o meu escudo tinha escrito:',
    'O mago da corte previu só uma palavra:',
    'O cavaleiro caiu do cavalo berrando',
  ],
  novela: [
    'Ela jogou o anel no chão e disse:',
    'No hospital, o gêmeo malvado sussurrou',
    'A carta da traição só tinha uma palavra:',
    'Você partiu meu peito e ainda gritou',
  ],
  piratas: [
    'O mapa do tesouro só dizia:',
    'O papagaio do capitão vive gritando',
    'Na garrafa do naufrágio estava escrito:',
    'A tripulação inteira cantou em coro:',
  ],
  corporativo: [
    'No slide final da apresentação estava escrito:',
    'O estagiário respondeu o e-mail do CEO com',
    'A meta do trimestre agora se chama',
    'O chefe entrou na call e só disse:',
  ],
  futebol: [
    'O técnico pegou a prancheta e gritou:',
    'A torcida inteira começou a cantar',
    'O juiz apitou o fim e anunciou:',
    'No vestiário a tática nova se chama',
  ],
  alien: [
    'O ET apontou para mim e disse:',
    'Na nave mãe a senha do wi-fi é',
    'Os marcianos só pediram em troca:',
    'O tradutor intergaláctico repetia',
  ],
};

export function pickBotLinesForContext(contextId, count = 4) {
  const pool = [...(CONTEXT_BOT_LINES[contextId] || BOT_VERSE_STARTERS)];
  const picked = [];
  while (picked.length < count && pool.length > 0) {
    const idx = Math.floor(Math.random() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}

const RHYME_ENDINGS = [
  { suffix: 'ão', words: ['coração', 'violão', 'feijão', 'balão', 'trovão', 'pão', 'chão', 'mão', 'Dragão'] },
  { suffix: 'ade', words: ['saudade', 'cidade', 'verdade', 'vontade', 'amizade', 'liberdade'] },
  { suffix: 'ela', words: ['janela', 'panela', 'novela', 'estrela', 'vela', 'bela', 'tabela'] },
  { suffix: 'ina', words: ['buzina', 'esquina', 'menina', 'piscina', 'cortina', 'rotina'] },
  { suffix: 'ama', words: ['pijama', 'drama', 'cama', 'fama', 'chama', 'lama'] },
  { suffix: 'eto', words: ['boleto', 'esqueleto', 'segredo', 'soneto', 'teto', 'afeto'] },
  { suffix: 'elo', words: ['chinelo', 'martelo', 'castelo', 'cabelo', 'gelo', 'apelo'] },
  { suffix: 'inha', words: ['sardinha', 'vizinha', 'cozinha', 'linha', 'galinha', 'rainha'] },
  { suffix: 'ata', words: ['batata', 'gravata', 'pirata', 'lata', 'prata', 'serenata'] },
  { suffix: 'eiro', words: ['dinheiro', 'travesseiro', 'chuveiro', 'brigadeiro', 'padeiro'] },
  { suffix: 'eira', words: ['geladeira', 'cadeira', 'poeira', 'bandeira', 'brincadeira'] },
  { suffix: 'ado', words: ['atrasado', 'cansado', 'animado', 'salgado', 'quadrado', 'recado'] },
  { suffix: 'ada', words: ['estrada', 'madrugada', 'piada', 'risada', 'salada', 'espada'] },
  { suffix: 'or', words: ['amor', 'tambor', 'calor', 'sabor', 'humor', 'flor', 'valor'] },
  { suffix: 'ente', words: ['gente', 'presente', 'quente', 'mente', 'sorridente', 'urgente'] },
  { suffix: 'eta', words: ['bicicleta', 'chupeta', 'caneta', 'planeta', 'receita', 'meta'] },
  { suffix: 'aco', words: ['buraco', 'casaco', 'macaco', 'saco', 'fraco'] },
  { suffix: 'one', words: ['telefone', 'microfone', 'panetone', 'icone'] },
];

export function findRhymeForWord(seedWord) {
  const clean = String(seedWord || '').trim().toLowerCase();
  if (!clean) return 'canção';

  for (const [a, b] of RHYME_PAIRS) {
    if (a.toLowerCase() === clean) return b;
    if (b.toLowerCase() === clean) return a;
  }

  for (const entry of RHYME_ENDINGS) {
    if (clean.endsWith(entry.suffix)) {
      const candidates = entry.words.filter((w) => w.toLowerCase() !== clean);
      if (candidates.length) {
        return candidates[Math.floor(Math.random() * candidates.length)].toLowerCase();
      }
    }
  }

  const lastTwo = clean.slice(-2);
  const allWords = RHYME_ENDINGS.flatMap((e) => e.words);
  const fallback = allWords.filter((w) => w.toLowerCase() !== clean && w.toLowerCase().endsWith(lastTwo));
  if (fallback.length) {
    return fallback[Math.floor(Math.random() * fallback.length)].toLowerCase();
  }

  const pair = RHYME_PAIRS[Math.floor(Math.random() * RHYME_PAIRS.length)];
  return pair[0] !== clean ? pair[0] : pair[1];
}

const NATURAL_VERSE_BY_RHYME = {
  panela: [
    'E o almoço inteiro queimou dentro da',
    'Mas a fome só aumenta olhando pra',
  ],
  amor: [
    'Mas no fim das contas tudo se resolve com',
    'E a gente segue em frente cheio de',
  ],
  atrasado: [
    'E no trabalho eu cheguei bem',
    'Corri tanto mas mesmo assim cheguei',
  ],
  bicicleta: [
    'Mas acabei caindo da minha',
    'E fui parar na padaria de',
  ],
  disfarce: [
    'Mas todo mundo percebeu o meu',
    'E o plano falhou por causa do',
  ],
  violão: [
    'E começou a tocar moda no',
    'Enquanto o povo cantava ao som do',
  ],
  cozinha: [
    'E o cheiro de café tomou conta da',
    'Fui buscar um pão e tropecei na',
  ],
  'confusão': [
    'E o grupo inteiro entrou na maior',
    'Ninguém entendia nada no meio da',
  ],
  buraco: [
    'E na esquina eu caí direto num',
    'Tive que pular pra não cair no',
  ],
  chupeta: [
    'Mas me pegaram chupando uma',
    'E o bebê chorou querendo a',
  ],
  geladeira: [
    'E eu fui assaltar de novo a',
    'Só pra achar um queijo lá na',
  ],
  telefone: [
    'E bem na hora tocou o meu',
    'Ninguém atendia aquele',
  ],
};

export function pickBotLineForVerse(contextId, rhymeWord, usedLines = new Set()) {
  const cleanRhyme = String(rhymeWord || '').trim().toLowerCase();
  const specific = NATURAL_VERSE_BY_RHYME[cleanRhyme];
  if (specific) {
    const unused = specific.filter((l) => !usedLines.has(l));
    if (unused.length) return unused[Math.floor(Math.random() * unused.length)];
  }
  const pool = [...(CONTEXT_BOT_LINES[contextId] || BOT_VERSE_STARTERS)];
  const unusedPool = pool.filter((l) => !usedLines.has(l));
  const source = unusedPool.length ? unusedPool : pool;
  return source[Math.floor(Math.random() * source.length)];
}
