// Tallgarden — Tabelas combinatórias, constantes e gramática noir (100% puro, zero DOM)

export const PLANNING_SECONDS = 35;
export const MAX_TURNS_PER_ACT = 4;
export const TOTAL_ACTS = 3;
export const MAX_PLAYERS = 4;

// Geometria fixa do palco Top-Down Oblíquo 3/4 (paridade 1:1 = 320x192 px em 384x216)
export const GRID_W = 20;
export const GRID_H = 12;
export const TILE_SIZE = 16;
export const STAGE_PX_W = GRID_W * TILE_SIZE;
export const STAGE_PX_H = GRID_H * TILE_SIZE;
export const HERO_MOVE_RANGE = 6;

// Catálogo fechado de 14 Hooks determinísticos (base para Cartas de Ofício no PR 2)
export const CRAFT_HOOKS = Object.freeze({
  PUSH_KINETIC: { id: 'PUSH_KINETIC', category: 'kinetic', attr: 'FOR', range: HERO_MOVE_RANGE, target: 'any' },
  THROW_ARC: { id: 'THROW_ARC', category: 'kinetic', attr: 'DES', range: 8, target: 'any' },
  STRIKE_DIRECT: { id: 'STRIKE_DIRECT', category: 'combat', attr: 'FOR', range: HERO_MOVE_RANGE, target: 'npc_or_obj' },
  PEEK_OR_OPEN: { id: 'PEEK_OR_OPEN', category: 'explore', attr: 'INT', range: HERO_MOVE_RANGE, target: 'door_or_secret' },
  REPOSITION_STEP: { id: 'REPOSITION_STEP', category: 'mobility', attr: 'DES', range: HERO_MOVE_RANGE, target: 'self_or_tile' },
  SOCIAL_SWAY: { id: 'SOCIAL_SWAY', category: 'social', attr: 'CAR', range: HERO_MOVE_RANGE, target: 'npc' },
  SOCIAL_BARGAIN: { id: 'SOCIAL_BARGAIN', category: 'social', attr: 'CAR', range: HERO_MOVE_RANGE, target: 'npc' },
  SOCIAL_DISTRACT: { id: 'SOCIAL_DISTRACT', category: 'social', attr: 'CAR', range: 7, target: 'any' },
  GUARD_OR_MEND: { id: 'GUARD_OR_MEND', category: 'support', attr: 'CAR', range: HERO_MOVE_RANGE, target: 'hero' },
  APPLY_TAG_AOE: { id: 'APPLY_TAG_AOE', category: 'systemic', attr: 'INT', range: 6, target: 'any' },
  SIPHON_SURFACE: { id: 'SIPHON_SURFACE', category: 'systemic', attr: 'INT', range: HERO_MOVE_RANGE, target: 'object' },
  SEAL_BUREAUCRACY: { id: 'SEAL_BUREAUCRACY', category: 'surreal', attr: 'INT', range: HERO_MOVE_RANGE, target: 'any' },
  SWAP_OR_PHASE: { id: 'SWAP_OR_PHASE', category: 'surreal', attr: 'DES', range: 7, target: 'any' },
  TRIGGER_PULSE_LOCAL: { id: 'TRIGGER_PULSE_LOCAL', category: 'surreal', attr: 'INT', range: 7, target: 'any' }
});

export const CRAFT_HOOK_LIST = Object.freeze(Object.keys(CRAFT_HOOKS));

