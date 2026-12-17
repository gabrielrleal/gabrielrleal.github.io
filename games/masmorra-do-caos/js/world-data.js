export const CHARACTER_STYLES = [
  { id: 'vermelho', name: 'Aventureira', color: '#d9534f', accent: '#f7d6d5', accessory: 'lenço' },
  { id: 'azul', name: 'Sonhador', color: '#3b7ddd', accent: '#d6e5fb', accessory: 'chapeu' },
  { id: 'verde', name: 'Esperto', color: '#3c9d67', accent: '#d6f0e1', accessory: 'capuz' },
  { id: 'roxo', name: 'Dramático', color: '#845ec2', accent: '#e5dcf7', accessory: 'boina' },
  { id: 'laranja', name: 'Comilão', color: '#e67e22', accent: '#fbe2cc', accessory: 'toca' },
  { id: 'amarelo', name: 'Bagunceiro', color: '#d4a017', accent: '#f9eec7', accessory: 'coroa' }
];

export const BOT_NAMES = ['Ana', 'Beto', 'Lulu', 'Zeca', 'Nina', 'Tico'];

export const WEATHERS = [
  { id: 'manha', label: 'Manhã Dourada', skyTop: '#e6f2fa', skyBot: '#faf6ec', tint: 'rgba(255,235,180,0.12)' },
  { id: 'tarde', label: 'Pôr do Sol', skyTop: '#f6d5b8', skyBot: '#fbead8', tint: 'rgba(230,126,34,0.10)' },
  { id: 'chuva', label: 'Chuva Súbita', skyTop: '#cfdce6', skyBot: '#e3ebf0', tint: 'rgba(59,125,221,0.08)' },
  { id: 'noite', label: 'Noite Estrelada', skyTop: '#2f3a56', skyBot: '#4d5c7d', tint: 'rgba(47,58,86,0.12)' }
];

export const NIGHT_GOALS = [
  {
    text: 'Só queriam devolver um livro atrasado na biblioteca real',
    verdictChaos: 'Spoiler: o livro continua atrasado — e agora a biblioteca tem uma multa lendária.',
    verdictCalm: 'No fim, quase chegaram na biblioteca (só erraram o caminho umas três vezes).'
  },
  {
    text: 'Prometeram ao prefeito não causar nenhum escândalo hoje',
    verdictChaos: 'Resultado: a promessa durou menos de dez minutos — o prefeito já desistiu.',
    verdictCalm: 'Tecnicamente não houve escândalo — só uns boatos bem difíceis de explicar.'
  },
  {
    text: 'Estavam tentando entregar um bolo intacto no castelo',
    verdictChaos: 'Sobre o bolo: sobrou uma migalha no chão e uma história pra vida inteira.',
    verdictCalm: 'O bolo chegou meio torto, mas ninguém teve coragem de reclamar.'
  },
  {
    text: 'Juraram passar pela cidade sem chamar atenção',
    verdictChaos: 'Plano de discrição: fracasso absoluto, viraram assunto do reino inteiro.',
    verdictCalm: 'Passaram quase despercebidos — tirando os aplausos no meio do caminho.'
  }
];

