import {
  buildProceduralOptions,
  getPlaceById,
  INTRUDERS,
  WEATHERS
} from './world-data.js';

const ARCHETYPES = ['confronto', 'imprevisto', 'tentacao', 'conflito'];

export function expandGrammar(template, grammar, context = {}, rng = Math.random, depth = 0) {
  if (depth > 8) return String(template || '');
  const pick = arr => arr[Math.floor(rng() * arr.length)] || arr[0] || '';

  let text = String(template || '').replace(/#([a-zA-Z0-9_]+)#/g, (_, key) => {
    const options = grammar[key];
    if (!Array.isArray(options) || options.length === 0) return '';
    return expandGrammar(pick(options), grammar, context, rng, depth + 1);
  });

  text = text.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, key) =>
    context[key] !== undefined && context[key] !== null ? String(context[key]) : ''
  );

  return text.replace(/\s+/g, ' ').trim();
}

export const NARRATIVE_GRAMMAR = {
  hook_inicio: [
    'Todos estavam {inPhrase}',
    'A noite começou {inPhrase}'
  ],
  hook_fugindo: [
    'Fugindo da última bagunça, pararam {inPhrase}',
    'Ainda sem fôlego, chegaram {inPhrase}'
  ],
  hook_aliado: [
    'Seguindo o atalho anterior, pararam {inPhrase}',
    'Depois da última confusão, chegaram {inPhrase}'
  ],
  hook_famosos: [
    'Já famosos na região, entraram {inPhrase}',
    'Cercados de olhares, pararam {inPhrase}'
  ],
  hook_disfarcados: [
    'Fingindo ser turistas, ficaram {inPhrase}',
    'Disfarçando a culpa, pararam {inPhrase}'
  ],
  hook_presos: [
    'Sem direito a explicação, acabaram {inPhrase}',
    'Depois da bronca, foram parar {inPhrase}'
  ],
  entrada_confronto: [
    'quando {article} surgiu {motive}.',
    'até que {article} apareceu {motive}.'
  ],
  entrada_imprevisto: [
    'quando de repente {crisisText}',
    '— e bem na frente {ofName}, {crisisText}'
  ],
  entrada_tentacao: [
    'e, bem longe dos olhos {ofName}, {temptText}',
    'quando {temptText} — mas {defName} estava de olho!'
  ],
  entrada_conflito: [
    'quando {defName} exigiu saber QUEM do grupo era o culpado!',
    'até que {defName} olhou feio e disse que só um ali ia se salvar!'
  ],
  entrada_procurados: [
    'quando {article} puxou um cartaz mal desenhado de "PROCURADOS"!',
    'até que {article} reconheceu o grupo pelo cartaz na parede!'
  ],
  entrada_callback_rival: [
    '— e reapareceu {defName} {originFrom}, ainda com raiva de {originLead}!',
    '— e surgiu de novo {defName} {originFrom}, querendo revanche com {originLead}!'
  ],
  entrada_callback_ally: [
    '— e reapareceu {defName}, fã de {originLead} desde a parada {originIn}, trazendo outra confusão!'
  ],
  fecho_caos: [
    '{leadName} {leadAction}{allyTag}! {defCap} tomou um susto e o grupo fugiu rindo.',
    'Quando {leadName} {leadAction}{allyTag}, {defName} jogou a toalha na hora!',
    'Bastou {leadName} {leadAction}{allyTag} pra ninguém segurar a bagunça!',
    '{leadName} {leadAction}{allyTag} e abriu caminho direto pela porta dos fundos!'
  ],
  fecho_charme: [
    '{defCap} caiu na lábia de {leadName}{allyTag} e virou fã do grupo!',
    '{leadName} {leadAction}{allyTag}, dobrou {defName} no papo e liberou o caminho.'
  ],
  fecho_fuga: [
    '{leadName} {leadAction}{allyTag} — e {defName} ficou tão confuso que foi embora!',
    'Entre olhares pro teto, {leadName} {leadAction}{allyTag} e {defName} desistiu do grupo.'
  ],
  fecho_drama: [
    'O show de {leadName}{allyTag} foi tão grande que até {defName} aplaudiu de pé!',
    '{leadName} {leadAction}{allyTag} e {defName} esqueceu até o motivo da briga!'
  ],
  falha_caos: [
    'DEU TUDO ERRADO! {leadName} tentou causar{allyTag}, mas escorregou no meio e {defName} caiu na gargalhada!',
    'FALHA CRÍTICA! O plano de {leadName}{allyTag} saiu pela culatra e o grupo saiu correndo de vergonha!'
  ],
  falha_charme: [
    'DEU TUDO ERRADO! {leadName} tentou usar a lábia com {defName}{allyTag}, mas gaguejou tanto que ficou um climão!',
    'FALHA CRÍTICA! O elogio de {leadName}{allyTag} saiu atravessado e {defName} fechou a cara na hora!'
  ],
  falha_fuga: [
    'DEU TUDO ERRADO! {leadName} tentou escapar de fininho{allyTag}, mas tropeçou num balde fazendo um barulhão!',
    'FALHA CRÍTICA! O disfarce de {leadName}{allyTag} falhou feio e {defName} apontou direto pro grupo!'
  ],
  falha_drama: [
    'DEU TUDO ERRADO! {leadName} começou o grande show{allyTag}, esqueceu a fala no meio e sobrou um silêncio constrangedor!',
    'FALHA CRÍTICA! Na pose dramática de {leadName}{allyTag}, a voz falhou e até {defName} ficou com pena!'
  ],
  critico_caos: [
    'CRÍTICO ÉPICO! {leadName} {leadAction}{allyTag} com tanta precisão que {defName} fugiu achando que eram lendas!',
    'SUCESSO CRÍTICO! A bagunça de {leadName}{allyTag} deu tão certo por acidente que o caminho abriu sozinho!'
  ],
  critico_charme: [
    'CRÍTICO ÉPICO! A lábia de {leadName}{allyTag} foi tão lendária que {defName} declarou o grupo convidado de honra!',
    'SUCESSO CRÍTICO! {leadName}{allyTag} encantou tanto {defName} que quase ganhou as chaves do lugar!'
  ],
  critico_fuga: [
    'CRÍTICO ÉPICO! O sumiço de {leadName}{allyTag} foi tão perfeito que {defName} perguntou se viram uns suspeitos por ali!',
    'SUCESSO CRÍTICO! Ninguém viu nada — {defName} até abriu a porta achando que {leadName}{allyTag} trabalhavam ali!'
  ],
  critico_drama: [
    'CRÍTICO ÉPICO! O espetáculo de {leadName}{allyTag} emocionou tanto que {defName} enxugou uma lágrima e pediu bis!',
    'SUCESSO CRÍTICO! O show de {leadName}{allyTag} virou aplauso de pé e entrou pra história do reino!'
  ]
};

