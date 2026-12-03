/**
 * Motor unificado de gravura mística vetorial (SVG + Canvas 2D) para as 3 cartas do Kukukaya.
 * Espaço de coordenadas normalizado [0..100] x [0..100], sem dependências externas nem Path2D.
 */

export const TAROT_PALETTES = Object.freeze({
  omen: Object.freeze({
    primary: '#f4ecd8',
    accent: '#d4af37',
    soft: 'rgba(244, 236, 216, 0.14)',
    accentSoft: 'rgba(212, 175, 55, 0.22)',
    cut: '#090c18'
  }),
  witch: Object.freeze({
    primary: '#f4ecd8',
    accent: '#f2ca52',
    soft: 'rgba(244, 236, 216, 0.16)',
    accentSoft: 'rgba(242, 202, 82, 0.26)',
    cut: '#43090b'
  }),
  destiny: Object.freeze({
    primary: '#1a130f',
    accent: '#9b7016',
    soft: 'rgba(26, 19, 15, 0.11)',
    accentSoft: 'rgba(155, 112, 22, 0.2)',
    cut: '#f4ecd8'
  })
});

export const ENGRAVING_FRAME_SHAPES = Object.freeze([
  ['c', 50, 50, 47, 'accent', { width: 1.6 }],
  ['c', 50, 50, 42, 'accent', { width: 1.1, dashed: [2.5, 3] }],
  ['g', [[50, 1.5], [52.2, 4.5], [50, 7.5], [47.8, 4.5]], true, 'accentFill'],
  ['g', [[50, 92.5], [52.2, 95.5], [50, 98.5], [47.8, 95.5]], true, 'accentFill'],
  ['g', [[1.5, 50], [4.5, 47.8], [7.5, 50], [4.5, 52.2]], true, 'accentFill'],
  ['g', [[92.5, 50], [95.5, 47.8], [98.5, 50], [95.5, 52.2]], true, 'accentFill'],
  ['c', 17, 17, 1.3, 'accentFill'],
  ['c', 83, 17, 1.3, 'accentFill'],
  ['c', 17, 83, 1.3, 'accentFill'],
  ['c', 83, 83, 1.3, 'accentFill']
]);

const FALLBACK_GLYPH = [
  ['g', [[50, 16], [58, 42], [84, 50], [58, 58], [50, 84], [42, 58], [16, 50], [42, 42]], true, 'accentSoft', { width: 2.8 }],
  ['c', 50, 50, 9, 'fill']
];

