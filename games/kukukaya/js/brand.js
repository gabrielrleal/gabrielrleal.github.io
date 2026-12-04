export const BRAND_CONFIG = Object.freeze({
  gameName: 'KUKUKAYA',
  tagline: 'O Jogo da Bruxa',
  shortUrl: 'gabrielrleal.github.io',
  storyCta: 'Jogue na TV com amigos'
});

export function resolveBrandConfig(overrides = {}) {
  const globalOverrides = (typeof globalThis !== 'undefined' && globalThis.ARCANA_BRAND && typeof globalThis.ARCANA_BRAND === 'object')
    ? globalThis.ARCANA_BRAND
    : {};
  const cleanOverrides = overrides && typeof overrides === 'object' ? overrides : {};
  return {
    ...BRAND_CONFIG,
    ...globalOverrides,
    ...cleanOverrides
  };
}

export function getBrandFooterText(brand = BRAND_CONFIG) {
  const resolved = resolveBrandConfig(brand);
  return `✦  ${resolved.gameName}  •  ${resolved.shortUrl}  ✦`;
}
