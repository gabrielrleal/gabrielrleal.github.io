/**
 * Baralho anti-repetição (Fisher-Yates sem reposição até esgotar).
 * Módulo 100% puro e determinístico quando um rng fixo é fornecido.
 */
export function shuffleArray(items, rng = Math.random) {
  const arr = Array.isArray(items) ? [...items] : [];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function createShuffleDeck(items, rng = Math.random) {
  const source = Array.isArray(items) ? [...items] : [];
  let bag = [];
  let lastKey = null;

  function itemKey(item) {
    if (item && typeof item === 'object') {
      return item.id ?? item.key ?? item.text ?? item;
    }
    return item;
  }

  function refill() {
    bag = shuffleArray(source, rng);
    if (bag.length > 1 && lastKey !== null && itemKey(bag[bag.length - 1]) === lastKey) {
      const swapIdx = Math.floor(rng() * (bag.length - 1));
      const tmp = bag[bag.length - 1];
      bag[bag.length - 1] = bag[swapIdx];
      bag[swapIdx] = tmp;
    }
  }

  function draw(filterFn = null) {
    if (source.length === 0) return null;
    if (bag.length === 0) refill();

    if (typeof filterFn !== 'function') {
      const picked = bag.pop();
      lastKey = itemKey(picked);
      return picked;
    }

    for (let i = bag.length - 1; i >= 0; i -= 1) {
      if (filterFn(bag[i])) {
        const [picked] = bag.splice(i, 1);
        lastKey = itemKey(picked);
        return picked;
      }
    }

    const eligible = source.filter(filterFn);
    if (eligible.length === 0) return null;
    refill();
    for (let i = bag.length - 1; i >= 0; i -= 1) {
      if (filterFn(bag[i])) {
        const [picked] = bag.splice(i, 1);
        lastKey = itemKey(picked);
        return picked;
      }
    }
    return eligible[0];
  }

  function drawMany(count, filterFn = null) {
    const out = [];
    const seen = new Set();
    const limit = Math.max(0, Math.min(count, source.length));
    for (let i = 0; i < limit; i += 1) {
      const picked = draw(item => {
        if (seen.has(itemKey(item))) return false;
        return typeof filterFn === 'function' ? filterFn(item) : true;
      });
      if (!picked) break;
      seen.add(itemKey(picked));
      out.push(picked);
    }
    return out;
  }

  return {
    draw,
    drawMany,
    remaining: () => bag.length,
    reset: () => {
      bag = [];
      lastKey = null;
    }
  };
}
