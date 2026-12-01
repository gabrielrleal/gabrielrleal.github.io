export const REALMS = [
  { name: 'Cosmos', emojis: ['🌕', '🔥', '🌊', '⚡', '☄️', '🌌', '🌪️', '☀️'] },
  { name: 'Vegetal', emojis: ['🍄', '🌵', '🌹', '🌿', '🌶️', '🌳', '🌻', '🧄'] },
  { name: 'Animal', emojis: ['🐕', '🦉', '🐍', '🐓', '🐐', '🦋', '🕷️', '🐟'] },
  { name: 'Humano', emojis: ['👁️', '🗡️', '🪞', '👑', '🥁', '🔑', '👞', '🍷'] },
  { name: 'Espiritual', emojis: ['💀', '🔮', '🕯️', '🧿', '🎭', '⏳', '🕸️', '🌙'] }
];

// 7 Cartas da Bruxa FIXAS com SVGs vetoriais exclusivos em estilo xilogravura
export const WITCH_CARDS = [
  {
    id: 'oposicao',
    title: 'A Oposição',
    word: 'MAS...',
    placeholder: 'algo inesperado muda tudo no último segundo',
    icon: '⚔️',
    svg: `<svg viewBox="0 0 120 120" class="w-full h-full" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <line x1="24" y1="96" x2="96" y2="24" stroke="#d4af37" stroke-width="3.2"/>
      <path d="M96 24 L82 28 L92 38 Z" fill="rgba(244,236,216,0.2)"/>
      <line x1="22" y1="78" x2="42" y2="98" stroke="#d4af37" stroke-width="3.5"/>
      <line x1="96" y1="96" x2="24" y2="24" stroke-width="3.2"/>
      <path d="M24 24 L38 28 L28 38 Z" fill="rgba(244,236,216,0.2)"/>
      <line x1="78" y1="98" x2="98" y2="78" stroke-width="3.5"/>
      <circle cx="60" cy="60" r="6" fill="#d4af37" stroke="none"/>
    </svg>`
  },
  {
    id: 'segredo',
    title: 'O Segredo',
    word: 'PORQUE...',
    placeholder: 'o universo decidiu te pregar uma peça',
    icon: '👁️',
    svg: `<svg viewBox="0 0 120 120" class="w-full h-full" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M60 12 L60 26 M60 94 L60 108 M22 26 L32 36 M98 26 L88 36 M22 94 L32 84 M98 94 L88 84" stroke="#d4af37" stroke-width="2.4"/>
      <path d="M14 60 Q60 22 106 60 Q60 98 14 60 Z" fill="rgba(244,236,216,0.14)"/>
      <circle cx="60" cy="60" r="18" stroke="#d4af37" stroke-width="3"/>
      <circle cx="60" cy="60" r="8" fill="currentColor"/>
      <circle cx="63" cy="57" r="2.5" fill="#4a0c0e" stroke="none"/>
    </svg>`
  },
  {
    id: 'sentenca',
    title: 'A Sentença',
    word: 'PORTANTO...',
    placeholder: 'prepare-se e já avise a família',
    icon: '⚖️',
    svg: `<svg viewBox="0 0 120 120" class="w-full h-full" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <line x1="60" y1="18" x2="60" y2="100" stroke="#d4af37" stroke-width="3.5"/>
      <path d="M38 100 L82 100 L72 90 L48 90 Z" fill="rgba(212,175,55,0.35)" stroke="#d4af37"/>
      <line x1="22" y1="34" x2="98" y2="34" stroke-width="3.5"/>
      <circle cx="60" cy="22" r="5" fill="#d4af37" stroke="none"/>
      <path d="M26 34 L16 66 L36 66 Z" fill="rgba(244,236,216,0.12)"/>
      <path d="M14 66 Q26 78 38 66 Z" fill="currentColor"/>
      <path d="M94 34 L84 66 L104 66 Z" fill="rgba(244,236,216,0.12)"/>
      <path d="M82 66 Q94 78 106 66 Z" fill="currentColor"/>
    </svg>`
  },
  {
    id: 'espelho',
    title: 'O Espelho',
    word: 'ASSIM COMO...',
    placeholder: 'aconteceu no teu último carnaval',
    icon: '🪞',
    svg: `<svg viewBox="0 0 120 120" class="w-full h-full" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <ellipse cx="60" cy="52" rx="30" ry="38" fill="rgba(244,236,216,0.12)" stroke="#d4af37" stroke-width="3.5"/>
      <ellipse cx="60" cy="52" rx="22" ry="30" stroke="currentColor" stroke-width="1.8" stroke-dasharray="4 3"/>
      <path d="M60 34 L63 44 L73 47 L63 50 L60 60 L57 50 L47 47 L57 44 Z" fill="#d4af37" stroke="none"/>
      <circle cx="50" cy="64" r="2.5" fill="currentColor" stroke="none"/>
      <circle cx="70" cy="60" r="2" fill="currentColor" stroke="none"/>
      <line x1="60" y1="90" x2="60" y2="108" stroke="#d4af37" stroke-width="4"/>
      <path d="M48 108 L72 108" stroke="#d4af37" stroke-width="3"/>
    </svg>`
  },
  {
    id: 'condicao',
    title: 'A Condição',
    word: 'A NÃO SER QUE...',
    placeholder: 'você faça algo para impedir antes da meia-noite',
    icon: '📜',
    svg: `<svg viewBox="0 0 120 120" class="w-full h-full" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M30 22 H84 A8 8 0 0 1 84 38 H38 V96 H86 A8 8 0 0 0 94 88 V30" fill="rgba(244,236,216,0.14)"/>
      <path d="M30 22 A8 8 0 0 0 22 30 V90 A8 8 0 0 0 30 98 H86" stroke-width="3"/>
      <line x1="46" y1="50" x2="78" y2="50" stroke-width="2.4"/>
      <line x1="46" y1="62" x2="74" y2="62" stroke-width="2.4"/>
      <circle cx="72" cy="80" r="10" fill="rgba(212,175,55,0.35)" stroke="#d4af37" stroke-width="2.6"/>
      <path d="M68 90 L66 104 L72 99 L78 104 L76 90" stroke="#d4af37" stroke-width="2.2"/>
    </svg>`
  },
  {
    id: 'escolha',
    title: 'A Escolha',
    word: 'OU ENTÃO...',
    placeholder: 'vai acabar numa situação ainda mais suspeita',
    icon: '🧭',
    svg: `<svg viewBox="0 0 120 120" class="w-full h-full" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="60" cy="60" r="40" fill="rgba(244,236,216,0.14)" stroke="#d4af37" stroke-width="3.2"/>
      <circle cx="60" cy="60" r="30" stroke="currentColor" stroke-width="1.8" stroke-dasharray="4 4"/>
      <path d="M60 24 L68 52 L96 60 L68 68 L60 96 L52 68 L24 60 L52 52 Z" fill="rgba(212,175,55,0.22)" stroke="currentColor" stroke-width="2.4"/>
      <polygon points="60,28 65,60 60,55 55,60" fill="#d4af37" stroke="none"/>
      <circle cx="60" cy="60" r="4" fill="#d4af37" stroke="none"/>
    </svg>`
  },
  {
    id: 'tempo',
    title: 'O Tempo',
    word: 'ENQUANTO...',
    placeholder: 'você só queria viver um dia em paz',
    icon: '⏳',
    svg: `<svg viewBox="0 0 120 120" class="w-full h-full" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <line x1="30" y1="20" x2="90" y2="20" stroke="#d4af37" stroke-width="4"/>
      <line x1="30" y1="100" x2="90" y2="100" stroke="#d4af37" stroke-width="4"/>
      <path d="M36 20 C36 46 54 54 60 60 C66 54 84 46 84 20 Z" fill="rgba(244,236,216,0.14)"/>
      <path d="M36 100 C36 74 54 66 60 60 C66 66 84 74 84 100 Z" fill="rgba(244,236,216,0.14)"/>
      <path d="M44 96 L60 78 L76 96 Z" fill="rgba(212,175,55,0.45)" stroke="#d4af37" stroke-width="2"/>
      <line x1="60" y1="60" x2="60" y2="76" stroke="#d4af37" stroke-width="2.2" stroke-dasharray="2 3"/>
    </svg>`
  }
];

