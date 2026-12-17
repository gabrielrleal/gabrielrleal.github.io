import { FALLBACK_COST, FALLBACK_TRAITS } from './data.js';

const FILLER_WORDS = new Set(['de', 'da', 'do', 'das', 'dos', 'com', 'um', 'uma', 'o', 'a', 'os', 'as', 'bem', 'muito', 'super']);

export function normalizeWord(input) {
  return String(input ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function singularizeToken(token) {
  if (token.length <= 3) return token;
  if (token.endsWith('oes')) return `${token.slice(0, -3)}ao`;
  if (token.endsWith('aes')) return `${token.slice(0, -3)}ao`;
  if (token.endsWith('is') && token.length > 4) return `${token.slice(0, -2)}l`;
  if (token.endsWith('s') && !token.endsWith('ss')) return token.slice(0, -1);
  return token;
}

function levenshteinOne(a, b) {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return 2;
  let i = 0;
  let j = 0;
  let diffs = 0;
  while (i < la && j < lb) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      diffs += 1;
      if (diffs > 1) return 2;
      if (la > lb) i += 1;
      else if (lb > la) j += 1;
      else {
        i += 1;
        j += 1;
      }
    }
  }
  if (i < la || j < lb) diffs += 1;
  return diffs;
}

function lookupNounKey(candidate, objects, aliases) {
  if (!candidate) return null;
  if (objects[candidate]) return candidate;
  if (aliases[candidate] && objects[aliases[candidate]]) return aliases[candidate];
  const singular = singularizeToken(candidate);
  if (objects[singular]) return singular;
  if (aliases[singular] && objects[aliases[singular]]) return aliases[singular];

  // Tolerância a erro de digitação de 1 letra para palavras com >= 4 caracteres
  if (singular.length >= 4) {
    for (const key of Object.keys(objects)) {
      if (levenshteinOne(singular, key) <= 1) return key;
    }
    for (const [alias, target] of Object.entries(aliases)) {
      if (objects[target] && levenshteinOne(singular, alias) <= 1) return target;
    }
  }
  return null;
}

/**
 * Converte texto livre em invocação de combate com cálculo dinâmico de Mana.
 * Palavras fora do JSON viram Caixa Misteriosa 📦 (custo 25 Mana + 1 trait aleatória).
 */
