import { escapeHtml } from './utils.js';

const INK = '#2B1D14';
const SW = '3.5';

function renderAccessory(accessory, color) {
  switch (accessory) {
    case 'chapeu':
      return `<path d="M-24,-34 Q0,-64 24,-34 Z" fill="${color}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
              <ellipse cx="0" cy="-34" rx="30" ry="6" fill="${color}" stroke="${INK}" stroke-width="${SW}"/>
              <path d="M-15,-39 Q0,-35 15,-39" fill="none" stroke="#F6C945" stroke-width="4" stroke-linecap="round"/>`;
    case 'boina':
      return `<ellipse cx="3" cy="-37" rx="24" ry="10" fill="${color}" stroke="${INK}" stroke-width="${SW}"/>
              <path d="M14,-44 Q26,-54 30,-42 Q21,-39 14,-44 Z" fill="#F5C644" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
              <circle cx="3" cy="-48" r="3.2" fill="${color}" stroke="${INK}" stroke-width="2.4"/>`;
    case 'coroa':
      return `<path d="M-16,-35 L-19,-53 L-7,-44 L0,-57 L7,-44 L19,-53 L16,-35 Z" fill="#F5C644" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
              <circle cx="0" cy="-41" r="3.2" fill="#D9534F"/>`;
    case 'elmo':
      return `<path d="M-23,-24 C-24,-52 24,-52 23,-24 Z" fill="#B4C0CA" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
              <path d="M-5,-48 Q2,-63 16,-54 Q6,-48 -5,-48 Z" fill="#D9534F" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`;
    case 'toca':
      return `<path d="M-17,-34 C-25,-55 -9,-62 0,-56 C9,-62 25,-55 17,-34 Z" fill="#FFFDF8" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
              <rect x="-17" y="-38" width="34" height="8" rx="4" fill="#FFFDF8" stroke="${INK}" stroke-width="3"/>`;
    case 'capuz':
      return `<path d="M-25,-14 C-28,-48 -14,-52 0,-52 C14,-52 28,-48 25,-14" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round"/>
              <path d="M-25,-14 C-28,-48 -14,-52 0,-52 C14,-52 28,-48 25,-14" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>`;
    case 'lenço':
      return `<path d="M-18,4 Q0,14 18,4 L13,18 L2,12 L-12,19 Z" fill="${color}" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>`;
    default:
      return '';
  }
}

/** Rosto expressivo em 3 elementos (olhos + sobrancelhas + bochechas) — ZERO <line>! */
function renderChibiFace(vibe) {
  const cheeks = `<ellipse cx="-14" cy="-10" rx="4.5" ry="2.6" fill="#F29B94" opacity="0.6"/>
                  <ellipse cx="14" cy="-10" rx="4.5" ry="2.6" fill="#F29B94" opacity="0.6"/>`;

  if (vibe === 'caos') {
    return `${cheeks}
            <path d="M-13,-24 Q-8,-28 -3,-23" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
            <path d="M3,-23 Q8,-28 13,-24" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
            <circle cx="-8" cy="-16" r="4" fill="${INK}"/>
            <circle cx="8" cy="-16" r="4" fill="${INK}"/>
            <circle cx="-9.2" cy="-17.5" r="1.4" fill="#FFFDF8"/>
            <circle cx="6.8" cy="-17.5" r="1.4" fill="#FFFDF8"/>
            <ellipse cx="0" cy="-5" rx="7" ry="5.5" fill="${INK}"/>`;
  }
  if (vibe === 'charme') {
    return `${cheeks}
            <path d="M-13,-24 Q-8,-28 -4,-24" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
            <path d="M4,-24 Q8,-28 13,-24" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
            <path d="M-12,-16 Q-8,-21 -4,-16" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>
            <path d="M4,-16 Q8,-21 12,-16" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>
            <path d="M-7,-6 Q0,1 7,-6" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  }
  if (vibe === 'fuga') {
    return `${cheeks}
            <path d="M-12,-23 Q-8,-26 -4,-22" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
            <path d="M4,-22 Q8,-26 12,-23" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
            <circle cx="-5" cy="-16" r="3.4" fill="${INK}"/>
            <circle cx="11" cy="-16" r="3.4" fill="${INK}"/>
            <path d="M-5,-6 Q1,-8 6,-5" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>
            <path d="M19,-26 Q24,-18 19,-14 Q14,-18 19,-26 Z" fill="#7EC8E3" stroke="${INK}" stroke-width="2"/>`;
  }
  if (vibe === 'drama') {
    return `${cheeks}
            <text x="-14" y="-12" font-size="14" fill="${INK}">✦</text>
            <text x="3" y="-12" font-size="14" fill="${INK}">✦</text>
            <path d="M-7,-5 Q0,2 7,-5" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;
  }
  return `${cheeks}
          <path d="M-12,-24 Q-8,-27 -4,-24" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
          <path d="M4,-24 Q8,-27 12,-24" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="-8" cy="-16" r="3.6" fill="${INK}"/>
          <circle cx="8" cy="-16" r="3.6" fill="${INK}"/>
          <circle cx="-9" cy="-17.4" r="1.2" fill="#FFFDF8"/>
          <circle cx="7" cy="-17.4" r="1.2" fill="#FFFDF8"/>
          <path d="M-5.5,-6.5 Q0,-1.5 5.5,-6.5" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round"/>`;
}

