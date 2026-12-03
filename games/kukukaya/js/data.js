export const REALMS = [
  { name: 'Cosmos', emojis: ['🌕', '🔥', '🌊', '⚡', '☄️', '🌌', '🌪️', '☀️'] },
  { name: 'Vegetal', emojis: ['🍄', '🌵', '🌹', '🌿', '🌶️', '🌳', '🌻', '🧄'] },
  { name: 'Animal', emojis: ['🐕', '🦉', '🐍', '🐓', '🐐', '🦋', '🕷️', '🐟'] },
  { name: 'Humano', emojis: ['👁️', '🗡️', '🪞', '👑', '🥁', '🔑', '👞', '🍷'] },
  { name: 'Espiritual', emojis: ['💀', '🔮', '🕯️', '🧿', '🎭', '⏳', '🕸️', '🌙'] }
];

// 7 Cartas da Bruxa FIXAS (Fundo Vermelho-Sangue com Medalhão de Emoji)
export const WITCH_CARDS = [
  {
    id: 'oposicao',
    title: 'A Oposição',
    word: 'MAS...',
    placeholder: 'algo inesperado muda tudo no último segundo',
    icon: '⚔️'
  },
  {
    id: 'segredo',
    title: 'O Segredo',
    word: 'PORQUE...',
    placeholder: 'o universo decidiu te pregar uma peça',
    icon: '👁️'
  },
  {
    id: 'sentenca',
    title: 'A Sentença',
    word: 'PORTANTO...',
    placeholder: 'prepare-se e já avise a família',
    icon: '⚖️'
  },
  {
    id: 'espelho',
    title: 'O Espelho',
    word: 'ASSIM COMO...',
    placeholder: 'aconteceu no teu último carnaval',
    icon: '🪞'
  },
  {
    id: 'condicao',
    title: 'A Condição',
    word: 'A NÃO SER QUE...',
    placeholder: 'você faça algo para impedir antes da meia-noite',
    icon: '📜'
  },
  {
    id: 'escolha',
    title: 'A Escolha',
    word: 'OU ENTÃO...',
    placeholder: 'vai acabar numa situação ainda mais suspeita',
    icon: '🧭'
  },
  {
    id: 'tempo',
    title: 'O Tempo',
    word: 'ENQUANTO...',
    placeholder: 'você só queria viver um dia em paz',
    icon: '⏳'
  }
];

// 8 Selos do Destino para a Carta III (Fundo Pergaminho com Medalhão de Emoji)
export const DESTINY_SEALS = [
  {
    id: 'bobo',
    title: 'O Bobo',
    icon: '🤡'
  },
  {
    id: 'caveira',
    title: 'A Caveira',
    icon: '💀'
  },
  {
    id: 'coroa',
    title: 'A Coroa',
    icon: '👑'
  },
  {
    id: 'serpente',
    title: 'A Serpente',
    icon: '🐍'
  },
  {
    id: 'ouro',
    title: 'O Ouro',
    icon: '💰'
  },
  {
    id: 'amor',
    title: 'A Chama',
    icon: '❤️‍🔥'
  },
  {
    id: 'lua',
    title: 'A Lua',
    icon: '🌙'
  },
  {
    id: 'galo',
    title: 'O Galo',
    icon: '🐓'
  }
];

