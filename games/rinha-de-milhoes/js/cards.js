export const ROUND_CARDS = Object.freeze([
  { id: 'giant', emoji: '🦖', title: 'Galo Gigante', effect: 'Fica grandão e bate pesado' },
  { id: 'minions', emoji: '🐣', title: '3 Mini-Galos', effect: 'Filhotes infernizam o rival' },
  { id: 'bomb_rain', emoji: '💣', title: 'Chuva de Bombas', effect: 'Cai bomba do céu na arena' },
  { id: 'pinball', emoji: '🔮', title: 'Modo Pinball', effect: 'Todo mundo quica feito doido' },
  { id: 'balloon', emoji: '🎈', title: 'Galo Balão', effect: 'Flutua leve e desvia no ar' },
  { id: 'red_card', emoji: '🟥', title: 'Cartão Vermelho', effect: 'Juiz trava o rival na bronca' },
  { id: 'blackout', emoji: '🌑', title: 'Apagão', effect: 'Só fica o holofote no centro' }
]);

export const CARD_MODIFIERS = Object.freeze([
  { id: 'unlucky', suffix: '...do Azar', badge: '🎲', effect: 'Pode sair pela culatra!' },
  { id: 'turbo', suffix: '...Modo Turbo', badge: '⚡', effect: 'Tudo mais rápido e agudo!' },
  { id: 'hat_bet', suffix: '...Valendo o Chapéu', badge: '🎩', effect: 'Arrisca perder 1 acessório!' },
  { id: 'sneaky', suffix: '...na Sacanagem', badge: '⏱️', effect: 'Dispara só após 3s de suspense!' }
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