export const REALM_GLYPHS = Object.freeze({
  // Cosmos (8)
  '🌕': [
    ['c', 50, 50, 28, 'soft', { width: 3 }],
    ['c', 50, 50, 34, 'accent', { width: 1.8, dashed: [3, 4] }],
    ['c', 41, 43, 6, 'accentSoft', { width: 1.8 }],
    ['c', 61, 56, 8, 'accentSoft', { width: 1.8 }],
    ['c', 53, 35, 3.5, 'accentFill']
  ],
  '🔥': [
    ['q', 50, 14, 78, 48, 50, 86, 'accentSoft', { width: 3 }],
    ['q', 50, 14, 22, 48, 50, 86, 'accentSoft', { width: 3 }],
    ['q', 50, 38, 63, 60, 50, 84, 'soft', { width: 2.6 }],
    ['q', 50, 38, 37, 60, 50, 84, 'soft', { width: 2.6 }],
    ['c', 50, 70, 5, 'accentFill']
  ],
  '🌊': [
    ['q', 16, 42, 34, 22, 54, 42, 'soft', { width: 3.2 }],
    ['q', 54, 42, 70, 58, 86, 40, 'stroke', { width: 3.2 }],
    ['q', 14, 62, 36, 44, 58, 62, 'accent', { width: 2.8 }],
    ['q', 58, 62, 74, 76, 88, 60, 'accent', { width: 2.8 }],
    ['l', 22, 76, 78, 76, 'stroke', { width: 2.4, dashed: [6, 4] }]
  ],
  '⚡': [
    ['g', [[58, 14], [30, 54], [48, 54], [38, 88], [72, 44], [52, 44]], true, 'accentSoft', { width: 3 }],
    ['l', 22, 26, 32, 34, 'accent', { width: 2.2 }],
    ['l', 78, 72, 68, 64, 'accent', { width: 2.2 }]
  ],
  '☄️': [
    ['c', 68, 32, 14, 'accentSoft', { width: 3 }],
    ['c', 68, 32, 6, 'fill'],
    ['l', 54, 34, 16, 68, 'accent', { width: 2.8 }],
    ['l', 60, 44, 26, 80, 'stroke', { width: 2.6 }],
    ['l', 66, 50, 42, 82, 'accent', { width: 2.2, dashed: [4, 3] }]
  ],
  '🌌': [
    ['a', 50, 50, 32, 20, 290, 'accent', { width: 2.4 }],
    ['a', 50, 50, 20, 140, 420, 'stroke', { width: 2.6 }],
    ['c', 50, 50, 7, 'accentFill'],
    ['c', 26, 28, 3, 'fill'],
    ['c', 76, 72, 3, 'fill'],
    ['c', 74, 28, 2.2, 'accentFill']
  ],
  '🌪️': [
    ['e', 50, 24, 30, 7, 'soft', { width: 2.8 }],
    ['e', 50, 40, 22, 5.5, 'accent', { width: 2.6 }],
    ['e', 50, 55, 15, 4.5, 'stroke', { width: 2.6 }],
    ['e', 50, 69, 9, 3.5, 'accent', { width: 2.4 }],
    ['q', 50, 73, 44, 82, 54, 88, 'stroke', { width: 2.6 }]
  ],
  '☀️': [
    ['c', 50, 50, 18, 'accentSoft', { width: 3 }],
    ['c', 50, 50, 9, 'accentFill'],
    ['l', 50, 12, 50, 24, 'accent', { width: 2.8 }],
    ['l', 50, 76, 50, 88, 'accent', { width: 2.8 }],
    ['l', 12, 50, 24, 50, 'accent', { width: 2.8 }],
    ['l', 76, 50, 88, 50, 'accent', { width: 2.8 }],
    ['l', 23, 23, 32, 32, 'stroke', { width: 2.4 }],
    ['l', 68, 68, 77, 77, 'stroke', { width: 2.4 }],
    ['l', 77, 23, 68, 32, 'stroke', { width: 2.4 }],
    ['l', 32, 68, 23, 77, 'stroke', { width: 2.4 }]
  ],

  // Vegetal (8)
  '🍄': [
    ['a', 50, 48, 30, 180, 360, 'accentSoft', { width: 3 }],
    ['l', 20, 48, 80, 48, 'accent', { width: 2.8 }],
    ['r', 41, 48, 18, 36, 'soft', { width: 2.8 }],
    ['c', 38, 34, 4, 'fill'],
    ['c', 56, 30, 5, 'fill'],
    ['c', 66, 40, 3.2, 'fill']
  ],
  '🌵': [
    ['r', 43, 20, 14, 66, 'soft', { width: 3 }],
    ['l', 26, 42, 26, 58, 'stroke', { width: 3.2 }],
    ['l', 26, 58, 43, 58, 'stroke', { width: 3 }],
    ['l', 74, 34, 74, 52, 'stroke', { width: 3.2 }],
    ['l', 57, 52, 74, 52, 'stroke', { width: 3 }],
    ['l', 50, 28, 50, 78, 'accent', { width: 2, dashed: [3, 4] }]
  ],
  '🌹': [
    ['c', 50, 34, 16, 'accentSoft', { width: 2.8 }],
    ['a', 50, 34, 9, 40, 320, 'stroke', { width: 2.4 }],
    ['l', 50, 50, 50, 88, 'accent', { width: 3 }],
    ['q', 50, 66, 30, 58, 34, 74, 'soft', { width: 2.4 }],
    ['q', 50, 72, 70, 64, 66, 80, 'soft', { width: 2.4 }]
  ],
  '🌿': [
    ['q', 24, 84, 44, 54, 76, 18, 'accent', { width: 3 }],
    ['e', 40, 52, 10, 5, 'soft', { width: 2.2 }],
    ['e', 56, 38, 10, 5, 'soft', { width: 2.2 }],
    ['e', 54, 64, 10, 5, 'soft', { width: 2.2 }],
    ['e', 68, 48, 9, 4.5, 'soft', { width: 2.2 }]
  ],
  '🌶️': [
    ['q', 48, 22, 76, 46, 30, 84, 'accentSoft', { width: 3 }],
    ['q', 48, 22, 54, 48, 30, 84, 'stroke', { width: 2.8 }],
    ['q', 48, 22, 46, 12, 58, 14, 'accent', { width: 2.8 }],
    ['c', 48, 24, 5, 'accentFill']
  ],
  '🌳': [
    ['c', 50, 38, 22, 'soft', { width: 2.8 }],
    ['c', 36, 44, 14, 'soft', { width: 2.6 }],
    ['c', 64, 44, 14, 'soft', { width: 2.6 }],
    ['r', 44, 54, 12, 32, 'accentSoft', { width: 2.8 }],
    ['l', 28, 86, 72, 86, 'accent', { width: 2.4 }]
  ],
  '🌻': [
    ['c', 50, 50, 14, 'fill', { width: 2.6 }],
    ['c', 50, 50, 26, 'accent', { width: 2.6, dashed: [4, 4] }],
    ['c', 50, 50, 34, 'accent', { width: 2, dashed: [2, 5] }],
    ['c', 50, 50, 6, 'accentFill']
  ],
  '🧄': [
    ['q', 50, 16, 80, 58, 50, 84, 'soft', { width: 3 }],
    ['q', 50, 16, 20, 58, 50, 84, 'soft', { width: 3 }],
    ['q', 50, 24, 64, 58, 50, 84, 'accent', { width: 2 }],
    ['q', 50, 24, 36, 58, 50, 84, 'accent', { width: 2 }],
    ['l', 42, 84, 58, 84, 'accent', { width: 2.8 }]
  ],

  // Animal (8)
  '🐕': [
    ['g', [[26, 24], [36, 40], [64, 40], [74, 24], [78, 48], [66, 78], [34, 78], [22, 48]], true, 'soft', { width: 2.8 }],
    ['c', 40, 50, 3.5, 'accentFill'],
    ['c', 60, 50, 3.5, 'accentFill'],
    ['g', [[45, 62], [55, 62], [50, 69]], true, 'fill'],
    ['l', 50, 69, 50, 75, 'stroke', { width: 2.2 }]
  ],
  '🦉': [
    ['e', 50, 54, 24, 30, 'soft', { width: 3 }],
    ['g', [[28, 30], [38, 20], [44, 30]], false, 'accent', { width: 2.6 }],
    ['g', [[72, 30], [62, 20], [56, 30]], false, 'accent', { width: 2.6 }],
    ['c', 40, 44, 7, 'accentSoft', { width: 2.4 }],
    ['c', 60, 44, 7, 'accentSoft', { width: 2.4 }],
    ['c', 40, 44, 2.5, 'fill'],
    ['c', 60, 44, 2.5, 'fill'],
    ['g', [[46, 52], [54, 52], [50, 60]], true, 'accentFill']
  ],
  '🐍': [
    ['q', 54, 18, 82, 26, 50, 46, 'stroke', { width: 4 }],
    ['q', 50, 46, 18, 66, 56, 84, 'accent', { width: 4 }],
    ['e', 48, 19, 8, 5.5, 'fill'],
    ['l', 34, 17, 40, 19, 'accent', { width: 2 }],
    ['l', 34, 22, 40, 19, 'accent', { width: 2 }]
  ],
  '🐓': [
    ['c', 54, 58, 20, 'soft', { width: 2.8 }],
    ['q', 38, 42, 48, 18, 60, 34, 'accentSoft', { width: 2.6 }],
    ['g', [[34, 46], [20, 50], [34, 55]], true, 'accentFill'],
    ['c', 44, 46, 2.6, 'fill'],
    ['l', 50, 78, 46, 90, 'accent', { width: 2.4 }],
    ['l', 60, 78, 64, 90, 'accent', { width: 2.4 }]
  ],
  '🐐': [
    ['a', 32, 30, 14, 140, 330, 'accent', { width: 3.2 }],
    ['a', 68, 30, 14, 210, 40, 'accent', { width: 3.2 }],
    ['g', [[32, 38], [68, 38], [58, 76], [42, 76]], true, 'soft', { width: 2.8 }],
    ['g', [[44, 76], [56, 76], [50, 90]], true, 'accentSoft', { width: 2.4 }],
    ['c', 42, 50, 3, 'fill'],
    ['c', 58, 50, 3, 'fill']
  ],
  '🦋': [
    ['q', 50, 46, 14, 16, 20, 50, 'accentSoft', { width: 2.8 }],
    ['q', 20, 50, 26, 80, 50, 62, 'soft', { width: 2.8 }],
    ['q', 50, 46, 86, 16, 80, 50, 'accentSoft', { width: 2.8 }],
    ['q', 80, 50, 74, 80, 50, 62, 'soft', { width: 2.8 }],
    ['l', 50, 26, 50, 78, 'fill', { width: 3.4 }],
    ['l', 50, 28, 40, 16, 'accent', { width: 2 }],
    ['l', 50, 28, 60, 16, 'accent', { width: 2 }]
  ],
  '🕷️': [
    ['c', 50, 58, 12, 'fill'],
    ['c', 50, 40, 7, 'fill'],
    ['g', [[44, 42], [22, 26], [16, 36]], false, 'accent', { width: 2.4 }],
    ['g', [[42, 50], [18, 48], [14, 62]], false, 'stroke', { width: 2.4 }],
    ['g', [[42, 60], [20, 72], [18, 86]], false, 'accent', { width: 2.4 }],
    ['g', [[56, 42], [78, 26], [84, 36]], false, 'accent', { width: 2.4 }],
    ['g', [[58, 50], [82, 48], [86, 62]], false, 'stroke', { width: 2.4 }],
    ['g', [[58, 60], [80, 72], [82, 86]], false, 'accent', { width: 2.4 }]
  ],
  '🐟': [
    ['q', 24, 50, 52, 24, 78, 50, 'soft', { width: 3 }],
    ['q', 24, 50, 52, 76, 78, 50, 'soft', { width: 3 }],
    ['g', [[78, 50], [92, 34], [92, 66]], true, 'accentSoft', { width: 2.6 }],
    ['c', 38, 46, 3.2, 'accentFill'],
    ['a', 48, 50, 10, 110, 250, 'accent', { width: 2 }]
  ],

  // Humano (8)
  '👁️': [
    ['q', 12, 50, 50, 20, 88, 50, 'soft', { width: 3 }],
    ['q', 12, 50, 50, 80, 88, 50, 'soft', { width: 3 }],
    ['c', 50, 50, 14, 'accent', { width: 2.8 }],
    ['c', 50, 50, 6.5, 'fill'],
    ['c', 52.5, 47.5, 2, 'cut']
  ],
  '🗡️': [
    ['g', [[50, 12], [56, 62], [44, 62]], true, 'soft', { width: 2.8 }],
    ['l', 50, 16, 50, 62, 'accent', { width: 1.8 }],
    ['l', 30, 64, 70, 64, 'accent', { width: 3.4 }],
    ['l', 50, 64, 50, 86, 'stroke', { width: 3.6 }],
    ['c', 50, 88, 4.5, 'accentFill']
  ],
  '🪞': [
    ['e', 50, 44, 22, 28, 'soft', { width: 3 }],
    ['e', 50, 44, 16, 22, 'accent', { width: 1.8, dashed: [3, 3] }],
    ['l', 40, 34, 56, 48, 'accent', { width: 2 }],
    ['l', 50, 72, 50, 88, 'accent', { width: 3.4 }],
    ['l', 38, 88, 62, 88, 'accent', { width: 3 }]
  ],
  '👑': [
    ['g', [[18, 72], [22, 32], [38, 52], [50, 24], [62, 52], [78, 32], [82, 72]], true, 'accentSoft', { width: 3 }],
    ['r', 20, 72, 60, 10, 'fill'],
    ['c', 22, 27, 3.2, 'accentFill'],
    ['c', 50, 19, 3.8, 'accentFill'],
    ['c', 78, 27, 3.2, 'accentFill']
  ],
  '🥁': [
    ['e', 50, 34, 28, 10, 'accentSoft', { width: 2.8 }],
    ['l', 22, 34, 22, 68, 'stroke', { width: 3 }],
    ['l', 78, 34, 78, 68, 'stroke', { width: 3 }],
    ['a', 50, 68, 28, 0, 180, 'stroke', { width: 3 }],
    ['g', [[22, 38], [38, 68], [50, 42], [62, 68], [78, 38]], false, 'accent', { width: 2.2 }]
  ],
  '🔑': [
    ['c', 34, 50, 14, 'accentSoft', { width: 3 }],
    ['c', 34, 50, 6, 'cut'],
    ['l', 48, 50, 84, 50, 'stroke', { width: 3.2 }],
    ['l', 70, 50, 70, 64, 'accent', { width: 3 }],
    ['l', 82, 50, 82, 68, 'accent', { width: 3 }]
  ],
  '👞': [
    ['g', [[22, 36], [42, 36], [56, 56], [84, 60], [84, 74], [22, 74]], true, 'soft', { width: 2.8 }],
    ['r', 22, 74, 20, 8, 'accentFill'],
    ['l', 44, 74, 84, 74, 'accent', { width: 3 }],
    ['l', 42, 46, 52, 44, 'accent', { width: 2.2 }]
  ],
  '🍷': [
    ['g', [[30, 20], [70, 20], [66, 48], [50, 58], [34, 48]], true, 'soft', { width: 2.8 }],
    ['g', [[34, 34], [66, 34], [62, 48], [50, 56], [38, 48]], true, 'accentSoft'],
    ['l', 50, 58, 50, 84, 'accent', { width: 3 }],
    ['l', 34, 84, 66, 84, 'accent', { width: 3.2 }]
  ],

  // Espiritual (8)
  '💀': [
    ['a', 50, 44, 24, 160, 380, 'soft', { width: 3 }],
    ['g', [[32, 58], [68, 58], [64, 82], [36, 82]], true, 'soft', { width: 2.8 }],
    ['c', 40, 46, 6, 'fill'],
    ['c', 60, 46, 6, 'fill'],
    ['g', [[50, 54], [46, 64], [54, 64]], true, 'fill'],
    ['l', 44, 72, 44, 82, 'accent', { width: 2 }],
    ['l', 56, 72, 56, 82, 'accent', { width: 2 }]
  ],
  '🔮': [
    ['c', 50, 44, 26, 'accentSoft', { width: 3 }],
    ['a', 50, 44, 18, 200, 290, 'stroke', { width: 2.2 }],
    ['g', [[40, 38], [44, 44], [50, 48], [44, 52], [40, 58], [36, 52], [30, 48], [36, 44]], true, 'fill'],
    ['g', [[32, 72], [68, 72], [74, 84], [26, 84]], true, 'soft', { width: 2.8 }]
  ],
  '🕯️': [
    ['r', 38, 44, 24, 40, 'soft', { width: 2.8 }],
    ['q', 50, 14, 62, 28, 50, 38, 'accentSoft', { width: 2.6 }],
    ['q', 50, 14, 38, 28, 50, 38, 'accentSoft', { width: 2.6 }],
    ['l', 50, 38, 50, 44, 'stroke', { width: 2.2 }],
    ['l', 30, 84, 70, 84, 'accent', { width: 3 }]
  ],
  '🧿': [
    ['c', 50, 50, 30, 'accentSoft', { width: 3 }],
    ['c', 50, 50, 20, 'soft', { width: 2.4 }],
    ['c', 50, 50, 11, 'accent', { width: 2.6 }],
    ['c', 50, 50, 5.5, 'fill']
  ],
  '🎭': [
    ['g', [[20, 26], [56, 26], [52, 64], [38, 72], [24, 64]], true, 'soft', { width: 2.6 }],
    ['g', [[44, 36], [80, 36], [76, 74], [62, 82], [48, 74]], true, 'accentSoft', { width: 2.6 }],
    ['a', 38, 54, 8, 20, 160, 'stroke', { width: 2.2 }],
    ['a', 62, 66, 8, 200, 340, 'accent', { width: 2.2 }]
  ],
  '⏳': [
    ['l', 28, 18, 72, 18, 'accent', { width: 3.2 }],
    ['l', 28, 82, 72, 82, 'accent', { width: 3.2 }],
    ['g', [[34, 18], [66, 18], [34, 82], [66, 82]], true, 'soft', { width: 2.6 }],
    ['g', [[40, 78], [50, 62], [60, 78]], true, 'accentFill']
  ],
  '🕸️': [
    ['c', 50, 50, 32, 'stroke', { width: 1.8 }],
    ['c', 50, 50, 20, 'accent', { width: 1.8 }],
    ['c', 50, 50, 9, 'stroke', { width: 1.8 }],
    ['l', 50, 16, 50, 84, 'stroke', { width: 2 }],
    ['l', 16, 50, 84, 50, 'stroke', { width: 2 }],
    ['l', 26, 26, 74, 74, 'accent', { width: 1.8 }],
    ['l', 74, 26, 26, 74, 'accent', { width: 1.8 }]
  ],
  '🌙': [
    ['a', 46, 50, 28, 48, 312, 'accentSoft', { width: 3 }],
    ['a', 62, 50, 21, 118, 242, 'accent', { width: 2.8 }],
    ['g', [[72, 34], [75, 42], [83, 45], [75, 48], [72, 56], [69, 48], [61, 45], [69, 42]], true, 'fill']
  ]
});