export const PLACES = [
  {
    id: 'taverna',
    name: 'A Taverna da Esquina',
    shortName: 'Taverna',
    inShort: 'na Taverna',
    fromShort: 'da Taverna',
    icon: '🍺',
    region: 'cidade',
    artType: 'taverna',
    inPhrase: 'numa taverna movimentada perto da mesa',
    goLabel: 'Entrar na Taverna',
    prop: 'mesa',
    propLabel: 'a mesa',
    propVerb: 'Virar a mesa inteira',
    propPast: 'virou a mesa da taverna',
    crisisText: 'o lustre de velas começou a balançar solto bem em cima da mesa!',
    temptText: 'acharam uma bolsa de moedas esquecida debaixo da cadeira.',
    hasFrontTable: true,
    neighbors: ['mercado', 'porto', 'porao']
  },
  {
    id: 'porao',
    name: 'O Porão da Taverna',
    shortName: 'Porão',
    inShort: 'no Porão',
    fromShort: 'do Porão',
    icon: '🪜',
    region: 'subterraneo',
    artType: 'porao',
    inPhrase: 'no porão cheio de barris suspeitos',
    goLabel: 'Descer pro Porão',
    prop: 'barris',
    propLabel: 'os barris',
    propVerb: 'Abrir a torneira dos barris',
    propPast: 'inundou o porão de espuma',
    crisisText: 'um barril gigante começou a rolar ladeira abaixo na direção do grupo!',
    temptText: 'encontraram um tonel dourado escrito "NÃO ABRIR".',
    hasFrontTable: false,
    neighbors: ['taverna', 'porto', 'masmorra']
  },
  {
    id: 'mercado',
    name: 'O Mercado Lotado',
    shortName: 'Mercado',
    inShort: 'no Mercado',
    fromShort: 'do Mercado',
    icon: '🍎',
    region: 'cidade',
    artType: 'mercado',
    inPhrase: 'no mercado perto da barraca de frutas',
    goLabel: 'Ir pro Mercado',
    prop: 'barraca',
    propLabel: 'a barraca de frutas',
    propVerb: 'Derrubar a barraca de frutas',
    propPast: 'derrubou a barraca de frutas',
    crisisText: 'uma pilha de melancias começou a desmoronar no meio da rua!',
    temptText: 'viram uma banca sem dono vendendo "poções da sorte" por 1 moeda.',
    hasFrontTable: false,
    neighbors: ['taverna', 'praca', 'ponte']
  },
  {
    id: 'porto',
    name: 'O Porto Nebuloso',
    shortName: 'Porto',
    inShort: 'no Porto',
    fromShort: 'do Porto',
    icon: '⚓',
    region: 'porto',
    artType: 'porto',
    inPhrase: 'no cais do porto ao lado das cordas',
    goLabel: 'Descer pro Porto',
    prop: 'cordas',
    propLabel: 'as cordas do cais',
    propVerb: 'Soltar as cordas do cais',
    propPast: 'soltou as cordas do cais',
    crisisText: 'a prancha do cais começou a deslizar pro mar com todo mundo em cima!',
    temptText: 'avistaram um baú misterioso balançando na beira da água.',
    hasFrontTable: false,
    neighbors: ['navio', 'ponte', 'taverna']
  },
  {
    id: 'navio',
    name: 'O Navio no Cais',
    shortName: 'Navio',
    inShort: 'no Navio',
    fromShort: 'do Navio',
    icon: '⛵',
    region: 'porto',
    artType: 'navio',
    inPhrase: 'no convés de um navio perto do leme',
    goLabel: 'Subir no Navio',
    prop: 'leme',
    propLabel: 'o leme do navio',
    propVerb: 'Girar o leme todo de uma vez',
    propPast: 'girou o leme do navio',
    crisisText: 'o navio soltou as amarras sozinho e começou a rodar em círculos!',
    temptText: 'encontraram o mapa do tesouro do capitão largado em cima do leme.',
    hasFrontTable: false,
    neighbors: ['porto', 'ponte', 'mercado']
  },
  {
    id: 'ponte',
    name: 'A Ponte do Rio',
    shortName: 'Ponte',
    inShort: 'na Ponte',
    fromShort: 'da Ponte',
    icon: '🌉',
    region: 'estrada',
    artType: 'ponte',
    inPhrase: 'numa ponte estreita diante da cancela',
    goLabel: 'Atravessar a Ponte',
    prop: 'cancela',
    propLabel: 'a cancela da ponte',
    propVerb: 'Pular a cancela correndo',
    propPast: 'pulou a cancela da ponte',
    crisisText: 'uma tábua da ponte rangeu alto e quase derrubou todo mundo no rio!',
    temptText: 'acharam uma caixa de pedágio destrancada bem ao lado da cancela.',
    hasFrontTable: false,
    neighbors: ['mercado', 'porto', 'praca']
  },
  {
    id: 'praca',
    name: 'A Praça Central',
    shortName: 'Praça',
    inShort: 'na Praça',
    fromShort: 'da Praça',
    icon: '🏛️',
    region: 'nobreza',
    artType: 'praca',
    inPhrase: 'na praça diante do pedestal vazio',
    goLabel: 'Ir pra Praça Central',
    prop: 'pedestal',
    propLabel: 'o pedestal',
    propVerb: 'Subir no pedestal e posar',
    propPast: 'virou estátua na praça',
    crisisText: 'a multidão achou que vocês eram a atração principal e começou a aplaudir!',
    temptText: 'havia um envelope lacrado com "CONVITE VIP — 1 PESSOA" em cima do pedestal.',
    hasFrontTable: false,
    neighbors: ['mercado', 'banquete', 'ponte']
  },
  {
    id: 'banquete',
    name: 'O Salão do Banquete',
    shortName: 'Banquete',
    inShort: 'no Banquete',
    fromShort: 'do Banquete',
    icon: '🎂',
    region: 'nobreza',
    artType: 'banquete',
    inPhrase: 'num banquete ao lado do bolo gigante',
    goLabel: 'Entrar no Banquete Real',
    prop: 'bolo',
    propLabel: 'o bolo gigante',
    propVerb: 'Atacar o bolo antes do brinde',
    propPast: 'atacou o bolo real',
    crisisText: 'o bolo de três andares começou a inclinar perigosamente pro lado!',
    temptText: 'a coroa reserva do Rei estava dando sopa na ponta da mesa.',
    hasFrontTable: true,
    chaosRedirect: 'masmorra',
    neighbors: ['praca', 'masmorra', 'mercado']
  },
  {
    id: 'masmorra',
    name: 'A Masmorra do Castelo',
    shortName: 'Masmorra',
    inShort: 'na Masmorra',
    fromShort: 'da Masmorra',
    icon: '⛓️',
    region: 'subterraneo',
    artType: 'masmorra',
    inPhrase: 'numa cela perto da alavanca das grades',
    goLabel: 'Explorar a Masmorra',
    prop: 'grades',
    propLabel: 'a alavanca das grades',
    propVerb: 'Puxar a alavanca das grades',
    propPast: 'abriu todas as celas',
    crisisText: 'a tocha da parede caiu e apagou quase toda a luz da cela!',
    temptText: 'viram um molho de chaves pendurado a um palmo das grades.',
    hasFrontTable: false,
    neighbors: ['porao', 'praca', 'ponte']
  }
];