/** Mãos soltas flutuantes (estilo Rayman / Among Us) — ZERO <line>! */
function renderFloatingHands(vibe) {
  const hand = (cx, cy) =>
    `<circle cx="${cx}" cy="${cy}" r="6.5" fill="#FFF4E4" stroke="${INK}" stroke-width="${SW}"/>`;

  if (vibe === 'caos') return `${hand(-28, -8)}${hand(28, -8)}`;
  if (vibe === 'charme') return `${hand(-24, 18)}${hand(32, 4)}`;
  if (vibe === 'drama') return `${hand(-32, 0)}${hand(32, 0)}`;
  if (vibe === 'fuga') return `${hand(-26, 20)}${hand(22, -6)}`;
  return `${hand(-24, 18)}${hand(24, 18)}`;
}

function renderSelfieReactionOverlay(vibe) {
  if (vibe === 'fuga') {
    return `<path d="M20,-28 Q26,-19 20,-14 Q14,-19 20,-28 Z" fill="#7EC8E3" stroke="${INK}" stroke-width="2.2"/>`;
  }
  if (vibe === 'charme' || vibe === 'drama') {
    return `<text x="20" y="-26" font-size="16" fill="#F5C644">✦</text>`;
  }
  if (vibe === 'caos') {
    return `<text x="19" y="-26" font-size="16" fill="#D9534F">💥</text>`;
  }
  return '';
}

function renderBadge(badge) {
  if (badge === 'star') {
    return `<text x="-28" y="-28" font-size="16" fill="#E6A117">★</text>`;
  }
  if (badge === 'chaos') {
    return `<text x="-28" y="-28" font-size="15" fill="#D9534F">💥</text>`;
  }
  if (badge === 'crown') {
    return `<path d="M-30,-32 L-28,-42 L-23,-36 L-18,-42 L-16,-32 Z" fill="#F5C644" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>`;
  }
  if (badge === 'cuffs') {
    return `<rect x="-15" y="21" width="11" height="8" rx="4" fill="none" stroke="#6C757D" stroke-width="2.6"/>
            <rect x="4" y="21" width="11" height="8" rx="4" fill="none" stroke="#6C757D" stroke-width="2.6"/>`;
  }
  return '';
}

/**
 * Personagem Paper-Cut Chibi/Feijão:
 * - Zero <line>
 * - Cabeça ~45% da altura (r=24) + tronco compacto feijão/sino + pés cápsula
 * - Contorno nanquim uniforme #2B1D14 (3.5px)
 * - Sombra de contato + cel-shading 2 tons
 * - Suporte a Selfie circular com borda creme grossa!
 */