// Peles poéticas em runtime (recoloração por rampa de luminância para multiplicar o atlas sem pesar)
export const POETIC_MATERIALS = Object.freeze({
  padrao: { id: 'padrao', label: 'Original', ramp: null, tintAlpha: 0 },
  vidro_cansado: { id: 'vidro_cansado', label: 'Vidro Cansado', ramp: ['#1c3448', '#68a6c8', '#dff4ff'], tintAlpha: 0.72 },
  cobre_maritimo: { id: 'cobre_maritimo', label: 'Cobre Marítimo', ramp: ['#2a3b34', '#4ca68a', '#d8a66c'], tintAlpha: 0.68 },
  sal_falante: { id: 'sal_falante', label: 'Sal Falante', ramp: ['#2b3648', '#9eb4cc', '#f4f7fa'], tintAlpha: 0.74 },
  madeira_naufragio: { id: 'madeira_naufragio', label: 'Madeira de Naufrágio', ramp: ['#241712', '#6b4734', '#9e8b5c'], tintAlpha: 0.62 },
  marmore_burocratico: { id: 'marmore_burocratico', label: 'Mármore de Cartório', ramp: ['#2f2e38', '#9fa6b8', '#f2e8d5'], tintAlpha: 0.7 },
  oleo_memoria: { id: 'oleo_memoria', label: 'Óleo de Memória', ramp: ['#231538', '#7d4cb8', '#f7c948'], tintAlpha: 0.68 }
});

export const POETIC_MATERIAL_IDS = Object.freeze(Object.keys(POETIC_MATERIALS));

export const SURFACE_STAMPS = Object.freeze([
  'stamp_cartas',
  'stamp_vela',
  'stamp_garrafa',
  'stamp_relogio',
  'stamp_processo',
  'stamp_carimbo',
  'stamp_livro',
  'stamp_chave',
  'stamp_calice',
  'stamp_balanca'
]);

export const CHARACTER_ADORNS = Object.freeze([
  'adorn_lampiao',
  'adorn_cracha',
  'adorn_cartola',
  'adorn_guardachuva',
  'adorn_coroa_sal',
  'adorn_pasta',
  'adorn_chaveiro',
  'adorn_aureola_aviso'
]);

// Fenômenos piloto para telegrafia no chão (Pulso ambiental visualizado no palco 20x12)
export const PILOT_PHENOMENA = Object.freeze({
  interior: {
    id: 'chuva_interna',
    name: 'Goteira de Neblina',
    tag: 'molhado',
    color: '#3fa7d6',
    warningText: 'Goteira de neblina pinga no assoalho (Pulso no Turno 3).'
  },
  cais: {
    id: 'mare_alta',
    name: 'Maré Cantante',
    tag: 'escorregadio',
    color: '#48c78e',
    warningText: 'A maré sobe pelas frestas do trapiche (Pulso no Turno 3).'
  },
  ruinas: {
    id: 'sal_ecoante',
    name: 'Eco de Sal',
    tag: 'sal_eco',
    color: '#b86bff',
    warningText: 'Veios de sal vibram sob as lajes (Pulso no Turno 3).'
  }
});

export const SYSTEM_TAGS = Object.freeze([
  'fogo',
  'alcool',
  'liquido',
  'agua',
  'inflamavel',
  'fragil',
  'escorregadio',
  'quebrado',
  'trancada',
  'hostil',
  'covarde',
  'briguento',
  'ganancioso',
  'oculto'
]);

export const ROLES = Object.freeze({
  guerreiro: {
    id: 'guerreiro',
    name: 'Guerreiro',
    sprite: 'hero_guerreiro',
    color: '#3fa7d6',
    summary: '20 PV • FOR +3 • [cortante]',
    maxHp: 20,
    stats: { FOR: 3, DES: 1, INT: 0, CAR: 0 },
    equipTags: ['cortante']
  },
  ladra: {
    id: 'ladra',
    name: 'Ladra',
    sprite: 'hero_ladra',
    color: '#48c78e',
    summary: '15 PV • DES +3 • [furtivo]',
    maxHp: 15,
    stats: { FOR: 0, DES: 3, INT: 1, CAR: 1 },
    equipTags: ['furtivo']
  },
  mago: {
    id: 'mago',
    name: 'Mago',
    sprite: 'hero_mago',
    color: '#b86bff',
    summary: '12 PV • INT +3 • [fogo]',
    maxHp: 12,
    stats: { FOR: -1, DES: 1, INT: 3, CAR: 1 },
    equipTags: ['fogo']
  },
  clerigo: {
    id: 'clerigo',
    name: 'Clérigo',
    sprite: 'hero_clerigo',
    color: '#f7c948',
    summary: '18 PV • CAR +2 • [cura]',
    maxHp: 18,
    stats: { FOR: 1, DES: 0, INT: 1, CAR: 2 },
    equipTags: ['cura', 'liquido']
  }
});