export const QUESTION_PACKS = [
  {
    id: 'classico',
    label: 'Clássico',
    icon: '🌙',
    questions: [
      'Vou ficar rico esse ano?',
      'Por que eu ainda estou solteiro?',
      'O que vai acontecer no meu próximo rolê?',
      'Qual é o meu maior defeito oculto?',
      'Devo mandar mensagem para quem estou pensando?',
      'O que meus amigos falam de mim quando eu saio da sala?',
      'Qual vai ser o maior perrengue do meu mês?',
      'Meu chefe realmente gosta de mim?',
      'Vou finalmente conseguir dormir cedo hoje?',
      'O que o universo está escondendo de mim?',
      'Qual vai ser o motivo da minha próxima vergonha pública?',
      'Devo aceitar aquele convite suspeito?',
      'O que aconteceu na minha vida passada?',
      'Quando é que a minha sorte no amor vai virar?',
      'Vou pagar todos os boletos sem chorar?',
      'Qual talento secreto eu ainda não descobri?',
      'Quem nesta sala seria o primeiro a me trair num apocalipse?',
      'Devo mudar de cidade e sumir do mapa?',
      'O que o destino reservou para o meu fim de semana?',
      'Por que tudo dá errado bem na minha vez?',
      'Vou viralizar na internet este ano?',
      'Qual é a verdadeira razão do meu cansaço?'
    ]
  },
  {
    id: 'role',
    label: 'Rolê',
    icon: '🍻',
    questions: [
      'Como vai terminar a festa de sábado?',
      'Quem desta mesa vai sumir sem se despedir no próximo rolê?',
      'Qual vai ser o próximo gasto absurdo da minha fatura?',
      'Vou me arrepender do que eu fizer depois da meia-noite?',
      'Por que sempre sobra pra mim organizar o churrasco?',
      'Qual música vai tocar quando eu passar vergonha?',
      'Devo dizer “só mais uma saideira” hoje?',
      'Quem aqui vai virar meme no grupo do WhatsApp amanhã?'
    ]
  },
  {
    id: 'firma',
    label: 'Firma',
    icon: '💼',
    questions: [
      'Aquela reunião poderia ter sido um e-mail?',
      'Vou ganhar aumento ou só mais serviço este semestre?',
      'O que o RH realmente acha do meu perfil?',
      'Meu chefe já percebeu quando eu estou fingindo produtividade?',
      'Vou pedir demissão na segunda-feira ou aguentar mais um mês?',
      'Qual vai ser o próximo imprevisto faltando 5 minutos para o expediente acabar?',
      'Quem da equipe finge que entende as planilhas?',
      'Quando vou conseguir tirar férias sem ninguém me ligar?'
    ]
  },
  {
    id: 'amor',
    label: 'Amor & Ex',
    icon: '💘',
    questions: [
      'Devo desbloquear ou continuar fingindo que esqueci?',
      'O meu próximo contatinho vai ser golpe ou romance?',
      'Por que eu só me apaixono por quem não presta?',
      'Quem está olhando minhas redes sociais escondido agora?',
      'O que o meu ex conta por aí sobre mim?',
      'Vai dar namoro ou só mais uma história constrangedora?',
      'Devo mandar “oi, sumido(a)” esta semana?',
      'Qual é o maior sinal vermelho que eu estou ignorando?'
    ]
  }
];

export const SECRET_QUESTIONS = QUESTION_PACKS.flatMap(pack => pack.questions);

export const BOT_NAMES = ['Dona Zefa', 'Chico Lua', 'Severina', 'Mestre Galo', 'Estrela', 'Zéfiro', 'Íris', 'Balthazar'];
export const BOT_CARD_NAMES = [
  'O Cachorro em Brasa', 'O Olho Cogumelo', 'A Faca na Maré', 'O Espelho da Morte',
  'O Galo da Meia-Noite', 'A Vela do Bode', 'A Coroa de Pimenta', 'O Tambor Fantasma'
];
export const BOT_STARTS = [
  '{carta} anuncia uma reviravolta inesperada no teu mês',
  '{carta} traz um sinal claro bem na hora do boleto',
  'Você vai receber uma mensagem suspeita ainda esta semana',
  '{carta} revela uma fofoca pesada circulando sobre você',
  'Você vai tropeçar numa sorte absurda no meio da rua',
  'O destino traz uma surpresa bizarra para o teu fim de semana'
];
export const BOT_ENDS = [
  'o universo devolve tudo em dobro na sexta-feira.',
  'ninguém na sala tem coragem de te contar a verdade.',
  'você finge costume e muda de assunto bem rápido.',
  'o espelho racha de puro susto com a tua reação.',
  'todo mundo no grupo já desconfiava desde o carnaval.',
  'até o Wi-Fi cai de vergonha alheia na mesma hora.'
];

export const STEP_DURATION = 90;