export function renderCharacterGroup(
  player,
  { x, y, scale = 1, active = false, dimmed = false, showName = true, uidPrefix = 'p' } = {}
) {
  const color = player.color || '#3b7ddd';
  const vibe = player.lastVibe || null;
  const tilt = vibe === 'fuga' ? -8 : vibe === 'caos' ? 6 : 0;
  const shiftX = vibe === 'caos' ? 14 : vibe === 'fuga' ? -16 : 0;
  const lift = active ? -9 : 0;
  const finalScale = active ? scale * 1.08 : scale;
  const opacityAttr = dimmed ? ' opacity="0.62"' : '';
  const animClass = active && vibe ? `char-node is-active vibe-${vibe}` : 'char-node';

  const safeId = `${uidPrefix}_${String(player.id || 'hero').replace(/[^a-zA-Z0-9_]/g, '')}`;
  const hasSelfie = typeof player.avatarPhoto === 'string' && player.avatarPhoto.startsWith('data:image/');

  const headSvg = hasSelfie
    ? `<defs>
         <clipPath id="selfie_${safeId}"><circle cx="0" cy="-16" r="23"/></clipPath>
       </defs>
       <circle cx="0" cy="-16" r="27" fill="#FFF8EE" stroke="${INK}" stroke-width="${SW}"/>
       <image href="${player.avatarPhoto}" x="-24" y="-40" width="48" height="48" preserveAspectRatio="xMidYMid slice" clip-path="url(#selfie_${safeId})"/>
       <circle cx="0" cy="-16" r="23" fill="none" stroke="${INK}" stroke-width="2.4"/>
       ${renderSelfieReactionOverlay(vibe)}`
    : `<circle cx="0" cy="-16" r="24" fill="#FFF4E4" stroke="${INK}" stroke-width="${SW}"/>
       <path d="M8,-38 A24,24 0 0,1 8,6 A20,24 0 0,0 8,-38 Z" fill="rgba(43,29,20,0.09)"/>
       ${renderChibiFace(vibe)}`;

  const nameSvg = showName
    ? `<g transform="translate(0, 62)">
        <rect x="-40" y="-13" width="80" height="24" rx="12" fill="rgba(255,253,248,0.94)" stroke="rgba(43,29,20,0.18)" stroke-width="1.4"/>
        <text x="0" y="4" text-anchor="middle" font-size="13.5" font-weight="800" fill="${INK}" font-family="system-ui, sans-serif">${escapeHtml(player.name)}</text>
      </g>`
    : '';

  return `<g class="${animClass}"${opacityAttr} transform="translate(${x + shiftX}, ${y + lift}) scale(${finalScale})">
    <!-- Sombra de contato no chão -->
    <ellipse cx="0" cy="43" rx="25" ry="6.5" fill="#2B1D14" opacity="0.22"/>
    <g transform="rotate(${tilt})">
      <!-- Pezinhos cápsula -->
      <ellipse cx="-10" cy="39" rx="7" ry="4.5" fill="${INK}"/>
      <ellipse cx="10" cy="39" rx="7" ry="4.5" fill="${INK}"/>
      <!-- Tronco compacto estilo feijão/sino + cel-shading 2 tons -->
      <path d="M-20,36 C-24,10 -15,0 0,0 C15,0 24,10 20,36 C12,39 -12,39 -20,36 Z" fill="${color}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
      <path d="M6,2 C18,5 22,15 18,35 L10,36 C13,18 12,8 6,2 Z" fill="rgba(43,29,20,0.16)"/>
      <!-- Mãos flutuantes -->
      ${renderFloatingHands(vibe)}
      <!-- Cabeça Chibi ou Selfie circular -->
      ${headSvg}
      ${renderAccessory(player.accessory, color)}
      ${renderBadge(player.badge)}
    </g>
    ${nameSvg}
  </g>`;
}

/** Mini avatar para lobby / criador do celular. */
export function renderAvatarSvg(player) {
  return `<svg viewBox="-42 -66 84 118" width="66" height="92" aria-hidden="true">
    ${renderCharacterGroup(player, { x: 0, y: 2, scale: 1, showName: false, uidPrefix: 'av' })}
  </svg>`;
}