const CONTRAST_CONNECTORS = [
  '— mas no meio disso, {otherName} {otherAction}!',
  'Enquanto isso, {otherName} {otherAction} sem ninguém entender nada!',
  'Só que {otherName} {otherAction} bem na hora H!',
  'Pior: ao mesmo tempo, {otherName} {otherAction}!'
];

const COMBO_LINES = {
  caos: [
    '{name} entrou na pilha de {prev} e piorou a bagunça!',
    '{name} aproveitou o embalo e jogou tudo pro alto junto!'
  ],
  charme: [
    '{name} foi junto no sorriso tentando dobrar {defName}.',
    '{name} completou o elogio com uma piscadinha exagerada.'
  ],
  fuga: [
    '{name} também deu dois passos pro lado assobiando.',
    '{name} fingiu que estava só admirando a decoração.'
  ],
  drama: [
    '{name} entrou no espetáculo fazendo pose teatral ao lado de {prev}!',
    '{name} puxou uma salva de palmas pro próprio show!'
  ]
};

export function buildComboReactionLine(vibe, { name, prevName, defName, repeatIndex = 1 }) {
  const pool = COMBO_LINES[vibe] || COMBO_LINES.caos;
  const tpl = pool[(repeatIndex - 1) % pool.length];
  return tpl
    .replace('{name}', name)
    .replace('{prev}', prevName || 'o grupo')
    .replace('{defName}', defName || 'o visitante');
}