export const ROLE_ORDER = Object.freeze(['guerreiro', 'ladra', 'mago', 'clerigo']);

export const VERBS = Object.freeze({
  FALAR: { id: 'FALAR', label: 'FALAR', attr: 'CAR', dc: 11, priorityGroup: 1 },
  USAR: { id: 'USAR', label: 'USAR', attr: 'INT', dc: 11, priorityGroup: 1 },
  ESCONDER: { id: 'ESCONDER', label: 'ESCONDER', attr: 'DES', dc: 10, priorityGroup: 1 },
  EMPURRAR: { id: 'EMPURRAR', label: 'EMPURRAR', attr: 'FOR', dc: 11, priorityGroup: 2 },
  ARREMESSAR: { id: 'ARREMESSAR', label: 'ARREMESSAR', attr: 'DES', dc: 12, priorityGroup: 2 },
  ATACAR: { id: 'ATACAR', label: 'ATACAR', attr: 'FOR', dc: 12, priorityGroup: 2 }
});

export const VERB_LIST = Object.freeze(['FALAR', 'USAR', 'ATACAR', 'EMPURRAR', 'ARREMESSAR', 'ESCONDER']);

export const HOOKS = Object.freeze([
  {
    id: 'PONTO_DE_ENCONTRO',
    label: 'Ponto de Encontro',
    text: 'Quatro estranhos atendem a um contrato sem assinatura.'
  },
  {
    id: 'IN_MEDIA_RES',
    label: 'In Media Res',
    text: 'Um copo estilhaça e a briga já começou quando vocês chegam.'
  },
  {
    id: 'DESCOBERTA_ACIDENTAL',
    label: 'Descoberta Acidental',
    text: 'Um rastro selado cai nas mãos erradas na hora errada.'
  },
  {
    id: 'SITUACAO_FORCADA',
    label: 'Situação Forçada',
    text: 'As trancas fecham lá fora. Ninguém sai antes da meia-noite.'
  },
  {
    id: 'CHAMADO_DIRETO',
    label: 'Chamado Direto',
    text: 'Um pedido de socorro rasgado chega com cheiro de sal.'
  }
]);

export const FACTIONS = Object.freeze([
  { id: 'guarda_sal', name: 'Guarda do Sal', preferredNpc: 'guarda' },
  { id: 'contrabandistas', name: 'Contrabandistas do Farol', preferredNpc: 'estivador' },
  { id: 'culto_cinza', name: 'Culto da Cinza', preferredNpc: 'fanatico' },
  { id: 'guilda_vidreiros', name: 'Guilda dos Vidreiros', preferredNpc: 'mercador' }
]);

export const CONFLICTS = Object.freeze([
  'roubo de relíquia',
  'infiltração',
  'sabotagem',
  'acerto de contas',
  'ritual interrompido'
]);

export const KEY_ELEMENTS = Object.freeze([
  { name: 'Cálice Selado', kind: 'object', sprite: 'prop_calice', fallbackSprite: 'prop_altar', placement: 'center', tags: ['segredo', 'fragil'] },
  { name: 'Chave do Farol', kind: 'object', sprite: 'prop_chave', fallbackSprite: 'prop_altar', placement: 'center', tags: ['segredo', 'arremessavel'] },
  { name: 'Diário Cifrado', kind: 'object', sprite: 'prop_diario', fallbackSprite: 'prop_altar', placement: 'center', tags: ['segredo', 'inflamavel'] },
  { name: 'Líder Infiltrado', kind: 'npc', sprite: 'npc_lider', fallbackSprite: 'npc_viajante', placement: 'center', tags: ['culpado', 'briguento'] }
]);