/** Cena de apresentação do elenco ("Era uma vez..."). */
export function renderCastSvg(players, visibleCount) {
  const shown = players.slice(0, visibleCount);
  const total = Math.max(1, players.length);
  const span = Math.min(720, total * 138);
  const startX = 480 - span / 2 + span / (total * 2);
  const step = span / total;

  const chars = shown
    .map((p, i) =>
      renderCharacterGroup(p, {
        x: Math.round(startX + i * step),
        y: 245,
        scale: 1.15,
        active: i === shown.length - 1,
        showName: true,
        uidPrefix: 'cast'
      })
    )
    .join('');

  return `<svg viewBox="0 0 960 400" class="story-svg" role="img" aria-label="Apresentação dos personagens">
    <defs>
      <linearGradient id="castPaper" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#FFFDF8"/>
        <stop offset="100%" stop-color="#F2E9DB"/>
      </linearGradient>
    </defs>
    <rect x="40" y="24" width="880" height="352" rx="26" fill="url(#castPaper)" stroke="#DDD2C0" stroke-width="2.2"/>
    <ellipse cx="480" cy="304" rx="340" ry="12" fill="rgba(43,29,20,0.06)"/>
    ${chars}
  </svg>`;
}

/** Balão de fala em camada superior, bem acima das cabeças e com clamp nas bordas. */
function renderSpeechBubbleLayer(player, anchorX) {
  if (!player || !player.lastBubble) return '';
  const label = escapeHtml(player.lastBubble);
  const w = Math.max(118, label.length * 8.6 + 34);
  const cx = Math.max(58 + w / 2, Math.min(902 - w / 2, anchorX));
  const tailX = Math.max(cx - w / 2 + 18, Math.min(cx + w / 2 - 18, anchorX));
  const topY = 48;
  const height = 36;
  const bottomY = topY + height;

  return `<g class="speech-bubble">
    <rect x="${cx - w / 2}" y="${topY}" width="${w}" height="${height}" rx="18" fill="#FFFDF8" stroke="${INK}" stroke-width="3"/>
    <path d="M${tailX - 8},${bottomY - 2} L${anchorX},${bottomY + 18} L${tailX + 8},${bottomY - 2} Z" fill="#FFFDF8" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
    <rect x="${tailX - 7}" y="${bottomY - 4}" width="14" height="5" fill="#FFFDF8"/>
    <text x="${cx}" y="${topY + 23}" text-anchor="middle" font-size="13.5" font-weight="800" fill="${INK}" font-family="system-ui, sans-serif">${label}</text>
  </g>`;
}

