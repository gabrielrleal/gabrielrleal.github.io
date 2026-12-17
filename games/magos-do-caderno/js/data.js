export const STAGE_WIDTH = 1280;
export const STAGE_HEIGHT = 720;
export const GROUND_Y = 636;
export const CIRCLE_X = 160;
export const CIRCLE_Y = 580;
export const MAX_PLAYERS = 4;
export const MAX_SUMMONS_PER_PLAYER = 2;
export const MAX_DYNAMIC_BODIES = 18;

export const MAX_GROUP_HP = 100;
export const MAX_MANA = 100;
export const MANA_REGEN_PER_SEC = 18;
export const MANA_PER_TAP = 3;
export const TAP_MIN_INTERVAL_MS = 350;
export const SUMMON_TTL_SEC = 15;
export const FALLBACK_COST = 25;

export const PLAYER_COLORS = [
  { fill: '#e05a47', stroke: '#7a2016', badge: '#ffe6e1', name: 'Rubi' },
  { fill: '#2f80ed', stroke: '#133d78', badge: '#e0efff', name: 'Safira' },
  { fill: '#27ae60', stroke: '#11542d', badge: '#dff8e9', name: 'Esmeralda' },
  { fill: '#9b51e0', stroke: '#4a1b78', badge: '#f1e4ff', name: 'Ametista' }
];

export const BOT_NAMES = ['Rabisco', 'Lápis', 'Borracha', 'Caneta'];

export const QUICK_ADJECTIVES = [
  { key: 'gigante', emoji: '🐘', label: 'gigante', extraCost: 25 },
  { key: 'voador', emoji: '🪽', label: 'voador', extraCost: 15 },
  { key: 'fogo', emoji: '🔥', label: 'de fogo', extraCost: 15 },
  { key: 'gelo', emoji: '❄️', label: 'de gelo', extraCost: 15 },
  { key: 'eletrico', emoji: '⚡', label: 'elétrico', extraCost: 15 }
];

export const SURPRISE_SPELLS = [
  'capivara de fogo',
  'bigorna gigante',
  'bomba de gelo',
  'raio',
  'balde de agua',
  'pinguim eletrico',
  'bolo',
  'trampolim explosivo',
  'elefante',
  'dragao',
  'abelha de gelo',
  'dinossauro'
];

export const BOT_SPELLS = [
  'capivara de fogo',
  'bigorna',
  'bomba',
  'raio',
  'agua',
  'gelo',
  'trampolim',
  'bolo',
  'pinguim',
  'elefante'
];

export const FALLBACK_TRAITS = ['bouncy', 'heavy', 'burning', 'explosive', 'electric'];

export async function loadGameData(basePath = './data') {
  const [objectsRes, adjectivesRes, wavesRes] = await Promise.all([
    fetch(`${basePath}/objects.json`),
    fetch(`${basePath}/adjectives.json`),
    fetch(`${basePath}/waves.json`)
  ]);
  if (!objectsRes.ok || !adjectivesRes.ok || !wavesRes.ok) {
    throw new Error('Falha ao carregar dados estáticos do jogo.');
  }
  const [objectsData, adjectivesData, wavesData] = await Promise.all([
    objectsRes.json(),
    adjectivesRes.json(),
    wavesRes.json()
  ]);
  return { objectsData, adjectivesData, wavesData };
}