export const TABOOS = Object.freeze(['fogo', 'barulho', 'alcool', 'furtivo']);

export const EPISODE_TITLE_PREFIXES = Object.freeze([
  'A CINZA',
  'O SAL',
  'A SOMBRA',
  'O PACTO',
  'A MARÉ',
  'O SEGREDO',
  'A CHAMA',
  'O ÚLTIMO COPO'
]);

export const EPISODE_TITLE_SUFFIXES = Object.freeze([
  'DO CAIS',
  'DO FAROL',
  'DA TAVERNA',
  'DAS RUÍNAS',
  'DA MEIA-NOITE',
  'DO PORÃO',
  'DE TALLGARDEN',
  'DA NEBLINA'
]);

export const BIOMES = Object.freeze({
  interior: {
    id: 'interior',
    label: 'Interior',
    names: ['Taverna do Corvo', 'Estalagem do Cais Baixo', 'Armazém da Neblina', 'Salão das Vigas'],
    exitName: 'Porta dos Fundos',
    exitSprite: 'prop_porta',
    exitPlacement: 'wall',
    lightName: 'Lareira Acesa',
    lightSprite: 'prop_lareira',
    lightPlacement: 'wall',
    props: [
      { name: 'Balcão de Carvalho', sprite: 'prop_balcao', placement: 'wall', hp: 14, blocks: true, tags: ['cobertura', 'inflamavel'] },
      { name: 'Mesa de Madeira', sprite: 'prop_mesa', placement: 'center', hp: 6, blocks: true, tags: ['fragil', 'inflamavel', 'cobertura'] },
      { name: 'Cadeira Velha', sprite: 'prop_cadeira', placement: 'near_table', hp: 4, blocks: false, tags: ['fragil', 'arremessavel', 'inflamavel'] },
      { name: 'Barril de Rum', sprite: 'prop_barril', placement: 'wall', hp: 5, blocks: true, tags: ['alcool', 'fragil', 'inflamavel'] },
      { name: 'Jarro de Água', sprite: 'prop_jarro', fallbackSprite: 'prop_barril', placement: 'near_table', hp: 4, blocks: false, tags: ['liquido', 'fragil', 'arremessavel'] },
      { name: 'Cofre Oculto', sprite: 'prop_cofre', fallbackSprite: 'prop_altar', placement: 'wall', hp: 10, blocks: true, tags: ['segredo', 'trancada'] }
    ]
  },
  cais: {
    id: 'cais',
    label: 'Cais',
    names: ['Docas do Farol', 'Píer da Maré Alta', 'Mercado Noturno do Cais', 'Trapiche do Sal'],
    exitName: 'Barco de Fuga',
    exitSprite: 'prop_barco',
    exitPlacement: 'water_edge',
    lightName: 'Poste de Lamparina',
    lightSprite: 'prop_poste',
    lightPlacement: 'water_edge',
    props: [
      { name: 'Caixote de Carga', sprite: 'prop_caixote', placement: 'any', hp: 6, blocks: true, tags: ['fragil', 'cobertura', 'inflamavel'] },
      { name: 'Tonel de Óleo', sprite: 'prop_tonel', placement: 'wall', hp: 5, blocks: true, tags: ['alcool', 'fragil', 'inflamavel'] },
      { name: 'Balde de Maré', sprite: 'prop_balde', fallbackSprite: 'prop_barril', placement: 'water_edge', hp: 4, blocks: false, tags: ['liquido', 'arremessavel', 'fragil'] },
      { name: 'Corda e Lanterna', sprite: 'prop_corda', fallbackSprite: 'prop_caixote', placement: 'water_edge', hp: 5, blocks: false, tags: ['segredo', 'arremessavel'] },
      { name: 'Pilha de Redes', sprite: 'prop_redes', fallbackSprite: 'prop_caixote', placement: 'water_edge', hp: 7, blocks: true, tags: ['cobertura', 'inflamavel'] }
    ]
  },
  ruinas: {
    id: 'ruinas',
    label: 'Ruínas',
    names: ['Base do Farol Antigo', 'Cripta da Cinza', 'Pátio Abandonado', 'Claustro de Pedra'],
    exitName: 'Escadaria de Pedra',
    exitSprite: 'prop_escada',
    exitPlacement: 'wall',
    lightName: 'Tocha de Parede',
    lightSprite: 'prop_tocha',
    lightPlacement: 'wall',
    props: [
      { name: 'Pilar Rachado', sprite: 'prop_pilar', placement: 'center', hp: 16, blocks: true, tags: ['cobertura'] },
      { name: 'Altar Selado', sprite: 'prop_altar', placement: 'center', hp: 12, blocks: true, tags: ['segredo', 'cobertura'] },
      { name: 'Urna de Óleo', sprite: 'prop_urna', fallbackSprite: 'prop_barril', placement: 'wall', hp: 4, blocks: false, tags: ['alcool', 'fragil', 'arremessavel'] },
      { name: 'Pia de Água Benta', sprite: 'prop_pia', fallbackSprite: 'prop_barril', placement: 'center', hp: 8, blocks: true, tags: ['liquido', 'cobertura'] },
      { name: 'Estátua Corroída', sprite: 'prop_estatua', fallbackSprite: 'prop_pilar', placement: 'wall', hp: 8, blocks: true, tags: ['fragil', 'cobertura'] }
    ]
  }
});