/** Visitante / Imprevisto Paper-Cut Chibi — ZERO <line>! */
export function renderIntruderSvg(intruder, effect) {
  if (!intruder) return '';
  const shock = effect === 'chaos_boom';
  const happy = effect === 'cheers' || effect === 'spotlight';
  const label = escapeHtml(intruder.shortName || 'Visitante');
  const labelPill = `<g transform="translate(0, 66)">
    <rect x="-56" y="-13" width="112" height="24" rx="12" fill="rgba(255,253,248,0.94)" stroke="rgba(43,29,20,0.18)" stroke-width="1.4"/>
    <text x="0" y="4" text-anchor="middle" font-size="13" font-weight="800" fill="${INK}" font-family="system-ui, sans-serif">${label}</text>
  </g>`;

  if (intruder.species === 'goose') {
    return `<g class="npc-node" transform="translate(805, ${shock ? 228 : 254}) rotate(${shock ? 14 : 0})">
      <ellipse cx="0" cy="40" rx="30" ry="7" fill="#2B1D14" opacity="0.22"/>
      <ellipse cx="-7" cy="38" rx="6" ry="3.5" fill="#E67E22" stroke="${INK}" stroke-width="2.4"/>
      <ellipse cx="8" cy="38" rx="6" ry="3.5" fill="#E67E22" stroke="${INK}" stroke-width="2.4"/>
      <ellipse cx="4" cy="18" rx="30" ry="18" fill="#FFFDF8" stroke="${INK}" stroke-width="${SW}"/>
      <path d="M-2,14 Q14,4 30,17 Q14,24 -2,14 Z" fill="#EFEAE0" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M-14,12 C-22,-12 -16,-32 -6,-36 C4,-39 10,-27 5,-7 Z" fill="#FFFDF8" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
      <polygon points="-15,-31 -35,-23 -15,-17" fill="#E67E22" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="-8" cy="-27" r="3.4" fill="${INK}"/>
      <path d="M-15,-34 Q-8,-31 -3,-33" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      ${labelPill}
    </g>`;
  }

  if (intruder.species === 'cat') {
    return `<g class="npc-node" transform="translate(805, 248)">
      <ellipse cx="0" cy="44" rx="30" ry="7" fill="#2B1D14" opacity="0.22"/>
      <path d="M20,28 Q40,14 34,-4" fill="none" stroke="${intruder.color}" stroke-width="9" stroke-linecap="round"/>
      <path d="M20,28 Q40,14 34,-4" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      <path d="M-23,40 C-26,8 -17,-2 0,-2 C17,-2 26,8 23,40 C13,43 -13,43 -23,40 Z" fill="${intruder.color}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
      <ellipse cx="0" cy="24" rx="12" ry="13" fill="#FBE8CF"/>
      <polygon points="-21,-20 -17,-44 -5,-26" fill="${intruder.color}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
      <polygon points="21,-20 17,-44 5,-26" fill="${intruder.color}" stroke="${INK}" stroke-width="3.2" stroke-linejoin="round"/>
      <circle cx="0" cy="-16" r="23" fill="${intruder.color}" stroke="${INK}" stroke-width="${SW}"/>
      <circle cx="-8" cy="-17" r="3.4" fill="${INK}"/>
      <circle cx="8" cy="-17" r="3.4" fill="${INK}"/>
      <polygon points="-4,-10 4,-10 0,-5" fill="${INK}"/>
      <g transform="translate(0, -4)">${renderAccessory('coroa', intruder.color)}</g>
      ${labelPill}
    </g>`;
  }

  const brows =
    intruder.mood === 'angry' && !happy
      ? `<path d="M-14,-27 Q-8,-23 -3,-24" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>
         <path d="M14,-27 Q8,-23 3,-24" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>`
      : `<path d="M-13,-26 Q-8,-29 -3,-26" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>
         <path d="M3,-26 Q8,-29 13,-26" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`;
  const mouth = shock
    ? `<ellipse cx="0" cy="-8" rx="6.5" ry="5.5" fill="${INK}"/>`
    : happy || intruder.mood === 'happy'
      ? `<path d="M-8,-10 Q0,-2 8,-10" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`
      : `<path d="M-8,-8 Q0,-14 8,-8" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>`;

  return `<g class="npc-node" transform="translate(805, 246)">
    <ellipse cx="0" cy="45" rx="30" ry="7" fill="#2B1D14" opacity="0.22"/>
    <ellipse cx="-11" cy="41" rx="7.5" ry="4.5" fill="${INK}"/>
    <ellipse cx="11" cy="41" rx="7.5" ry="4.5" fill="${INK}"/>
    <path d="M-24,39 C-28,8 -19,-3 0,-3 C19,-3 28,8 24,39 C14,42 -14,42 -24,39 Z" fill="${intruder.color || '#544b45'}" stroke="${INK}" stroke-width="${SW}" stroke-linejoin="round"/>
    <path d="M7,-1 C20,2 25,14 21,38 L12,39 C14,18 13,5 7,-1 Z" fill="rgba(43,29,20,0.18)"/>
    <circle cx="-28" cy="18" r="7" fill="#F6E1C8" stroke="${INK}" stroke-width="${SW}"/>
    <circle cx="28" cy="18" r="7" fill="#F6E1C8" stroke="${INK}" stroke-width="${SW}"/>
    <circle cx="0" cy="-18" r="23" fill="#F6E1C8" stroke="${INK}" stroke-width="${SW}"/>
    ${brows}
    <circle cx="-8" cy="-18" r="3.4" fill="${INK}"/>
    <circle cx="8" cy="-18" r="3.4" fill="${INK}"/>
    ${mouth}
    <g transform="translate(0, -4)">${renderAccessory(intruder.hat, intruder.color)}</g>
    ${labelPill}
  </g>`;
}