// 8 Selos do Destino para a Carta III (Fundo Pergaminho, Tinta Preta/Sépia Xilogravura)
export const DESTINY_SEALS = [
  {
    id: 'bobo',
    title: 'O Bobo',
    icon: '🤡',
    svg: `<svg viewBox="0 0 120 120" class="w-full h-full" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22 52 Q36 16 60 42 Q84 16 98 52 Q78 46 60 56 Q42 46 22 52 Z" fill="rgba(22,18,16,0.12)"/>
      <circle cx="20" cy="54" r="5" fill="currentColor"/>
      <circle cx="100" cy="54" r="5" fill="currentColor"/>
      <circle cx="60" cy="24" r="5" fill="currentColor"/>
      <path d="M60 42 L60 28"/>
      <circle cx="60" cy="76" r="24"/>
      <path d="M48 72 L53 72 M67 72 L72 72" stroke-width="3.5"/>
      <path d="M47 84 Q60 95 73 84" stroke-width="3"/>
    </svg>`
  },
  {
    id: 'caveira',
    title: 'A Caveira',
    icon: '💀',
    svg: `<svg viewBox="0 0 120 120" class="w-full h-full" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M28 56 C28 32 42 18 60 18 C78 18 92 32 92 56 C92 70 84 78 78 82 L78 96 L42 96 L42 82 C36 78 28 70 28 56 Z" fill="rgba(22,18,16,0.08)"/>
      <circle cx="46" cy="56" r="9" fill="currentColor"/>
      <circle cx="74" cy="56" r="9" fill="currentColor"/>
      <path d="M60 66 L55 76 L65 76 Z" fill="currentColor"/>
      <path d="M50 86 L50 96 M60 86 L60 96 M70 86 L70 96"/>
    </svg>`
  },
  {
    id: 'coroa',
    title: 'A Coroa',
    icon: '👑',
    svg: `<svg viewBox="0 0 120 120" class="w-full h-full" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 84 L26 36 L48 58 L60 26 L72 58 L94 36 L102 84 Z" fill="rgba(22,18,16,0.12)"/>
      <rect x="20" y="84" width="80" height="12" rx="3" fill="currentColor"/>
      <circle cx="26" cy="30" r="4" fill="currentColor"/>
      <circle cx="60" cy="20" r="5" fill="currentColor"/>
      <circle cx="94" cy="30" r="4" fill="currentColor"/>
      <circle cx="60" cy="68" r="5"/>
    </svg>`
  },
  {
    id: 'serpente',
    title: 'A Serpente',
    icon: '🐍',
    svg: `<svg viewBox="0 0 120 120" class="w-full h-full" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">
      <path d="M60 20 C84 20 88 40 60 50 C32 60 36 80 64 86 C82 90 86 102 60 104"/>
      <ellipse cx="52" cy="22" rx="10" ry="7" fill="currentColor"/>
      <path d="M40 22 L30 18 M40 22 L30 26" stroke-width="2.5"/>
      <circle cx="50" cy="20" r="1.8" fill="#f4ecd8" stroke="none"/>
    </svg>`
  },
  {
    id: 'ouro',
    title: 'O Ouro',
    icon: '💰',
    svg: `<svg viewBox="0 0 120 120" class="w-full h-full" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="60" cy="60" r="38" fill="rgba(22,18,16,0.08)"/>
      <circle cx="60" cy="60" r="30" stroke-dasharray="5 4" stroke-width="2"/>
      <path d="M60 34 L60 86 M70 46 C70 40 50 40 50 48 C50 58 72 58 72 70 C72 78 50 80 48 72" stroke-width="4"/>
    </svg>`
  },
  {
    id: 'amor',
    title: 'A Chama',
    icon: '❤️‍🔥',
    svg: `<svg viewBox="0 0 120 120" class="w-full h-full" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M60 98 C60 98 20 74 20 46 C20 30 34 22 46 28 C53 31 58 38 60 44 C62 38 67 31 74 28 C86 22 100 30 100 46 C100 74 60 98 60 98 Z" fill="rgba(22,18,16,0.12)"/>
      <path d="M60 30 C64 20 70 16 66 10 M54 26 C50 18 54 12 50 10" stroke-width="2.5"/>
      <path d="M46 56 L74 56 M60 44 L60 76" stroke-width="2.2"/>
    </svg>`
  },
  {
    id: 'lua',
    title: 'A Lua',
    icon: '🌙',
    svg: `<svg viewBox="0 0 120 120" class="w-full h-full" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M72 22 A38 38 0 1 0 72 98 A28 28 0 1 1 72 22 Z" fill="rgba(22,18,16,0.14)"/>
      <path d="M78 44 L81 52 L89 55 L81 58 L78 66 L75 58 L67 55 L75 52 Z" fill="currentColor" stroke="none"/>
      <circle cx="88" cy="34" r="3" fill="currentColor" stroke="none"/>
      <circle cx="88" cy="78" r="2.5" fill="currentColor" stroke="none"/>
    </svg>`
  },
  {
    id: 'galo',
    title: 'O Galo',
    icon: '🐓',
    svg: `<svg viewBox="0 0 120 120" class="w-full h-full" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M44 34 C44 22 54 18 58 26 C62 18 72 22 70 32" fill="rgba(22,18,16,0.18)"/>
      <path d="M48 36 C36 42 36 62 46 74 C56 84 78 84 86 68 C94 52 88 38 78 42 C72 44 68 50 62 50 C58 42 56 36 48 36 Z" fill="rgba(22,18,16,0.1)"/>
      <path d="M36 46 L26 50 L36 54" fill="currentColor"/>
      <circle cx="46" cy="46" r="2.5" fill="currentColor" stroke="none"/>
      <path d="M56 82 L52 102 M70 80 L74 102 M44 102 L60 102 M66 102 L82 102"/>
    </svg>`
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