export const INTRUDERS = [
  { id: 'valentao', shortName: 'Valentão', defName: 'o Valentão', ofName: 'do Valentão', article: 'um valentão carrancudo', motive: 'querendo arrumar confusão', regions: ['cidade', 'porto'], color: '#544b45', hat: 'none', mood: 'angry', species: 'human' },
  { id: 'ganso', shortName: 'Ganso Furioso', defName: 'o Ganso Furioso', ofName: 'do Ganso Furioso', article: 'um ganso furioso', motive: 'exigindo que devolvam o pão', regions: ['cidade', 'porto', 'estrada'], color: '#fffdf8', hat: 'none', mood: 'angry', species: 'goose' },
  { id: 'guarda', shortName: 'Guarda Real', defName: 'o Guarda Real', ofName: 'do Guarda Real', article: 'um guarda desconfiado', motive: 'pedindo os documentos do grupo', regions: ['nobreza', 'estrada', 'subterraneo'], color: '#48627a', hat: 'elmo', mood: 'stern', species: 'human' },
  { id: 'vendedor', shortName: 'Vendedor', defName: 'o Vendedor', ofName: 'do Vendedor', article: 'um vendedor trambiqueiro', motive: 'empurrando uma poção duvidosa', regions: ['cidade', 'porto', 'estrada'], color: '#8e5c42', hat: 'chapeu', mood: 'smug', species: 'human' },
  { id: 'nobre', shortName: 'Nobre Esnobe', defName: 'o Nobre Esnobe', ofName: 'do Nobre Esnobe', article: 'um nobre esnobe', motive: 'reclamando que atrapalham a vista', regions: ['nobreza', 'cidade'], color: '#6c4f82', hat: 'coroa', mood: 'stern', species: 'human' },
  { id: 'bardo', shortName: 'Bardo', defName: 'o Bardo', ofName: 'do Bardo', article: 'um bardo empolgado', motive: 'querendo cantar sobre vocês', regions: ['cidade', 'nobreza', 'estrada'], color: '#b5535c', hat: 'boina', mood: 'happy', species: 'human' },
  { id: 'marujo', shortName: 'Marujo', defName: 'o Marujo', ofName: 'do Marujo', article: 'um marujo suspeito', motive: 'recrutando gente sem perguntar', regions: ['porto'], color: '#2f5d7c', hat: 'boina', mood: 'smug', species: 'human' },
  { id: 'mago', shortName: 'Mago', defName: 'o Mago', ofName: 'do Mago', article: 'um mago atrapalhado', motive: 'procurando um feitiço perdido', regions: ['subterraneo', 'nobreza'], color: '#4a5da8', hat: 'chapeu', mood: 'happy', species: 'human' },
  { id: 'gato_rei', shortName: 'Gato de Coroa', defName: 'o Gato de Coroa', ofName: 'do Gato de Coroa', article: 'um gato gigante de coroa', motive: 'exigindo respeito imediato', regions: ['nobreza', 'cidade', 'subterraneo'], color: '#d48c46', hat: 'coroa', mood: 'smug', species: 'cat' },
  { id: 'carcereiro', shortName: 'Carcereiro', defName: 'o Carcereiro', ofName: 'do Carcereiro', article: 'um carcereiro bocejando', motive: 'sem lembrar quem trancou ali', regions: ['subterraneo'], color: '#5f6b64', hat: 'elmo', mood: 'stern', species: 'human' }
];

