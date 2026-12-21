// Tallgarden — Tabelas combinatórias, constantes e gramática noir (100% puro, zero DOM)

export const PLANNING_SECONDS = 35;
export const MAX_TURNS_PER_ACT = 4;
export const TOTAL_ACTS = 3;
export const MAX_PLAYERS = 4;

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
  { id: 'estalajadeiro', label: 'Estalajadeiro', sprite: 'npc_estalajadeiro', hp: 11, stats: { FOR: 0, DES: 0, INT: 1, CAR: 2 } },
  { id: 'guarda', label: 'Guarda', sprite: 'npc_guarda', hp: 14, stats: { FOR: 2, DES: 1, INT: 0, CAR: 0 } },
  { id: 'viajante', label: 'Viajante', sprite: 'npc_viajante', hp: 11, stats: { FOR: 0, DES: 2, INT: 1, CAR: 1 } },
  { id: 'mercador', label: 'Mercador', sprite: 'npc_mercador', hp: 10, stats: { FOR: -1, DES: 0, INT: 2, CAR: 2 } },
  { id: 'fanatico', label: 'Fanático', sprite: 'npc_fanatico', hp: 12, stats: { FOR: 1, DES: 1, INT: 1, CAR: -1 } },
  { id: 'estivador', label: 'Estivador', sprite: 'npc_estivador', hp: 13, stats: { FOR: 2, DES: 0, INT: 0, CAR: 0 } }
]);

export const NPC_NAMES = Object.freeze([
  'Bram', 'Vesper', 'Aldo', 'Nora', 'Tarsis', 'Mirela',
  'Corvo', 'Silas', 'Hilda', 'Gaspard', 'Odete', 'Lúcio'
]);

export const NPC_TEMPERAMENTS = Object.freeze(['covarde', 'briguento', 'ganancioso', 'leal']);
export const NPC_ROLES = Object.freeze(['informante', 'culpado', 'guardiao', 'refem']);

export const BOT_NAMES = Object.freeze(['Lucas', 'Bia', 'Carla', 'Diego']);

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
  return clampNarration(`${originName} encontrou ${targetName}. ${roomName} tremeu.`);
}

export function formatActTransitionNarration(mark, nextRoomName) {
  return clampNarration(`Deixando ${mark} para trás, o grupo entra em ${nextRoomName}.`);
}