function renderWeatherAndWorldOverlay(weather, showWantedPoster) {
  let out = '';
  if (weather?.tint) {
    out += `<rect x="40" y="24" width="880" height="352" fill="${weather.tint}"/>`;
  }
  if (weather?.id === 'chuva') {
    out += `<g stroke="#5C8BB0" stroke-width="2.5" stroke-linecap="round" opacity="0.55">
      <path d="M160,54 L148,82"/><path d="M310,68 L298,96"/>
      <path d="M480,48 L468,76"/><path d="M650,64 L638,92"/>
      <path d="M810,52 L798,80"/>
    </g>`;
  } else if (weather?.id === 'noite') {
    out += `<g fill="#FFF5CC" opacity="0.8">
      <circle cx="190" cy="64" r="2.6"/><circle cx="340" cy="52" r="3"/>
      <circle cx="520" cy="68" r="2.4"/><circle cx="710" cy="56" r="3"/>
    </g>`;
  }
  if (showWantedPoster) {
    out += `<g transform="translate(566, 76) rotate(-4)">
      <rect x="-28" y="-22" width="56" height="64" rx="5" fill="#F7E8C8" stroke="${INK}" stroke-width="2.2"/>
      <text x="0" y="-8" text-anchor="middle" font-size="7.5" font-weight="800" fill="#C85A32" font-family="system-ui, sans-serif">PROCURADOS</text>
      <circle cx="0" cy="12" r="10" fill="#FFF5E6" stroke="${INK}" stroke-width="1.8"/>
      <circle cx="-3.5" cy="11" r="1.4" fill="${INK}"/><circle cx="3.5" cy="11" r="1.4" fill="${INK}"/>
    </g>`;
  }
  return out;
}

function renderSceneEffectsOverlay(effect) {
  if (effect === 'chaos_boom') {
    return `<g class="fx-layer" opacity="0.9">
      <text x="612" y="96" font-size="26" fill="#E67E22">✦</text>
      <text x="290" y="98" font-size="22" fill="#D9534F">✦</text>
    </g>`;
  }
  if (effect === 'cheers') {
    return `<g class="fx-layer" opacity="0.9">
      <text x="340" y="92" font-size="22" fill="#E6A117">✦</text>
      <text x="540" y="80" font-size="24" fill="#E6A117">✦</text>
      <text x="720" y="102" font-size="20" fill="#E6A117">✦</text>
    </g>`;
  }
  if (effect === 'spotlight') {
    return `<polygon points="340,24 620,24 720,376 220,376" fill="#FFF7D6" opacity="0.24"/>`;
  }
  return '';
}

function renderFrontTable(place, effect) {
  if (!place?.hasFrontTable) return '';
  const flipped = effect === 'chaos_boom';
  const art = place.artType || place.id;
  if (art === 'taverna') {
    return `<g class="scene-prop" transform="translate(360, ${flipped ? 316 : 292}) rotate(${flipped ? -8 : 0})">
      <rect x="-235" y="-16" width="470" height="22" rx="11" fill="#D4A773" stroke="${INK}" stroke-width="${SW}"/>
      <rect x="-206" y="6" width="10" height="28" rx="5" fill="#9E7448" stroke="${INK}" stroke-width="2.8"/>
      <rect x="196" y="6" width="10" height="28" rx="5" fill="#9E7448" stroke="${INK}" stroke-width="2.8"/>
      <rect x="-148" y="-34" width="16" height="18" rx="4" fill="#FFFDF8" stroke="${INK}" stroke-width="2.6"/>
      <rect x="20" y="-34" width="16" height="18" rx="4" fill="#FFFDF8" stroke="${INK}" stroke-width="2.6"/>
      <rect x="142" y="-34" width="16" height="18" rx="4" fill="#FFFDF8" stroke="${INK}" stroke-width="2.6"/>
    </g>`;
  }
  return `<g transform="translate(360, 292)">
    <rect x="-235" y="-16" width="470" height="24" rx="10" fill="#FFFDF8" stroke="${INK}" stroke-width="${SW}"/>
    <path d="M-220,8 L220,8 L210,32 L-210,32 Z" fill="#E9D8DF" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
  </g>`;
}

const PAINTED_SCENES = new Set(['taverna', 'porao', 'mercado', 'porto', 'navio', 'ponte', 'praca']);