function pickRandom(list, rng) {
  if (!Array.isArray(list) || list.length === 0) return null;
  return list[Math.floor(rng() * list.length)] || list[0];
}

export function getPlaceById(id) {
  return PLACES.find(p => p.id === id) || PLACES[0];
}

/**
 * Gera 4 opções sob medida para o ARQUÉTIPO DA CENA:
 * - 'confronto': visitante barra/provoca o grupo
 * - 'imprevisto': o cenário físico sai do controle
 * - 'tentacao': dilema com tesouro/objeto irresistível
 * - 'conflito': atrito social direto entre os amigos
 */
export function buildProceduralOptions(
  place,
  intruder,
  { archetype = 'confronto', buddyName = null, rng = Math.random } = {}
) {
  const buddy = buddyName || 'o amigo do lado';

  if (archetype === 'imprevisto') {
    return [
      {
        id: 'caos',
        vibe: 'caos',
        icon: '💥',
        label: place.propVerb,
        bubble: 'SEGURA ESSA!',
        reactionLine: `{name} resolveu no susto e ${place.propPast}!`,
        actionPast: place.propPast,
        memoryTag: place.propPast
      },
      {
        id: 'charme',
        vibe: 'charme',
        icon: '🤝',
        label: `Pedir ajuda para ${intruder.defName}`,
        bubble: 'Dá uma força!',
        reactionLine: `{name} chamou ${intruder.defName} no sorriso pra segurar tudo.`,
        actionPast: `chamou ${intruder.defName} pra ajudar`,
        memoryTag: `pediu ajuda pra ${intruder.defName}`
      },
      {
        id: 'fuga',
        vibe: 'fuga',
        icon: '🏃',
        label: `Usar ${buddy} de escudo`,
        bubble: 'Vai na frente!',
        reactionLine: `{name} deu um pulo pra trás e deixou ${buddy} segurando o pepino!`,
        actionPast: `deixou ${buddy} segurando o pepino`,
        memoryTag: `usou ${buddy} de escudo`
      },
      {
        id: 'drama',
        vibe: 'drama',
        icon: '🎬',
        label: 'Narrar o desastre em câmera lenta',
        bubble: 'NÃÃÃÃO!',
        reactionLine: `{name} se jogou no ar gritando "NÃÃÃÃO!" em câmera lenta!`,
        actionPast: 'narrou o desastre em câmera lenta',
        memoryTag: 'gritou em câmera lenta'
      }
    ];
  }

  if (archetype === 'tentacao') {
    return [
      {
        id: 'caos',
        vibe: 'caos',
        icon: '⚡',
        label: 'Pegar correndo sem olhar pra trás',
        bubble: 'ACHADO NÃO É ROUBADO!',
        reactionLine: `{name} agarrou tudo correndo gritando "achado não é roubado!"`,
        actionPast: 'saiu correndo com o prêmio',
        memoryTag: 'pegou o prêmio correndo'
      },
      {
        id: 'charme',
        vibe: 'charme',
        icon: '🎁',
        label: `Oferecer metade para ${intruder.defName}`,
        bubble: 'Rachamos no meio!',
        reactionLine: `{name} piscou pra ${intruder.defName} propondo rachar tudo no meio.`,
        actionPast: `propôs um acordo pra ${intruder.defName}`,
        memoryTag: `fez acordo com ${intruder.defName}`
      },
      {
        id: 'fuga',
        vibe: 'fuga',
        icon: '🤭',
        label: `Botar no bolso de ${buddy}`,
        bubble: 'É seu agora!',
        reactionLine: `{name} enfiou a prova do crime no bolso de ${buddy} de fininho!`,
        actionPast: `escondeu tudo no bolso de ${buddy}`,
        memoryTag: `enfiou a culpa no bolso de ${buddy}`
      },
      {
        id: 'drama',
        vibe: 'drama',
        icon: '👑',
        label: 'Declarar que pertence à realeza',
        bubble: 'É DO REINO!',
        reactionLine: `{name} ergueu o achado pro alto como se fosse coroado na hora!`,
        actionPast: 'fez cerimônia real com o achado',
        memoryTag: 'se coroou com o achado'
      }
    ];
  }

  if (archetype === 'conflito') {
    return [
      {
        id: 'caos',
        vibe: 'caos',
        icon: '🌪️',
        label: `Distrair tudo: ${place.propVerb.toLowerCase()}`,
        bubble: 'OLHA LÁ!',
        reactionLine: `{name} criou uma distração absurda e ${place.propPast}!`,
        actionPast: place.propPast,
        memoryTag: place.propPast
      },
      {
        id: 'charme',
        vibe: 'charme',
        icon: '🛡️',
        label: `Defender ${buddy} com lábia`,
        bubble: 'Ele é inocente!',
        reactionLine: `{name} defendeu ${buddy} com tanta convicção que dobrou ${intruder.defName}.`,
        actionPast: `defendeu ${buddy} na lábia`,
        memoryTag: `defendeu ${buddy}`
      },
      {
        id: 'fuga',
        vibe: 'fuga',
        icon: '🗣️',
        label: `Entregar ${buddy} na hora`,
        bubble: `Foi ${buddy}!`,
        reactionLine: `{name} apontou pra ${buddy} sem hesitar: "foi tudo ideia de ${buddy}!"`,
        actionPast: `entregou ${buddy} na cara dura`,
        memoryTag: `entregou ${buddy}`
      },
      {
        id: 'drama',
        vibe: 'drama',
        icon: '🌟',
        label: 'Assumir a culpa como herói trágico',
        bubble: 'LEVEM A MIM!',
        reactionLine: `{name} bateu no peito gritando "LEVEM A MIM!" com pose de novela!`,
        actionPast: 'se sacrificou como herói de novela',
        memoryTag: 'fez sacrifício dramático'
      }
    ];
  }

  // Arquétipo padrão: 'confronto'
  const charmeChoices = [
    {
      label: `Puxar papo com ${intruder.defName}`,
      icon: '🥂',
      bubble: 'Senta aí!',
      reactionLine: `{name} puxou papo com ${intruder.defName} como se fossem velhos amigos.`,
      actionPast: `puxou papo com ${intruder.defName}`,
      memoryTag: `fez amizade com ${intruder.defName}`
    },
    {
      label: `Elogiar o estilo ${intruder.ofName}`,
      icon: '✨',
      bubble: 'Que estilo!',
      reactionLine: `{name} elogiou o estilo ${intruder.ofName} até deixar sem graça.`,
      actionPast: `elogiou o estilo ${intruder.ofName}`,
      memoryTag: `elogiou ${intruder.defName}`
    }
  ];

  const fugaChoices = [
    {
      label: `Jogar a culpa em ${buddy}`,
      icon: '👉',
      bubble: `Foi ${buddy}!`,
      reactionLine: `{name} apontou pra ${buddy} gritando: "a ideia foi toda de ${buddy}!"`,
      actionPast: `jogou a culpa em ${buddy}`,
      memoryTag: `jogou a culpa em ${buddy}`
    },
    {
      label: `Se esconder atrás de ${buddy}`,
      icon: '🙈',
      bubble: 'Tô invisível...',
      reactionLine: `{name} se escondeu atrás de ${buddy} fingindo ser turista.`,
      actionPast: `se escondeu atrás de ${buddy}`,
      memoryTag: `se escondeu atrás de ${buddy}`
    }
  ];

  const dramaChoices = [
    {
      label: 'Fazer um discurso dramático',
      icon: '🎭',
      bubble: 'OUÇAM-ME!',
      reactionLine: `{name} subiu num banco e fez um discurso épico sobre amizade!`,
      actionPast: 'fez um discurso épico',
      memoryTag: `discursou ${place.inShort}`
    },
    {
      label: `Desafiar ${intruder.defName} na encarada`,
      icon: '👀',
      bubble: 'Sem piscar!',
      reactionLine: `{name} travou um duelo de encarada com ${intruder.defName}!`,
      actionPast: `encarou ${intruder.defName} sem piscar`,
      memoryTag: `encarou ${intruder.defName}`
    }
  ];

  return [
    {
      id: 'caos',
      vibe: 'caos',
      icon: '💥',
      label: place.propVerb,
      bubble: 'VAI DAR BOM!',
      reactionLine: `{name} não pensou duas vezes e ${place.propPast}!`,
      actionPast: place.propPast,
      memoryTag: place.propPast
    },
    { id: 'charme', vibe: 'charme', ...pickRandom(charmeChoices, rng) },
    { id: 'fuga', vibe: 'fuga', ...pickRandom(fugaChoices, rng) },
    { id: 'drama', vibe: 'drama', ...pickRandom(dramaChoices, rng) }
  ];
}