export function createDirectorState() {
  return {
    metrics: { chaos: 0, fame: 0, heat: 0 },
    relationships: {},
    playerRelations: {}, // `${idA}|${idB}` -> { type: 'ally'|'rival', reason, placeName, chapter }
    socialEvents: [],
    seenIntruderIds: [],
    usedArchetypes: [],
    lastCallbackChapter: -10,
    spotlightCounts: {}, // playerId -> vezes que protagonizou desfecho
    contrastIndex: 0
  };
}

function relationKey(idA, idB) {
  return idA < idB ? `${idA}|${idB}` : `${idB}|${idA}`;
}

export function resolveSocialConflict({
  leadBeat,
  allyBeat = null,
  contrastBeat = null,
  director,
  place,
  chapterNumber
}) {
  if (!director.playerRelations) director.playerRelations = {};
  if (!director.socialEvents) director.socialEvents = [];

  if (allyBeat && leadBeat && allyBeat.playerId !== leadBeat.playerId) {
    const key = relationKey(leadBeat.playerId, allyBeat.playerId);
    director.playerRelations[key] = {
      type: 'ally',
      reason: 'aliança',
      placeName: place.shortName,
      chapter: chapterNumber,
      names: [leadBeat.name, allyBeat.name]
    };
  }

  if (!contrastBeat || !leadBeat || contrastBeat.playerId === leadBeat.playerId) {
    return '';
  }

  const key = relationKey(leadBeat.playerId, contrastBeat.playerId);
  const prevRel = director.playerRelations[key];
  const callbackPrefix =
    prevRel && prevRel.chapter < chapterNumber
      ? ` (ressentimento desde ${prevRel.placeName}!)`
      : '';

  const vLead = leadBeat.vibe;
  const vCon = contrastBeat.vibe;
  let line = '';
  let relType = null;
  let reason = '';

  if ((vLead === 'caos' && vCon === 'charme') || (vLead === 'charme' && vCon === 'caos')) {
    const chaosName = vLead === 'caos' ? leadBeat.name : contrastBeat.name;
    const charmName = vLead === 'charme' ? leadBeat.name : contrastBeat.name;
    relType = 'rival';
    reason = 'traição';
    line = ` Mas ${chaosName} estragou o charme de ${charmName} na hora H${callbackPrefix}!`;
  } else if (vCon === 'fuga' || vLead === 'fuga') {
    const runner = vCon === 'fuga' ? contrastBeat.name : leadBeat.name;
    const leftBehind = vCon === 'fuga' ? leadBeat.name : contrastBeat.name;
    relType = 'rival';
    reason = 'abandono';
    line = ` Enquanto isso, ${runner} deu no pé e deixou ${leftBehind} segurando a bomba${callbackPrefix}!`;
  } else if (vLead !== vCon) {
    relType = 'rival';
    reason = 'atrito';
    line = ` ${contrastBeat.name} tentou ir para o outro lado e quase atrapalhou ${leadBeat.name}${callbackPrefix}.`;
  }

  if (relType) {
    director.playerRelations[key] = {
      type: relType,
      reason,
      placeName: place.shortName,
      chapter: chapterNumber,
      names: [leadBeat.name, contrastBeat.name]
    };
    director.socialEvents.push({
      chapter: chapterNumber,
      type: relType,
      reason,
      actorA: leadBeat.name,
      actorB: contrastBeat.name
    });
  }

  return line;
}