function renderFallbackLinelessBg(artType) {
  if (artType === 'banquete') {
    return `<rect x="40" y="24" width="880" height="352" fill="#F6EEF1"/>
      <rect x="40" y="290" width="880" height="86" fill="#E9DCE2"/>
      <path d="M40,24 Q118,125 78,290 L40,290 Z" fill="#D9A7B8" opacity="0.5"/>
      <path d="M920,24 Q842,125 882,290 L920,290 Z" fill="#D9A7B8" opacity="0.5"/>
      <path d="M340,290 L340,104 Q480,44 620,104 L620,290 Z" fill="#EFE4E9"/>
      <g transform="translate(665, 258)">
        <rect x="-40" y="-12" width="80" height="28" rx="10" fill="#FFFDF8"/>
        <rect x="-28" y="-34" width="56" height="22" rx="8" fill="#F6C1CF"/>
        <rect x="-16" y="-52" width="32" height="18" rx="6" fill="#FFFDF8"/>
        <circle cx="0" cy="-60" r="6" fill="#E05263"/>
      </g>`;
  }
  // masmorra lineless suave
  return `<rect x="40" y="24" width="880" height="352" fill="#E8E4DC"/>
    <rect x="40" y="292" width="880" height="84" fill="#D9D3C7"/>
    <circle cx="152" cy="128" r="56" fill="#FFE09A" opacity="0.35"/>
    <rect x="146" y="132" width="12" height="34" rx="5" fill="#9E7652"/>
    <path d="M152,106 Q164,124 152,135 Q140,124 152,106 Z" fill="#E68A2E"/>
    <g opacity="0.45" fill="#6E685F">
      <rect x="630" y="76" width="7" height="216" rx="3"/>
      <rect x="662" y="76" width="7" height="216" rx="3"/>
      <rect x="694" y="76" width="7" height="216" rx="3"/>
      <rect x="618" y="148" width="94" height="6" rx="3"/>
    </g>`;
}