export function getNextDestinations(
  place,
  { forcedNextPlaceId = null, visitedPlaceIds = [], heat = 0, rng = Math.random } = {}
) {
  if (forcedNextPlaceId) {
    const forced = getPlaceById(forcedNextPlaceId);
    return [
      {
        id: forced.id,
        name: forced.shortName,
        icon: forced.icon,
        tag: 'Consequência',
        label: `Ir para ${forced.shortName}`
      }
    ];
  }

  const neighbors = (place.neighbors || []).map(getPlaceById);
  const unvisited = neighbors.filter(n => !visitedPlaceIds.includes(n.id));
  const visited = neighbors.filter(n => visitedPlaceIds.includes(n.id));
  const ordered = [...unvisited, ...visited];

  const picked = ordered.slice(0, 2).map((dest, idx) => ({
    id: dest.id,
    name: dest.shortName,
    icon: dest.icon,
    tag: idx === 0 ? 'Caminho Seguro' : 'Caminho Arriscado',
    label: dest.goLabel
  }));

  // 3ª opção: caminho secreto/imprevisto para dar sensação de mundo aberto!
  const secretPool = PLACES.filter(
    p => p.id !== place.id && !picked.some(d => d.id === p.id) && !visitedPlaceIds.includes(p.id)
  );
  if (secretPool.length > 0 && (heat >= 1 || rng() < 0.65)) {
    const secret = pickRandom(secretPool, rng);
    picked.push({
      id: secret.id,
      name: secret.shortName,
      icon: '🗝️',
      tag: 'Atalho Secreto',
      label: `Atalho secreto até ${secret.name}`
    });
  }

  return picked;
}
