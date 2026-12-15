export const ROUND_CARDS = Object.freeze([
  { id: 'giant', emoji: '🦖', title: 'Galo Gigante', effect: 'Maior e mais forte' },
  { id: 'minions', emoji: '🐣', title: '3 Mini-Galos', effect: '3 pintinhos atacam junto' },
  { id: 'bomb_rain', emoji: '💣', title: 'Chuva de Bombas', effect: 'Chovem bombas na arena' },
  { id: 'pinball', emoji: '🔮', title: 'Modo Pinball', effect: 'Quica rápido nas cordas' },
  { id: 'balloon', emoji: '🎈', title: 'Galo Balão', effect: 'Mais leve, desvia fácil' },
  { id: 'red_card', emoji: '🟥', title: 'Cartão Vermelho', effect: 'Juiz paralisa o rival' }
]);

export const CARD_MODIFIERS = Object.freeze([
  { id: 'unlucky', suffix: '...do Azar', badge: '🎲', effect: 'Pode falhar!' },
  { id: 'turbo', suffix: '...Modo Turbo', badge: '⚡', effect: 'Tudo 2× mais rápido' },
  { id: 'hat_bet', suffix: '...Valendo o Chapéu', badge: '🎩', effect: 'Arrisca 1 acessório' },
  { id: 'sneaky', suffix: '...na Sacanagem', badge: '⏱️', effect: 'Ativa após 3s' }
]);

export function getCardById(cardId) {
  return ROUND_CARDS.find(c => c.id === cardId) || null;
}

export function getModifierById(modId) {
  return CARD_MODIFIERS.find(m => m.id === modId) || null;
}

export function formatCardLabel(entry) {
  const card = getCardById(entry?.cardId);
  if (!card) return '';
  const mod = getModifierById(entry?.modId);
  return mod ? `${card.emoji} ${card.title} ${mod.suffix}` : `${card.emoji} ${card.title}`;
}

export function drawCardOffers(cardDeck, modDeck, count = 3) {
  const cards = cardDeck.drawMany(count);
  return cards.map(card => {
    const mod = modDeck.draw();
    return {
      choiceId: `${card.id}__${mod ? mod.id : 'base'}`,
      cardId: card.id,
      modId: mod ? mod.id : null,
      emoji: card.emoji,
      title: mod ? `${card.title} ${mod.suffix}` : card.title,
      subtitle: mod ? `${card.effect} • ${mod.effect}` : card.effect
    };
  });
}

export function parseCardChoiceId(choiceId) {
  if (typeof choiceId !== 'string') return null;
  const [cardId, modId] = choiceId.split('__');
  const card = getCardById(cardId);
  if (!card) return null;
  const mod = modId && modId !== 'base' ? getModifierById(modId) : null;
  return { cardId: card.id, modId: mod ? mod.id : null };
}