export const BIOME_IDS = Object.freeze(['interior', 'cais', 'ruinas']);

export const NPC_ARCHETYPES = Object.freeze([
  { id: 'estalajadeiro', label: 'Estalajadeiro', labelF: 'Estalajadeira', sprite: 'npc_estalajadeiro', hp: 11, stats: { FOR: 0, DES: 0, INT: 1, CAR: 2 } },
  { id: 'guarda', label: 'Guarda', labelF: 'Guarda', sprite: 'npc_guarda', hp: 14, stats: { FOR: 2, DES: 1, INT: 0, CAR: 0 } },
  { id: 'viajante', label: 'Viajante', labelF: 'Viajante', sprite: 'npc_viajante', hp: 11, stats: { FOR: 0, DES: 2, INT: 1, CAR: 1 } },
  { id: 'mercador', label: 'Mercador', labelF: 'Mercadora', sprite: 'npc_mercador', hp: 10, stats: { FOR: -1, DES: 0, INT: 2, CAR: 2 } },
  { id: 'fanatico', label: 'Fanático', labelF: 'Fanática', sprite: 'npc_fanatico', hp: 12, stats: { FOR: 1, DES: 1, INT: 1, CAR: -1 } },
  { id: 'estivador', label: 'Estivador', labelF: 'Estivadora', sprite: 'npc_estivador', hp: 13, stats: { FOR: 2, DES: 0, INT: 0, CAR: 0 } }
]);

export const NPC_CATALOG = Object.freeze([
  { name: 'Bram', gender: 'M' },
  { name: 'Vesper', gender: 'F' },
  { name: 'Aldo', gender: 'M' },
  { name: 'Nora', gender: 'F' },
  { name: 'Tarsis', gender: 'M' },
  { name: 'Mirela', gender: 'F' },
  { name: 'Corvo', gender: 'M' },
  { name: 'Silas', gender: 'M' },
  { name: 'Hilda', gender: 'F' },
  { name: 'Gaspard', gender: 'M' },
  { name: 'Odete', gender: 'F' },
  { name: 'Lúcio', gender: 'M' }
]);

export const NPC_NAMES = Object.freeze(NPC_CATALOG.map(entry => entry.name));

export function getNpcGender(name) {
  const clean = String(name || '').trim().toLowerCase();
  const found = NPC_CATALOG.find(n => n.name.toLowerCase() === clean);
  if (found) return found.gender;
  return clean.endsWith('a') || clean.endsWith('ete') ? 'F' : 'M';
}