export const WITCH_ART = Object.freeze({
  oposicao: [
    ['l', 24, 76, 76, 24, 'accent', { width: 3.4 }],
    ['g', [[76, 24], [62, 28], [72, 38]], true, 'accentFill'],
    ['l', 20, 62, 38, 80, 'accent', { width: 3.2 }],
    ['l', 76, 76, 24, 24, 'stroke', { width: 3.4 }],
    ['g', [[24, 24], [38, 28], [28, 38]], true, 'fill'],
    ['l', 62, 80, 80, 62, 'stroke', { width: 3.2 }],
    ['c', 50, 50, 6, 'accentFill']
  ],
  segredo: [
    ['l', 50, 14, 50, 24, 'accent', { width: 2.2 }],
    ['l', 50, 76, 50, 86, 'accent', { width: 2.2 }],
    ['l', 24, 24, 32, 32, 'accent', { width: 2 }],
    ['l', 76, 24, 68, 32, 'accent', { width: 2 }],
    ['l', 24, 76, 32, 68, 'accent', { width: 2 }],
    ['l', 76, 76, 68, 68, 'accent', { width: 2 }],
    ['q', 16, 50, 50, 24, 84, 50, 'soft', { width: 3 }],
    ['q', 16, 50, 50, 76, 84, 50, 'soft', { width: 3 }],
    ['c', 50, 50, 13, 'accent', { width: 2.8 }],
    ['c', 50, 50, 6, 'fill'],
    ['c', 52.5, 47.5, 2, 'cut']
  ],
  sentenca: [
    ['l', 50, 18, 50, 80, 'accent', { width: 3.2 }],
    ['g', [[32, 82], [68, 82], [60, 74], [40, 74]], true, 'accentSoft', { width: 2.4 }],
    ['l', 20, 32, 80, 32, 'stroke', { width: 3.2 }],
    ['c', 50, 20, 4.2, 'accentFill'],
    ['g', [[24, 32], [16, 56], [32, 56]], true, 'soft', { width: 2 }],
    ['a', 24, 56, 8, 0, 180, 'fill'],
    ['g', [[76, 32], [68, 56], [84, 56]], true, 'soft', { width: 2 }],
    ['a', 76, 56, 8, 0, 180, 'fill']
  ],
  espelho: [
    ['e', 50, 44, 23, 29, 'soft', { width: 3.2 }],
    ['e', 50, 44, 17, 23, 'accent', { width: 1.8, dashed: [3, 3] }],
    ['g', [[50, 29], [53, 38], [62, 41], [53, 44], [50, 53], [47, 44], [38, 41], [47, 38]], true, 'accentFill'],
    ['c', 42, 56, 2.2, 'fill'],
    ['c', 58, 52, 1.8, 'fill'],
    ['l', 50, 73, 50, 87, 'accent', { width: 3.4 }],
    ['l', 39, 87, 61, 87, 'accent', { width: 2.8 }]
  ],
  condicao: [
    ['r', 26, 22, 46, 56, 'soft', { width: 2.8 }],
    ['l', 36, 36, 62, 36, 'stroke', { width: 2.4 }],
    ['l', 36, 46, 58, 46, 'stroke', { width: 2.4 }],
    ['l', 36, 56, 52, 56, 'stroke', { width: 2.2 }],
    ['c', 60, 66, 9, 'accentSoft', { width: 2.6 }],
    ['g', [[56, 74], [54, 86], [60, 81], [66, 86], [64, 74]], false, 'accent', { width: 2.2 }]
  ],
  escolha: [
    ['c', 50, 50, 31, 'soft', { width: 3 }],
    ['c', 50, 50, 23, 'stroke', { width: 1.6, dashed: [3, 3] }],
    ['g', [[50, 21], [57, 43], [79, 50], [57, 57], [50, 79], [43, 57], [21, 50], [43, 43]], true, 'accentSoft', { width: 2.4 }],
    ['g', [[50, 24], [55, 50], [50, 46], [45, 50]], true, 'accentFill'],
    ['c', 50, 50, 3.6, 'accentFill']
  ],
  tempo: [
    ['l', 26, 20, 74, 20, 'accent', { width: 3.4 }],
    ['l', 26, 80, 74, 80, 'accent', { width: 3.4 }],
    ['g', [[32, 20], [68, 20], [50, 50]], true, 'soft', { width: 2.6 }],
    ['g', [[32, 80], [68, 80], [50, 50]], true, 'soft', { width: 2.6 }],
    ['g', [[38, 77], [50, 63], [62, 77]], true, 'accentSoft', { width: 2 }],
    ['l', 50, 50, 50, 63, 'accent', { width: 2, dashed: [2, 2.5] }]
  ]
});