export function pickSceneArchetype(director, chapterNumber, rng = Math.random) {
  if (chapterNumber === 1) return 'confronto';
  const unused = ARCHETYPES.filter(a => !director.usedArchetypes.includes(a));
  const pool = unused.length > 0 ? unused : ARCHETYPES.filter(a => a !== director.usedArchetypes[director.usedArchetypes.length - 1]);
  return pool[Math.floor(rng() * pool.length)] || 'confronto';
}

export function selectIntruderWithDirector(
  place,
  director,
  { chapterNumber = 1, lastIntruderId = null, rng = Math.random } = {}
) {
  const { metrics, relationships, seenIntruderIds = [], lastCallbackChapter = -10 } = director;

  let best = null;
  let bestScore = -Infinity;

  for (const intruder of INTRUDERS) {
    if (intruder.id === lastIntruderId) continue;

    let score = 0;
    if (intruder.regions.includes(place.region)) score += 3.2;
    if (!seenIntruderIds.includes(intruder.id)) score += 2.4;

    if (metrics.heat >= 2 && (intruder.id === 'guarda' || intruder.id === 'carcereiro')) {
      score += 2.2;
    }
    if (metrics.fame >= 2 && (intruder.id === 'bardo' || intruder.id === 'nobre')) {
      score += 1.8;
    }

    const rel = relationships[intruder.id];
    const canCallback =
      Boolean(rel) &&
      chapterNumber - rel.chapter >= 2 &&
      chapterNumber - lastCallbackChapter >= 2;
    if (canCallback) {
      score += rel.status === 'rival' ? 4.8 : 3.8;
    }

    score += rng() * 2.6;

    if (score > bestScore) {
      bestScore = score;
      best = {
        intruder,
        isCallback: canCallback,
        callbackRelation: canCallback ? rel : null
      };
    }
  }

  return best || { intruder: INTRUDERS[0], isCallback: false, callbackRelation: null };
}

export function generateDirectedScene({
  placeId = 'taverna',
  chapterNumber = 1,
  previousHook = 'inicio',
  lastIntruderId = null,
  players = [],
  director = createDirectorState(),
  rng = Math.random
} = {}) {
  const place = getPlaceById(placeId);
  const archetype = pickSceneArchetype(director, chapterNumber, rng);
  director.usedArchetypes.push(archetype);

  const weather = WEATHERS[(chapterNumber - 1 + Math.floor(rng() * 2)) % WEATHERS.length] || WEATHERS[0];

  const picked = selectIntruderWithDirector(place, director, {
    chapterNumber,
    lastIntruderId,
    rng
  });
  const { intruder, isCallback, callbackRelation } = picked;

  if (!director.seenIntruderIds.includes(intruder.id)) {
    director.seenIntruderIds.push(intruder.id);
  }
  if (isCallback) {
    director.lastCallbackChapter = chapterNumber;
  }

  const optionsByPlayer = {};
  const defaultOptions = buildProceduralOptions(place, intruder, { archetype, rng });
  for (const p of players) {
    const buddies = players.filter(other => other.id !== p.id);
    const buddy = buddies.length > 0 ? buddies[Math.floor(rng() * buddies.length)] : null;
    optionsByPlayer[p.id] = buildProceduralOptions(place, intruder, {
      archetype,
      buddyName: buddy?.name || null,
      rng
    });
  }

  const hookRule = chapterNumber === 1 ? 'hook_inicio' : `hook_${previousHook}`;
  const hookKey = NARRATIVE_GRAMMAR[hookRule] ? hookRule : 'hook_inicio';

  let entryRule = `entrada_${archetype}`;
  if (isCallback && callbackRelation?.status === 'rival') {
    entryRule = 'entrada_callback_rival';
  } else if (isCallback && callbackRelation?.status === 'ally') {
    entryRule = 'entrada_callback_ally';
  } else if (archetype === 'confronto' && director.metrics.heat >= 2 && intruder.id === 'guarda') {
    entryRule = 'entrada_procurados';
  }

  const setup = expandGrammar(
    `#${hookKey}# #${entryRule}#`,
    NARRATIVE_GRAMMAR,
    {
      inPhrase: place.inPhrase,
      crisisText: place.crisisText,
      temptText: place.temptText,
      article: intruder.article,
      defName: intruder.defName,
      ofName: intruder.ofName,
      motive: intruder.motive,
      originFrom: callbackRelation?.fromShort || '',
      originIn: callbackRelation?.inShort || '',
      originLead: callbackRelation?.leadName || ''
    },
    rng
  );

  return {
    id: `${place.id}_${intruder.id}_${archetype}`,
    title: place.name,
    archetype,
    weather,
    showWantedPoster: director.metrics.heat >= 2,
    place,
    intruder,
    isCallback,
    callbackRelation,
    setup,
    options: defaultOptions,
    optionsByPlayer
  };
}