export function formatNpcDisplayName(archetype, nameOrEntry) {
  const rawName = typeof nameOrEntry === 'object' && nameOrEntry !== null
    ? nameOrEntry.name
    : String(nameOrEntry || 'Errante');
  const gender = typeof nameOrEntry === 'object' && nameOrEntry?.gender
    ? nameOrEntry.gender
    : getNpcGender(rawName);
  const archObj = typeof archetype === 'string'
    ? NPC_ARCHETYPES.find(a => a.id === archetype)
    : archetype;
  if (!archObj) return rawName;
  const title = gender === 'F' ? (archObj.labelF || archObj.label) : archObj.label;
  return `${title} ${rawName}`;
}

export const NPC_TEMPERAMENTS = Object.freeze(['covarde', 'briguento', 'ganancioso', 'leal']);
export const NPC_ROLES = Object.freeze(['informante', 'culpado', 'guardiao', 'refem']);

export const BOT_NAMES = Object.freeze(['Lucas', 'Bia', 'Carla', 'Diego']);

const ACT_ROMAN = Object.freeze({ '1': 'Ato I', '2': 'Ato II', '3': 'Ato III' });

const WORLD_MEMORY_PHRASES = Object.freeze({
  tabu_violado: 'O tabu da facção foi profanado sob a neblina.',
  informante_ajudado: 'Uma voz furtiva confiou segredos e abriu atalhos ao grupo.',
  covarde_fugiu: 'Uma testemunha escapou na noite e espalhou o alarme.',
  elemento_chave_obtido: 'A relíquia central da noite foi tomada pelo grupo.'
});

export function translateWorldMemoryMark(mark) {
  const raw = String(mark || '').trim();
  if (!raw) return '';
  const key = raw.toLowerCase();
  if (WORLD_MEMORY_PHRASES[key]) return WORLD_MEMORY_PHRASES[key];

  const fireMatch = key.match(/^incendio_ato_(\d+)$/);
  if (fireMatch) {
    return `Chamas e fuligem marcaram o cenário no ${ACT_ROMAN[fireMatch[1]] || `Ato ${fireMatch[1]}`}.`;
  }
  const clueMatch = key.match(/^pista_ato_(\d+)$/);
  if (clueMatch) {
    return `Um indício oculto foi decifrado no ${ACT_ROMAN[clueMatch[1]] || `Ato ${clueMatch[1]}`}.`;
  }
  return `${raw.replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase())}.`;
}

export const EPITHET_POOL = Object.freeze([
  { id: 'fire_1', label: 'Mão das Cinzas', check: (p, st) => (st.firesStarted[p.id] || 0) >= 1 },
  { id: 'fire_2', label: 'Pavio Curto', check: (p, st) => (st.firesStarted[p.id] || 0) >= 1 },
  { id: 'env_1', label: 'Maré Bruta', check: (p, st) => st.envKnockouts.has(p.id) },
  { id: 'peace_1', label: 'Voz de Veludo', check: (p, st) => st.interrogatedPeacefully.has(p.id) },
  { id: 'save_1', label: 'Luz na Neblina', check: (p, st) => st.alliesSaved.has(p.id) },
  { id: 'secret_1', label: 'Olho Cifrado', check: (p, st) => st.secretsExamined.has(p.id) },
  { id: 'done_1', label: 'Mão Oculta', check: p => Boolean(p.secretDone) },
  { id: 'done_2', label: 'Sombra do Farol', check: p => Boolean(p.secretDone) },
  { id: 'fail_1', label: 'Passo em Falso', check: (p, st) => (st.critFails[p.id] || 0) >= 1 },
  { id: 'fail_2', label: 'Vidro Estilhaçado', check: (p, st) => (st.critFails[p.id] || 0) >= 1 },
  { id: 'fallback_1', label: 'Vigia do Sal', check: () => false },
  { id: 'fallback_2', label: 'Último Brinde', check: () => false },
  { id: 'fallback_3', label: 'Eco do Cais', check: () => false },
  { id: 'fallback_4', label: 'Rastro Frio', check: () => false }
]);

