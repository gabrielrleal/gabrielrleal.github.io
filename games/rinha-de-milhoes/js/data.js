export const MAX_PLAYERS = 8;
export const MAX_STICKERS = 5;
export const MAX_POWER_STICKERS = 2;
export const MAX_FUN_STICKERS = 3;
export const FIGHT_DURATION_SEC = 35;
export const SUDDEN_DEATH_SEC = 10;
export const BASE_ROOSTER_HP = 100;

export const ROOSTER_COLORS = Object.freeze([
  { id: 'gold', label: 'Ouro', tint: '#e6b422', shade: '#f0c43e', ring: '#f4c95d', accent: '#fff1b8' },
  { id: 'crimson', label: 'Carmesim', tint: '#d9262c', shade: '#e0383e', ring: '#e04f54', accent: '#ffb3b5' },
  { id: 'indigo', label: 'Anil', tint: '#2f6ee8', shade: '#4682f4', ring: '#6ca0ff', accent: '#bfd6ff' },
  { id: 'emerald', label: 'Sertão', tint: '#2fa84f', shade: '#43bf64', ring: '#7ed179', accent: '#c9f5c6' },
  { id: 'purple', label: 'Roxo', tint: '#9b3ee0', shade: '#b15cf0', ring: '#ba77d9', accent: '#ebd0f7' },
  { id: 'natural', label: 'Sombrio', tint: '#556278', shade: '#75839c', ring: '#cbd5e1', accent: '#f4ecd8' }
]);

export const POWER_EMOJIS = Object.freeze([
  { emoji: '🔪', id: 'knife', name: 'Faca', shortDesc: 'Investida rápida de perto' },
  { emoji: '🔫', id: 'gun', name: 'Pistola', shortDesc: 'Tiro à distância com coice' },
  { emoji: '💣', id: 'bomb', name: 'Bomba', shortDesc: 'Quica na grade e explode' },
  { emoji: '🥊', id: 'glove', name: 'Luva', shortDesc: 'Soco com mega empurrão' },
  { emoji: '🌶️', id: 'pepper', name: 'Pimenta', shortDesc: 'Fúria veloz pelo octógono' },
  { emoji: '🍌', id: 'banana', name: 'Banana', shortDesc: 'Casca traiçoeira no chão' },
  { emoji: '🛡️', id: 'shield', name: 'Escudo', shortDesc: 'Bloqueia o próximo golpe' },
  { emoji: '🍗', id: 'drumstick', name: 'Coxinha', shortDesc: 'Recupera fôlego na luta' }
]);

export const FUN_EMOJIS = Object.freeze([
  '👜', '👑', '🕶️', '🤠', '🎩', '🪠',
  '🎸', '💎', '🔥', '🎀', '🤡', '🍕'
]);

export const ALL_ALLOWED_EMOJIS = new Set([
  ...POWER_EMOJIS.map(p => p.emoji),
  ...FUN_EMOJIS
]);

export const POWER_EMOJI_SET = new Set(POWER_EMOJIS.map(p => p.emoji));
export const DIRECTIONAL_EMOJIS = new Set(['🔫', '🔪', '🥊']);

export const ROOSTER_NAMES = Object.freeze([
  'Faísca',
  'Carijó do Grau',
  'Zé Peninha',
  'Galo Sniper',
  'Espora de Ouro',
  'Pena Brava',
  'Bico Fino',
  'Rei do Terreiro',
  'Cangaceiro',
  'Sertão Brabo',
  'Tropeiro',
  'Galinho Pix'
]);

export function getColorById(colorId) {
  return ROOSTER_COLORS.find(c => c.id === colorId) || ROOSTER_COLORS[0];
}

export function getPowerByEmoji(emoji) {
  return POWER_EMOJIS.find(p => p.emoji === emoji) || null;
}

function pickRandom(arr, rng = Math.random) {
  return arr[Math.floor(rng() * arr.length)];
}

export function createRandomRooster(name, id = 'rooster-' + Math.random().toString(36).slice(2, 7), rng = Math.random) {
  const color = pickRandom(ROOSTER_COLORS, rng);
  const powerPool = [...POWER_EMOJIS].sort(() => rng() - 0.5);
  const funPool = [...FUN_EMOJIS].sort(() => rng() - 0.5);

  const stickers = [
    {
      id: 'st-p1',
      emoji: powerPool[0].emoji,
      kind: 'power',
      x: 0.34,
      y: 0.08,
      scale: 1.05,
      rotation: -12,
      flipX: DIRECTIONAL_EMOJIS.has(powerPool[0].emoji)
    },
    {
      id: 'st-p2',
      emoji: powerPool[1].emoji,
      kind: 'power',
      x: -0.32,
      y: 0.14,
      scale: 0.95,
      rotation: 10,
      flipX: DIRECTIONAL_EMOJIS.has(powerPool[1].emoji)
    },
    {
      id: 'st-f1',
      emoji: funPool[0],
      kind: 'fun',
      x: 0.04,
      y: -0.52,
      scale: 1.0,
      rotation: 0,
      flipX: false
    },
    {
      id: 'st-f2',
      emoji: funPool[1],
      kind: 'fun',
      x: -0.18,
      y: 0.22,
      scale: 0.9,
      rotation: -14,
      flipX: false
    }
  ];

  return {
    id,
    name: name || pickRandom(ROOSTER_NAMES, rng),
    colorId: color.id,
    stickers
  };
}

export function createBotPlayer(index = 1, usedNames = new Set(), rng = Math.random) {
  const available = ROOSTER_NAMES.filter(n => !usedNames.has(n));
  const baseName = available.length
    ? pickRandom(available, rng)
    : `Bot Galo ${index}`;
  const rooster = createRandomRooster(baseName, `bot-${index}`, rng);
  return {
    id: `bot-${index}`,
    name: baseName,
    isBot: true,
    ready: true,
    connected: true,
    wins: 0,
    rooster
  };
}