export function parseSummonText(rawText, objectsData, adjectivesData, rng = Math.random) {
  const cleanRaw = String(rawText ?? '').trim().slice(0, 36);
  const normalized = normalizeWord(cleanRaw);
  const objects = objectsData?.objects || {};
  const aliases = objectsData?.aliases || {};
  const adjectives = adjectivesData || {};

  if (!normalized) {
    return null;
  }

  const tokens = normalized.split(' ').filter(Boolean);
  let matchedNounKey = null;
  let consumedRange = [-1, -1];

  for (let len = Math.min(3, tokens.length); len >= 1 && !matchedNounKey; len -= 1) {
    for (let i = 0; i <= tokens.length - len; i += 1) {
      const phrase = tokens.slice(i, i + len).join(' ');
      const found = lookupNounKey(phrase, objects, aliases);
      if (found) {
        matchedNounKey = found;
        consumedRange = [i, i + len - 1];
        break;
      }
    }
  }

  const appliedAdjectives = [];
  const seenAdj = new Set();
  for (let i = 0; i < tokens.length; i += 1) {
    if (i >= consumedRange[0] && i <= consumedRange[1]) continue;
    const tok = tokens[i];
    if (FILLER_WORDS.has(tok)) continue;
    const sing = singularizeToken(tok);
    let adjKey = adjectives[tok] ? tok : adjectives[sing] ? sing : null;
    if (!adjKey && sing.length >= 4) {
      for (const k of Object.keys(adjectives)) {
        if (levenshteinOne(sing, k) <= 1) {
          adjKey = k;
          break;
        }
      }
    }
    if (adjKey && !seenAdj.has(adjKey)) {
      seenAdj.add(adjKey);
      appliedAdjectives.push({ key: adjKey, ...adjectives[adjKey] });
    }
  }

  const isFallback = !matchedNounKey;
  let base;
  if (!isFallback) {
    base = objects[matchedNounKey];
  } else {
    const idx = Math.min(
      FALLBACK_TRAITS.length - 1,
      Math.max(0, Math.floor(rng() * FALLBACK_TRAITS.length))
    );
    base = {
      emoji: '📦',
      label: cleanRaw || 'Caixa Misteriosa',
      shape: 'box',
      w: 58,
      h: 58,
      mass: 18,
      hp: 40,
      dmg: 22,
      cost: FALLBACK_COST,
      traits: [FALLBACK_TRAITS[idx], 'march']
    };
  }

  let scale = 1;
  let massMult = 1;
  let hpMult = 1;
  let dmgMult = 1;
  let extraCost = 0;
  const traitSet = new Set(base.traits || []);

  for (const adj of appliedAdjectives) {
    if (typeof adj.scale === 'number') scale *= adj.scale;
    if (typeof adj.massMult === 'number') massMult *= adj.massMult;
    if (typeof adj.hpMult === 'number') hpMult *= adj.hpMult;
    if (typeof adj.dmgMult === 'number') dmgMult *= adj.dmgMult;
    if (typeof adj.extraCost === 'number') extraCost += adj.extraCost;
    if (Array.isArray(adj.addTraits)) {
      for (const t of adj.addTraits) traitSet.add(t);
    }
  }

  // Se não é voador nem pesado puro, garante marcha automática
  if (!traitSet.has('fly') && !traitSet.has('heavy') && !traitSet.has('march')) {
    traitSet.add('march');
  }

  scale = Math.max(0.5, Math.min(2.0, Number(scale.toFixed(2))));
  const mass = Math.max(4, Math.min(120, Math.round((base.mass || 16) * massMult)));
  const hp = Math.max(12, Math.min(240, Math.round((base.hp || 35) * hpMult)));
  const dmg = Math.max(8, Math.min(180, Math.round((base.dmg || 20) * dmgMult)));
  const cost = Math.max(15, Math.min(95, Math.round((base.cost || FALLBACK_COST) + extraCost)));

  const adjSuffix = appliedAdjectives.map(a => a.label || a.key).join(' ');
  const displayLabel = isFallback
    ? cleanRaw
    : adjSuffix
      ? `${base.label || matchedNounKey} ${adjSuffix}`
      : base.label || matchedNounKey;

  return {
    key: isFallback ? `misterio:${normalized}` : matchedNounKey,
    normalizedQuery: normalized,
    rawText: cleanRaw,
    label: displayLabel,
    emoji: base.emoji || '📦',
    shape: base.shape === 'circle' ? 'circle' : 'box',
    w: Math.round((base.w || 58) * scale),
    h: Math.round((base.h || 58) * scale),
    r: Math.round((base.r || 28) * scale),
    scale,
    mass,
    hp,
    dmg,
    cost,
    traits: Array.from(traitSet),
    adjectives: appliedAdjectives.map(a => a.key),
    isFallback
  };
}

export function getAutocompleteSuggestions(query, objectsData, limit = 3) {
  const norm = normalizeWord(query);
  const objects = objectsData?.objects || {};
  if (!norm) {
    return ['capivara', 'bigorna', 'bomba']
      .filter(k => objects[k])
      .slice(0, limit)
      .map(key => ({ key, emoji: objects[key].emoji, label: objects[key].label, cost: objects[key].cost || 25 }));
  }

  const startsWith = [];
  const includes = [];
  for (const [key, item] of Object.entries(objects)) {
    const labelNorm = normalizeWord(item.label || key);
    const entry = { key, emoji: item.emoji, label: item.label || key, cost: item.cost || 25 };
    if (key.startsWith(norm) || labelNorm.startsWith(norm)) {
      startsWith.push(entry);
    } else if (key.includes(norm) || labelNorm.includes(norm)) {
      includes.push(entry);
    }
  }

  return [...startsWith, ...includes].slice(0, limit);
}