/** Cena Híbrida completa: Fundo pintado + Textura de papel + Personagens Paper-Cut Chibi + Balão no topo. */
export function renderSceneSvg(snapshot) {
  const place = snapshot.scene?.place || { id: 'taverna', artType: 'taverna', name: 'Cena', hasFrontTable: true };
  const artType = place.artType || place.id;
  const hasPaintedAsset = PAINTED_SCENES.has(artType);
  const weather = snapshot.scene?.weather || { id: 'manha', tint: '' };
  const showWantedPoster = Boolean(snapshot.scene?.showWantedPoster);
  const intruder = snapshot.scene?.intruder || null;
  const players = snapshot.players || [];
  const activeId = snapshot.activeRevealPlayerId;
  const count = Math.max(1, players.length);
  const crowded = count >= 5;

  const slots = [];
  for (let i = 0; i < count; i += 1) {
    const t = count === 1 ? 0.5 : i / (count - 1);
    const minX = crowded ? 116 : 142;
    const maxX = crowded ? 566 : 548;
    slots.push({
      x: Math.round(minX + t * (maxX - minX)),
      y: crowded ? (i % 2 === 0 ? 222 : 248) : i % 2 === 0 ? 232 : 242
    });
  }

  let activeBubbleSvg = '';
  const chars = players
    .map((p, idx) => {
      const pt = slots[idx] || { x: 200 + idx * 90, y: 235 };
      const isActive = activeId === p.id;
      const isDimmed = Boolean(activeId && !isActive);
      if (isActive && p.lastBubble) {
        const shiftX = p.lastVibe === 'caos' ? 14 : p.lastVibe === 'fuga' ? -16 : 0;
        activeBubbleSvg = renderSpeechBubbleLayer(p, pt.x + shiftX);
      }
      return renderCharacterGroup(p, {
        x: pt.x,
        y: pt.y,
        scale: crowded ? 0.84 : 0.98,
        active: isActive,
        dimmed: isDimmed,
        showName: !place.hasFrontTable,
        uidPrefix: 'sc'
      });
    })
    .join('');

  const frontLabels = place.hasFrontTable
    ? players
        .map((p, idx) => {
          const pt = slots[idx] || { x: 200 + idx * 90, y: 235 };
          const labelY = crowded && idx % 2 === 1 ? 364 : 346;
          return `<g transform="translate(${pt.x}, ${labelY})">
            <rect x="-38" y="-12" width="76" height="22" rx="11" fill="rgba(255,253,248,0.95)" stroke="rgba(43,29,20,0.18)" stroke-width="1.4"/>
            <text x="0" y="3" text-anchor="middle" font-size="13" font-weight="800" fill="${INK}" font-family="system-ui, sans-serif">${escapeHtml(p.name)}</text>
          </g>`;
        })
        .join('')
    : '';

function renderStorybookBg(artType) {
  const skyByType = {
    taverna: '#F5E6D3',
    mercado: '#E8F3EE',
    porto: '#DCEEF8',
    navio: '#D4E9F7',
    ponte: '#E4F0E8',
    praca: '#F6ECD9',
    banquete: '#F7E4EA',
    masmorra: '#E3E0EC',
    porao: '#EAE3DA'
  };
  const bg = skyByType[artType] || '#F4EDE0';

  if (artType === 'taverna' || artType === 'porao') {
    return `
      <rect x="40" y="24" width="880" height="352" fill="${bg}"/>
      <rect x="40" y="270" width="880" height="106" fill="#DEC7A8"/>
      <rect x="80" y="60" width="120" height="130" rx="60" fill="#FFF7E8" stroke="#C9AE8C" stroke-width="3"/>
      <line x1="140" y1="60" x2="140" y2="190" stroke="#C9AE8C" stroke-width="2.5"/>
      <line x1="80" y1="125" x2="200" y2="125" stroke="#C9AE8C" stroke-width="2.5"/>
      <ellipse cx="790" cy="240" rx="46" ry="54" fill="#C99B6B" stroke="#8C6239" stroke-width="3"/>
      <line x1="746" y1="225" x2="834" y2="225" stroke="#8C6239" stroke-width="3"/>
      <line x1="746" y1="255" x2="834" y2="255" stroke="#8C6239" stroke-width="3"/>
    `;
  }
  if (artType === 'porto' || artType === 'navio') {
    return `
      <rect x="40" y="24" width="880" height="352" fill="${bg}"/>
      <circle cx="770" cy="92" r="36" fill="#FFE699"/>
      <path d="M40 245 Q180 225 320 245 T600 245 T920 245 L920 376 L40 376 Z" fill="#9FD3EE"/>
      <path d="M40 275 Q190 258 340 275 T640 275 T920 275 L920 376 L40 376 Z" fill="#7EC0E4"/>
      <rect x="40" y="300" width="880" height="76" fill="#D9B99B"/>
    `;
  }
  if (artType === 'banquete' || artType === 'masmorra') {
    return `
      <rect x="40" y="24" width="880" height="352" fill="${bg}"/>
      <rect x="40" y="275" width="880" height="101" fill="${artType === 'masmorra' ? '#C9C4D6' : '#EED1DA'}"/>
      <path d="M120 275 L120 120 A60 60 0 0 1 240 120 L240 275 Z" fill="#FFF8F2" opacity="0.55"/>
      <path d="M700 275 L700 120 A60 60 0 0 1 820 120 L820 275 Z" fill="#FFF8F2" opacity="0.55"/>
    `;
  }
  return `
    <rect x="40" y="24" width="880" height="352" fill="${bg}"/>
    <circle cx="150" cy="95" r="34" fill="#FFE8A3"/>
    <path d="M40 270 Q240 205 460 255 T920 240 L920 376 L40 376 Z" fill="#CBE4C8"/>
    <rect x="40" y="285" width="880" height="91" fill="#E8DCC8"/>
  `;
}

  return `<svg viewBox="0 0 960 400" class="story-svg" role="img" aria-label="${escapeHtml(place.name || 'Cena')}">
    <defs>
      <clipPath id="stageClip">
        <rect x="40" y="24" width="880" height="352" rx="26"/>
      </clipPath>
    </defs>
    <g clip-path="url(#stageClip)">
      <!-- Cenário ilustrado em SVG estilo livro infantil -->
      ${renderStorybookBg(artType)}
      ${renderWeatherAndWorldOverlay(weather, showWantedPoster)}
      ${renderSceneEffectsOverlay(snapshot.sceneEffect)}
    </g>
    <rect x="40" y="24" width="880" height="352" rx="26" fill="none" stroke="#D8CEBC" stroke-width="2.4"/>
    ${renderIntruderSvg(intruder, snapshot.sceneEffect)}
    ${chars}
    ${renderFrontTable(place, snapshot.sceneEffect)}
    ${frontLabels}
    ${activeBubbleSvg}
  </svg>`;
}