export const SEAL_ART = Object.freeze({
  bobo: [
    ['q', 22, 44, 34, 18, 50, 36, 'soft', { width: 2.6 }],
    ['q', 50, 36, 66, 18, 78, 44, 'soft', { width: 2.6 }],
    ['l', 50, 36, 50, 24, 'stroke', { width: 2.4 }],
    ['c', 20, 46, 3.8, 'accentFill'],
    ['c', 80, 46, 3.8, 'accentFill'],
    ['c', 50, 21, 4, 'accentFill'],
    ['c', 50, 62, 19, 'soft', { width: 2.8 }],
    ['c', 43, 58, 2.5, 'fill'],
    ['c', 57, 58, 2.5, 'fill'],
    ['a', 50, 62, 10, 25, 155, 'stroke', { width: 2.4 }]
  ],
  caveira: [
    ['a', 50, 44, 24, 155, 385, 'soft', { width: 3 }],
    ['g', [[34, 58], [66, 58], [63, 78], [37, 78]], true, 'soft', { width: 2.8 }],
    ['c', 40, 46, 6.5, 'fill'],
    ['c', 60, 46, 6.5, 'fill'],
    ['g', [[50, 54], [46, 62], [54, 62]], true, 'fill'],
    ['l', 44, 69, 44, 78, 'accent', { width: 2.2 }],
    ['l', 50, 69, 50, 78, 'accent', { width: 2.2 }],
    ['l', 56, 69, 56, 78, 'accent', { width: 2.2 }]
  ],
  coroa: [
    ['g', [[20, 68], [26, 32], [41, 49], [50, 24], [59, 49], [74, 32], [80, 68]], true, 'accentSoft', { width: 3 }],
    ['r', 22, 68, 56, 10, 'fill'],
    ['c', 26, 27, 3.4, 'accentFill'],
    ['c', 50, 19, 4.2, 'accentFill'],
    ['c', 74, 27, 3.4, 'accentFill'],
    ['c', 50, 56, 4, 'accent', { width: 2.2 }]
  ],
  serpente: [
    ['q', 48, 20, 78, 24, 50, 46, 'stroke', { width: 3.8 }],
    ['q', 50, 46, 20, 66, 54, 83, 'accent', { width: 3.8 }],
    ['e', 44, 21, 8, 5.5, 'fill'],
    ['l', 30, 18, 36, 21, 'accent', { width: 2 }],
    ['l', 30, 24, 36, 21, 'accent', { width: 2 }],
    ['c', 42, 19.5, 1.5, 'cut']
  ],
  ouro: [
    ['c', 50, 50, 30, 'accentSoft', { width: 3 }],
    ['c', 50, 50, 23, 'stroke', { width: 1.8, dashed: [4, 3.5] }],
    ['l', 50, 28, 50, 72, 'accent', { width: 2.8 }],
    ['q', 58, 36, 40, 34, 42, 46, 'stroke', { width: 3.2 }],
    ['q', 42, 46, 62, 52, 58, 62, 'stroke', { width: 3.2 }],
    ['q', 58, 62, 44, 68, 40, 60, 'stroke', { width: 3.2 }]
  ],
  amor: [
    ['q', 50, 80, 18, 56, 22, 38, 'accentSoft', { width: 3 }],
    ['q', 22, 38, 26, 22, 50, 36, 'accentSoft', { width: 3 }],
    ['q', 50, 36, 74, 22, 78, 38, 'accentSoft', { width: 3 }],
    ['q', 78, 38, 82, 56, 50, 80, 'accentSoft', { width: 3 }],
    ['q', 52, 26, 58, 16, 54, 12, 'accent', { width: 2.4 }],
    ['l', 40, 50, 60, 50, 'stroke', { width: 2.2 }],
    ['l', 50, 40, 50, 64, 'stroke', { width: 2.2 }]
  ],
  lua: [
    ['a', 46, 50, 29, 46, 314, 'accentSoft', { width: 3 }],
    ['a', 62, 50, 22, 118, 242, 'stroke', { width: 2.8 }],
    ['g', [[68, 38], [71, 46], [79, 49], [71, 52], [68, 60], [65, 52], [57, 49], [65, 46]], true, 'accentFill'],
    ['c', 77, 30, 2.5, 'fill'],
    ['c', 77, 68, 2, 'fill']
  ],
  galo: [
    ['c', 54, 58, 21, 'soft', { width: 2.8 }],
    ['q', 38, 36, 48, 18, 60, 34, 'accentSoft', { width: 2.6 }],
    ['g', [[33, 46], [20, 50], [33, 55]], true, 'accentFill'],
    ['c', 44, 46, 2.5, 'fill'],
    ['l', 48, 79, 45, 89, 'stroke', { width: 2.6 }],
    ['l', 60, 79, 63, 89, 'stroke', { width: 2.6 }],
    ['l', 39, 89, 51, 89, 'accent', { width: 2.2 }],
    ['l', 57, 89, 69, 89, 'accent', { width: 2.2 }]
  ]
});

