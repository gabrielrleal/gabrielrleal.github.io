import { createShuffleDeck } from './deck.js';
export const ACCESSORY_BANTER = Object.freeze({
  '👑': ['Bela coroa, pena que vai voar!', 'Rei só existe um aqui!'],
  '🕶️': ['Tira o óculos pra ver o golpe!', 'Tá escuro aí dentro?'],
  '🤠': ['Aqui não é rodeio não!', 'Segura esse chapéu!'],
  '🎩': ['Vai tirar coelho da cartola?', 'Chique demais pro terreiro!'],
  '🔫': ['Pistola de água não vale!', 'Abaixa isso, xerife!'],
  '💣': ['Cuidado pra não explodir no pé!', 'Bomba caseira é sacanagem!'],
  '🔪': ['Veio picar cebola?', 'Faca cega não assusta!'],
  '🍌': ['Lanche antes da luta?', 'Se eu escorregar eu te pego!'],
  '🌶️': ['Vai arder é tua crista!', 'Pimenta no olho dos outros!'],
  '🎸': ['Aqui é rinha, não show!', 'Toca uma modinha pro KO!'],
  '🤡': ['O circo já chegou!', 'Palhaço não ganha cinturão!'],
  '👜': ['Trouxe a bolsa pra levar surra?', 'O que tem nessa bolsa?']
});
export const GENERIC_BANTER = Object.freeze([
  'Hoje tu vira canja!',
  'Teu esporão tá torto!',
  'Segura a crista que eu tô chegando!',
  'Vai sobrar só pena no chão!',
  'Meia-noite eu te conto um segredo!',
  'Prepara o curativo!'
]);
export const COMBAT_BARKS = Object.freeze({
  hit: ['AI MINHA CRISTA!', 'EITA!', 'OLHA O RESPEITO!', 'CALMA AÍ!', 'TÁ DOENDO!'],
  miss: ['CADÊ A MIRA?', 'NO VENTO!', 'PASSOU LONGE!'],
  slip: ['OPA!', 'QUEM JOGOU ISSO?!', 'MINHA COLUNA!'],
  wall: ['A CERCA!', 'QUE PANCADA!', 'VI ESTRELINHA!'],
  taunt: ['COCORI—', 'OLHA EU A—', 'NINGUÉM ME—'],
  shock: ['QUE ISSO?!', 'PAROU TUDO!', 'VIXE!'],
  hatLost: ['MEU ACESSÓRIO!', 'DEVOLVE ISSO!']
});
export const REFEREE_LINES = Object.freeze({
  intro: ['3… 2… 1… RINHA!', 'SEM MORDER! RINHA!', 'VALENDO O CINTURÃO!'],
  whistle: ['PIU! PAROU TUDO!', 'PIU! REGRA NOVA!', 'PIU! HORA DO SHOW!'],
  angry: ['ME ATROPELOU?! CARTÃO!', 'RESPEITA A AUTORIDADE!', 'EXPUUUULSO!'],
  bribe: ['HUM… INTERESSANTE 💸', 'NÃO VI NADA 💸', 'DINHEIRO NA MÃO!'],
  arbitrary: ['REGRA DA CASA!', 'VALE TUDO AGORA!', 'SEGUE O JOGO!']
});
export const RAP_RHYME_PAIRS = Object.freeze([
  { id: 'prima_crina', end1: 'prima', end2: 'crina', b1: 'Cheguei na rinha igual minha', b2: 'e já pisei na tua' },
  { id: 'galo_calo', end1: 'galo', end2: 'calo', b1: 'Aqui no ringue eu sou o', b2: 'e vou pisar no teu' },
  { id: 'pena_arena', end1: 'pena', end2: 'arena', b1: 'Tua derrota já dá', b2: 'sai correndo dessa' },
  { id: 'bico_rico', end1: 'bico', end2: 'rico', b1: 'Fecha logo esse teu', b2: 'que o milho aqui é de' },
  { id: 'ovo_povo', end1: 'ovo', end2: 'povo', b1: 'Volta correndo pro teu', b2: 'que eu sou o campeão do' },
  { id: 'crista_pista', end1: 'crista', end2: 'pista', b1: 'Vou amassar a tua', b2: 'e te mandar pra fora da' },
  { id: 'canja_laranja', end1: 'canja', end2: 'laranja', b1: 'Hoje tu vira uma', b2: 'mais azedo que' },
  { id: 'milho_filho', end1: 'milho', end2: 'filho', b1: 'Tô com fome de comer', b2: 'e tu chora igual meu' }
]);
export const SECRET_ENDING_LINES = Object.freeze({
  love: ['Nossa… que olho lindo ❤️', 'Esquece a briga… ❤️', 'PIU! NASCEU O FILHOTE!'],
  strike: ['CHEGA DE RINHA! 🪧', 'QUEREMOS MILHO JUSTO! 🪧', 'O SINDICATO PAROU!'],
  abduction: ['OLHA A LUZ NO CÉU! 🛸', 'ME SOLTA, ET! 🛸', 'FOI ABDUZIDO!'],
  referee_coup: ['CANSEI DE VOCÊS DOIS! 🟥', 'EXPULSOS! A VAGA É MINHA!', 'O JUIZ ASSUMIU!']
});
export function createDialogueDirector(rng = Math.random) {
  const genericDeck = createShuffleDeck(GENERIC_BANTER, rng);
  const hitDeck = createShuffleDeck(COMBAT_BARKS.hit, rng);
  const slipDeck = createShuffleDeck(COMBAT_BARKS.slip, rng);
  const wallDeck = createShuffleDeck(COMBAT_BARKS.wall, rng);
  const tauntDeck = createShuffleDeck(COMBAT_BARKS.taunt, rng);
  const refWhistleDeck = createShuffleDeck(REFEREE_LINES.whistle, rng);
  const refAngryDeck = createShuffleDeck(REFEREE_LINES.angry, rng);
  const refBribeDeck = createShuffleDeck(REFEREE_LINES.bribe, rng);
  function pickOpeningBanter(rivalRooster) {
    const stickers = rivalRooster?.stickers || [];
    for (const st of stickers) {
      const pool = ACCESSORY_BANTER[st.emoji];
      if (pool && pool.length) {
        return pool[Math.floor(rng() * pool.length)];
      }
    }
    return genericDeck.draw() || 'Hoje tem rinha!';
  }
  function pickCombatBark(kind = 'hit') {
    switch (kind) {
      case 'slip': return slipDeck.draw();
      case 'wall': return wallDeck.draw();
      case 'taunt': return tauntDeck.draw();
      case 'hatLost': return COMBAT_BARKS.hatLost[Math.floor(rng() * COMBAT_BARKS.hatLost.length)];
      case 'shock': return COMBAT_BARKS.shock[Math.floor(rng() * COMBAT_BARKS.shock.length)];
      default: return hitDeck.draw();
    }
  }
  function pickRefereeLine(kind = 'whistle') {
    if (kind === 'angry') return refAngryDeck.draw();
    if (kind === 'bribe') return refBribeDeck.draw();
    if (kind === 'intro') return REFEREE_LINES.intro[Math.floor(rng() * REFEREE_LINES.intro.length)];
    return refWhistleDeck.draw();
  }
  return {
    pickOpeningBanter,
    pickCombatBark,
    pickRefereeLine
  };
}