export function assignUniqueEpithets(players = [], statsTracker = {}) {
  const safeStats = {
    firesStarted: statsTracker.firesStarted || {},
    critFails: statsTracker.critFails || {},
    envKnockouts: statsTracker.envKnockouts || new Set(),
    interrogatedPeacefully: statsTracker.interrogatedPeacefully || new Set(),
    alliesSaved: statsTracker.alliesSaved || new Set(),
    secretsExamined: statsTracker.secretsExamined || new Set()
  };
  const used = new Set();
  const result = {};

  for (const p of players) {
    const earned = EPITHET_POOL.find(ep => !used.has(ep.label) && ep.check(p, safeStats));
    if (earned) {
      used.add(earned.label);
      result[p.name] = earned.label;
      continue;
    }
    const hadNotableFeat =
      (safeStats.firesStarted[p.id] || 0) >= 1 ||
      (safeStats.critFails[p.id] || 0) >= 1 ||
      Boolean(p.secretDone);
    if (hadNotableFeat) {
      const reserve = EPITHET_POOL.find(ep => !used.has(ep.label));
      if (reserve) {
        used.add(reserve.label);
        result[p.name] = reserve.label;
      }
    }
  }
  return result;
}

export function formatDirectorProvocation(troublemakerName, biomeId = 'interior', livingEntities = []) {
  const intactSprites = new Set(
    (Array.isArray(livingEntities) ? livingEntities : Object.values(livingEntities || {}))
      .filter(e => e && e.kind === 'object' && e.hp > 0 && !(Array.isArray(e.tags) && e.tags.includes('quebrado')))
      .map(e => e.sprite)
  );

  if (biomeId === 'interior') {
    if (intactSprites.has('prop_mesa')) {
      return clampNarration(`${troublemakerName} virou a mesa no salão e partiu para a briga!`);
    }
    if (intactSprites.has('prop_barril')) {
      return clampNarration(`${troublemakerName} socou o barril do balcão e puxou ferro!`);
    }
    return clampNarration(`${troublemakerName} fechou a passagem sob as vigas e atacou!`);
  }

  if (biomeId === 'cais') {
    if (intactSprites.has('prop_caixote')) {
      return clampNarration(`${troublemakerName} chutou um caixote nas docas e sacou a lâmina!`);
    }
    return clampNarration(`${troublemakerName} bloqueou as pranchas molhadas do píer e avançou!`);
  }

  // ruinas
  return clampNarration(`${troublemakerName} ergueu a arma sob as pedras do farol e partiu para cima!`);
}

export function formatDirectorEscalationNarration(faction, roomName) {
  return clampNarration(`Passos pesados na neblina: vigias de ${faction} cercam ${roomName}!`);
}

export function formatDirectorCollapseNarration(targetName, roomName) {
  if (targetName) {
    return clampNarration(`O caos incendiou ${targetName} — ${roomName} estremece em chamas!`);
  }
  return clampNarration(`O limite ruiu em ${roomName}: trancas cedem no meio da fumaça!`);
}

export function clampNarration(text, maxLen = 150) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 3).trimEnd()}...`;
}

export function formatOpeningNarration(hookText, roomName, faction) {
  return clampNarration(`${hookText} Em ${roomName}, ${faction} vigia.`);
}

export function formatCritFailNarration(actorName, targetName, victimName) {
  return clampNarration(`${actorName} mirou ${targetName}. ${victimName} pagou o preço.`);
}

export function formatTabooNarration(tag, faction) {
  return clampNarration(`[${String(tag).toUpperCase()}] diante de ${faction}. A noite virou.`);
}

export function formatChainNarration(originName, targetName, roomName) {
  if (!originName || originName === 'Colapso') {
    return formatDirectorCollapseNarration(targetName, roomName);
  }
  return clampNarration(`${originName} atingiu ${targetName} — ${roomName} tremeu com a reação!`);
}

export function formatActTransitionNarration(prevRoomName, nextRoomName) {
  return clampNarration(`Deixando ${prevRoomName} para trás, o grupo avança até ${nextRoomName}.`);
}