function resolveRolePaint(palette, role, width = 2.6) {
  switch (role) {
    case 'accent':
      return { stroke: palette.accent, fill: 'none', width };
    case 'fill':
      return { stroke: 'none', fill: palette.primary, width };
    case 'accentFill':
      return { stroke: 'none', fill: palette.accent, width };
    case 'soft':
      return { stroke: palette.primary, fill: palette.soft, width };
    case 'accentSoft':
      return { stroke: palette.accent, fill: palette.accentSoft, width };
    case 'cut':
      return { stroke: 'none', fill: palette.cut, width };
    case 'stroke':
    default:
      return { stroke: palette.primary, fill: 'none', width };
  }
}

function arcToSvgPath(cx, cy, r, startDeg, endDeg) {
  const rad = deg => (deg * Math.PI) / 180;
  const x1 = cx + r * Math.cos(rad(startDeg));
  const y1 = cy + r * Math.sin(rad(startDeg));
  const x2 = cx + r * Math.cos(rad(endDeg));
  const y2 = cy + r * Math.sin(rad(endDeg));
  const sweep = (((endDeg - startDeg) % 360) + 360) % 360;
  const largeArc = sweep > 180 ? 1 : 0;
  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${r} ${r} 0 ${largeArc} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

function shapeToSvgMarkup(shape, palette) {
  const type = shape[0];
  const opts = (shape[shape.length - 1] && typeof shape[shape.length - 1] === 'object' && !Array.isArray(shape[shape.length - 1]))
    ? shape[shape.length - 1]
    : {};
  const roleIdx = Object.keys(opts).length > 0 ? shape.length - 2 : shape.length - 1;
  const role = shape[roleIdx];
  const paint = resolveRolePaint(palette, role, opts.width || 2.6);
  const dashAttr = opts.dashed ? ` stroke-dasharray="${opts.dashed.join(' ')}"` : '';
  const common = `fill="${paint.fill}" stroke="${paint.stroke}" stroke-width="${paint.width}" stroke-linecap="round" stroke-linejoin="round"${dashAttr}`;

  if (type === 'c') {
    return `<circle cx="${shape[1]}" cy="${shape[2]}" r="${shape[3]}" ${common}/>`;
  }
  if (type === 'e') {
    return `<ellipse cx="${shape[1]}" cy="${shape[2]}" rx="${shape[3]}" ry="${shape[4]}" ${common}/>`;
  }
  if (type === 'l') {
    return `<line x1="${shape[1]}" y1="${shape[2]}" x2="${shape[3]}" y2="${shape[4]}" ${common}/>`;
  }
  if (type === 'r') {
    return `<rect x="${shape[1]}" y="${shape[2]}" width="${shape[3]}" height="${shape[4]}" rx="2" ${common}/>`;
  }
  if (type === 'q') {
    return `<path d="M ${shape[1]} ${shape[2]} Q ${shape[3]} ${shape[4]} ${shape[5]} ${shape[6]}" ${common}/>`;
  }
  if (type === 'a') {
    return `<path d="${arcToSvgPath(shape[1], shape[2], shape[3], shape[4], shape[5])}" ${common}/>`;
  }
  if (type === 'g') {
    const pts = shape[1].map(([x, y]) => `${x},${y}`).join(' ');
    const tag = shape[2] ? 'polygon' : 'polyline';
    return `<${tag} points="${pts}" ${common}/>`;
  }
  return '';
}

function wrapSvg(innerMarkup, ariaLabel = '') {
  const labelAttr = ariaLabel ? ` aria-label="${String(ariaLabel).replace(/"/g, '&quot;')}"` : '';
  return `<svg viewBox="0 0 100 100" class="w-full h-full" role="img"${labelAttr}>${innerMarkup}</svg>`;
}

export function renderOmenPairSvg(emojis = []) {
  const palette = TAROT_PALETTES.omen;
  const first = REALM_GLYPHS[emojis[0]] || FALLBACK_GLYPH;
  const second = REALM_GLYPHS[emojis[1]] || FALLBACK_GLYPH;

  const frame = ENGRAVING_FRAME_SHAPES.map(s => shapeToSvgMarkup(s, palette)).join('');
  const left = `<g transform="translate(8 26) scale(0.44)">${first.map(s => shapeToSvgMarkup(s, palette)).join('')}</g>`;
  const right = `<g transform="translate(48 26) scale(0.44)">${second.map(s => shapeToSvgMarkup(s, palette)).join('')}</g>`;
  const divider = [
    ['l', 50, 22, 50, 42, 'accent', { width: 1.4, dashed: [2, 2.5] }],
    ['l', 50, 58, 50, 78, 'accent', { width: 1.4, dashed: [2, 2.5] }],
    ['g', [[50, 45], [52, 48.5], [55.5, 50], [52, 51.5], [50, 55], [48, 51.5], [44.5, 50], [48, 48.5]], true, 'accentFill']
  ].map(s => shapeToSvgMarkup(s, palette)).join('');

  return wrapSvg(`${frame}${divider}${left}${right}`, `${emojis[0] || ''} ${emojis[1] || ''}`.trim());
}

export function renderWitchCardSvg(bridgeId) {
  const palette = TAROT_PALETTES.witch;
  const art = WITCH_ART[bridgeId] || FALLBACK_GLYPH;
  const frame = ENGRAVING_FRAME_SHAPES.map(s => shapeToSvgMarkup(s, palette)).join('');
  const motif = `<g transform="translate(11 11) scale(0.78)">${art.map(s => shapeToSvgMarkup(s, palette)).join('')}</g>`;
  return wrapSvg(`${frame}${motif}`);
}

export function renderDestinySealSvg(sealId) {
  const palette = TAROT_PALETTES.destiny;
  const art = SEAL_ART[sealId] || FALLBACK_GLYPH;
  const frame = ENGRAVING_FRAME_SHAPES.map(s => shapeToSvgMarkup(s, palette)).join('');
  const motif = `<g transform="translate(11 11) scale(0.78)">${art.map(s => shapeToSvgMarkup(s, palette)).join('')}</g>`;
  return wrapSvg(`${frame}${motif}`);
}

function drawShapesCanvas(ctx, shapes, palette, originX, originY, size) {
  const scale = size / 100;
  const px = x => originX + x * scale;
  const py = y => originY + y * scale;
  const rad = deg => (deg * Math.PI) / 180;

  for (const shape of shapes) {
    const type = shape[0];
    const opts = (shape[shape.length - 1] && typeof shape[shape.length - 1] === 'object' && !Array.isArray(shape[shape.length - 1]))
      ? shape[shape.length - 1]
      : {};
    const roleIdx = Object.keys(opts).length > 0 ? shape.length - 2 : shape.length - 1;
    const paint = resolveRolePaint(palette, shape[roleIdx], opts.width || 2.6);

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = paint.width * scale;
    if (typeof ctx.setLineDash === 'function') {
      ctx.setLineDash(opts.dashed ? opts.dashed.map(d => d * scale) : []);
    }

    ctx.beginPath();
    if (type === 'c') {
      ctx.arc(px(shape[1]), py(shape[2]), shape[3] * scale, 0, Math.PI * 2);
    } else if (type === 'e') {
      ctx.ellipse(px(shape[1]), py(shape[2]), shape[3] * scale, shape[4] * scale, 0, 0, Math.PI * 2);
    } else if (type === 'l') {
      ctx.moveTo(px(shape[1]), py(shape[2]));
      ctx.lineTo(px(shape[3]), py(shape[4]));
    } else if (type === 'r') {
      ctx.rect(px(shape[1]), py(shape[2]), shape[3] * scale, shape[4] * scale);
    } else if (type === 'q') {
      ctx.moveTo(px(shape[1]), py(shape[2]));
      ctx.quadraticCurveTo(px(shape[3]), py(shape[4]), px(shape[5]), py(shape[6]));
    } else if (type === 'a') {
      ctx.arc(px(shape[1]), py(shape[2]), shape[3] * scale, rad(shape[4]), rad(shape[5]), false);
    } else if (type === 'g') {
      const pts = shape[1];
      if (pts.length > 0) {
        ctx.moveTo(px(pts[0][0]), py(pts[0][1]));
        for (let i = 1; i < pts.length; i++) ctx.lineTo(px(pts[i][0]), py(pts[i][1]));
        if (shape[2]) ctx.closePath();
      }
    }

    if (paint.fill !== 'none') {
      ctx.fillStyle = paint.fill;
      ctx.fill();
    }
    if (paint.stroke !== 'none') {
      ctx.strokeStyle = paint.stroke;
      ctx.stroke();
    }
    ctx.restore();
  }
}

export function drawOmenPairCanvas(ctx, emojis = [], cx, cy, r) {
  const palette = TAROT_PALETTES.omen;
  const size = r * 2;
  const ox = cx - r;
  const oy = cy - r;

  drawShapesCanvas(ctx, ENGRAVING_FRAME_SHAPES, palette, ox, oy, size);
  drawShapesCanvas(
    ctx,
    [
      ['l', 50, 22, 50, 42, 'accent', { width: 1.4, dashed: [2, 2.5] }],
      ['l', 50, 58, 50, 78, 'accent', { width: 1.4, dashed: [2, 2.5] }],
      ['g', [[50, 45], [52, 48.5], [55.5, 50], [52, 51.5], [50, 55], [48, 51.5], [44.5, 50], [48, 48.5]], true, 'accentFill']
    ],
    palette,
    ox,
    oy,
    size
  );

  const first = REALM_GLYPHS[emojis[0]] || FALLBACK_GLYPH;
  const second = REALM_GLYPHS[emojis[1]] || FALLBACK_GLYPH;
  drawShapesCanvas(ctx, first, palette, ox + size * 0.08, oy + size * 0.26, size * 0.44);
  drawShapesCanvas(ctx, second, palette, ox + size * 0.48, oy + size * 0.26, size * 0.44);
}

export function drawWitchCardCanvas(ctx, bridgeId, cx, cy, r) {
  const palette = TAROT_PALETTES.witch;
  const size = r * 2;
  const ox = cx - r;
  const oy = cy - r;
  drawShapesCanvas(ctx, ENGRAVING_FRAME_SHAPES, palette, ox, oy, size);
  drawShapesCanvas(ctx, WITCH_ART[bridgeId] || FALLBACK_GLYPH, palette, ox + size * 0.11, oy + size * 0.11, size * 0.78);
}

export function drawDestinySealCanvas(ctx, sealId, cx, cy, r) {
  const palette = TAROT_PALETTES.destiny;
  const size = r * 2;
  const ox = cx - r;
  const oy = cy - r;
  drawShapesCanvas(ctx, ENGRAVING_FRAME_SHAPES, palette, ox, oy, size);
  drawShapesCanvas(ctx, SEAL_ART[sealId] || FALLBACK_GLYPH, palette, ox + size * 0.11, oy + size * 0.11, size * 0.78);
}