/** Escolhe o protagonista com rodízio justo (quem menos protagonizou tem prioridade!). */
export function pickFairLeadBeat(beats, dominantVibe, director) {
  const candidates = beats.filter(b => b.vibe === dominantVibe);
  const pool = candidates.length > 0 ? candidates : beats;
  const counts = director.spotlightCounts || {};
  const sorted = [...pool].sort((a, b) => (counts[a.playerId] || 0) - (counts[b.playerId] || 0));
  const chosen = sorted[0] || beats[0];
  if (chosen) {
    counts[chosen.playerId] = (counts[chosen.playerId] || 0) + 1;
    director.spotlightCounts = counts;
  }
  return chosen;
}

export function resolveDirectedOutcome({
  place,
  intruder,
  dominantVibe,
  leadBeat,
  allyBeat = null,
  contrastBeat = null,
  chapterNumber,
  director,
  rng = Math.random
}) {
  const leadName = leadBeat?.name || 'Alguém';
  const leadAction = leadBeat?.actionPast || place.propPast;
  const allyTag = allyBeat && allyBeat.name !== leadName ? ` com ajuda de ${allyBeat.name}` : '';
  const defCap = intruder.defName.charAt(0).toUpperCase() + intruder.defName.slice(1);

  // Dado do Destino (d20): 1 Falha Crítica, 2-7 Deu Ruim, 8-17 Deu Certo, 18-20 Crítico Épico!
  const roll = Math.floor(rng() * 20) + 1;
  const rollTier = roll === 1 ? 'crit_fail' : roll <= 7 ? 'fail' : roll >= 18 ? 'crit' : 'ok';
  const isFailure = rollTier === 'crit_fail' || rollTier === 'fail';

  const forcedPlaceId =
    dominantVibe === 'caos' && place.chaosRedirect && rollTier !== 'crit'
      ? place.chaosRedirect
      : null;

  if (isFailure) {
    director.metrics.chaos += 1;
    director.metrics.heat += 2;
    director.relationships[intruder.id] = {
      status: 'rival',
      placeName: place.shortName,
      inShort: place.inShort,
      fromShort: place.fromShort,
      leadName,
      chapter: chapterNumber
    };
  } else if (dominantVibe === 'caos') {
    director.metrics.chaos += 2;
    director.metrics.heat += 1;
    director.relationships[intruder.id] = {
      status: 'rival',
      placeName: place.shortName,
      inShort: place.inShort,
      fromShort: place.fromShort,
      leadName,
      chapter: chapterNumber
    };
  } else if (dominantVibe === 'charme') {
    director.metrics.fame += rollTier === 'crit' ? 2 : 1;
    director.metrics.heat = Math.max(0, director.metrics.heat - 1);
    director.relationships[intruder.id] = {
      status: 'ally',
      placeName: place.shortName,
      inShort: place.inShort,
      fromShort: place.fromShort,
      leadName,
      chapter: chapterNumber
    };
  } else if (dominantVibe === 'fuga') {
    director.metrics.heat += rollTier === 'crit' ? 0 : 1;
  } else if (dominantVibe === 'drama') {
    director.metrics.fame += rollTier === 'crit' ? 3 : 2;
    director.relationships[intruder.id] = {
      status: 'ally',
      placeName: place.shortName,
      inShort: place.inShort,
      fromShort: place.fromShort,
      leadName,
      chapter: chapterNumber
    };
  }

  const badgeByOutcome =
    forcedPlaceId
      ? 'cuffs'
      : isFailure
        ? 'chaos'
        : dominantVibe === 'drama' || rollTier === 'crit'
          ? 'star'
          : dominantVibe === 'caos'
            ? 'chaos'
            : dominantVibe === 'charme' && (intruder.id === 'nobre' || intruder.id === 'gato_rei')
              ? 'crown'
              : null;

  const socialLine = resolveSocialConflict({
    leadBeat,
    allyBeat,
    contrastBeat,
    director,
    place,
    chapterNumber
  });

  if (forcedPlaceId === 'masmorra') {
    return {
      vibe: 'caos',
      roll,
      rollTier,
      hook: 'presos',
      sceneEffect: 'chaos_boom',
      forcedNextPlaceId: 'masmorra',
      leadBadge: 'cuffs',
      ending: `${leadName} ${place.propPast} na frente ${intruder.ofName} — e os guardas levaram o grupo pra Masmorra do Castelo!`,
      titleSnippet: `${leadName} Foi pra Masmorra`
    };
  }

  const hookByVibe = {
    caos: 'fugindo',
    charme: 'aliado',
    fuga: 'disfarcados',
    drama: 'famosos'
  };
  const effectByVibe = {
    caos: 'chaos_boom',
    charme: 'cheers',
    fuga: 'sneak',
    drama: 'spotlight'
  };
  const snippetByVibe = {
    caos: `${leadName} Causou ${place.inShort}`,
    charme: `${defCap} Virou Fã de ${leadName}`,
    fuga: `Ninguém Assumiu ${place.inShort}`,
    drama: `${leadName} Roubou a Cena ${place.inShort}`
  };

  const rulePrefix = isFailure ? 'falha' : rollTier === 'crit' ? 'critico' : 'fecho';
  let ending = expandGrammar(
    `#${rulePrefix}_${dominantVibe}#`,
    NARRATIVE_GRAMMAR,
    {
      leadName,
      leadAction,
      allyTag,
      defName: intruder.defName,
      ofName: intruder.ofName,
      defCap
    },
    rng
  );

  if (socialLine) {
    ending = `${ending}${socialLine}`;
  } else if (contrastBeat && contrastBeat.vibe !== dominantVibe && contrastBeat.actionPast) {
    const tpl = CONTRAST_CONNECTORS[director.contrastIndex % CONTRAST_CONNECTORS.length];
    director.contrastIndex += 1;
    const extra = tpl
      .replace('{otherName}', contrastBeat.name)
      .replace('{otherAction}', contrastBeat.actionPast);
    ending = `${ending} ${extra}`;
  }

  return {
    vibe: dominantVibe,
    roll,
    rollTier,
    hook: isFailure ? 'fugindo' : hookByVibe[dominantVibe] || 'fugindo',
    sceneEffect: isFailure ? 'chaos_boom' : effectByVibe[dominantVibe] || 'chaos_boom',
    forcedNextPlaceId: null,
    leadBadge: badgeByOutcome,
    ending,
    titleSnippet:
      isFailure
        ? `Tudo Deu Errado ${place.inShort}`
        : snippetByVibe[dominantVibe] || `${leadName} Causou ${place.inShort}`
  };
}
