#!/usr/bin/env node
/**
 * Tallgarden — Auditor de Sprites (Zero dependências externas)
 *
 * Compara as entidades reais definidas em `games/tallgarden/js/data.js`
 * com o manifesto `games/tallgarden/assets/atlas.json` e imprime um relatório
 * em Markdown com cobertura, dimensões recomendadas, variações pendentes e
 * prompts padronizados para expansão futura.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as dataMod from '../../games/tallgarden/js/data.js';
import { normalizeAtlasManifest } from '../../games/tallgarden/js/sprites.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '../..');
const DEFAULT_ATLAS_JSON = path.join(ROOT, 'games/tallgarden/assets/atlas.json');

export function buildBasePrompt(spec) {
  return (
    `1-bit pixel art miniature of ${spec.label} (${spec.category}), strict #000000 and #FFFFFF only, ` +
    `clean high-contrast line art, zero gray, zero noisy dithering, solid 2px black outer silhouette border, ` +
    `transparent background, ${spec.recommendedSize}px, tabletop RPG token style`
  );
}

/**
 * Extrai de forma determinística todas as chaves de sprite esperadas a partir de `data.js`
 * mais os sprites estruturais/efeitos do renderizador.
 */
export function collectExpectedSpritesFromData(data = dataMod) {
  const map = new Map();
  const register = (key, info) => {
    if (!key) return;
    if (!map.has(key)) {
      map.set(key, {
        key,
        category: info.category,
        label: info.label,
        recommendedSize: info.recommendedSize || '20x20',
        expectedFrames: info.expectedFrames || 1,
        needsBrokenVariant: Boolean(info.needsBrokenVariant),
        intentionalProcedural: Boolean(info.intentionalProcedural)
      });
    } else if (info.needsBrokenVariant) {
      map.get(key).needsBrokenVariant = true;
    }
  };

  // 1. Heróis jogáveis
  for (const role of Object.values(data.ROLES || {})) {
    register(role.sprite, {
      category: 'hero',
      label: `Herói ${role.name}`,
      recommendedSize: '20x20',
      expectedFrames: 2
    });
  }

  // 2. Arquétipos de NPC
  for (const npc of data.NPC_ARCHETYPES || []) {
    register(npc.sprite, {
      category: 'npc',
      label: `NPC ${npc.label}`,
      recommendedSize: '20x20',
      expectedFrames: 2
    });
  }

  // 3. Elementos-chave do Ato III
  for (const ke of data.KEY_ELEMENTS || []) {
    register(ke.sprite, {
      category: ke.kind === 'npc' ? 'npc' : 'prop',
      label: ke.name,
      recommendedSize: ke.kind === 'npc' ? '20x20' : '24x24',
      expectedFrames: ke.kind === 'npc' ? 2 : 1,
      needsBrokenVariant: Boolean(ke.tags?.includes('fragil'))
    });
  }

  // 4. Objetos, luzes e saídas dos 3 biomas
  for (const biome of Object.values(data.BIOMES || {})) {
    register(biome.lightSprite, {
      category: `light:${biome.id}`,
      label: biome.lightName,
      recommendedSize: '20x20',
      expectedFrames: 2
    });
    register(biome.exitSprite, {
      category: `exit:${biome.id}`,
      label: biome.exitName,
      recommendedSize: '28x32',
      expectedFrames: 1
    });
    for (const prop of biome.props || []) {
      register(prop.sprite, {
        category: `prop:${biome.id}`,
        label: prop.name,
        recommendedSize: '26x26',
        expectedFrames: 1,
        needsBrokenVariant: Boolean(prop.tags?.includes('fragil'))
      });
    }
  }

  // 5. Destroços, efeitos e ícones de HUD no palco
  register('prop_quebrado', {
    category: 'prop:broken',
    label: 'Destroços de Mobília Quebrada',
    recommendedSize: '26x22',
    expectedFrames: 1
  });
  register('fx_fogo', { category: 'fx', label: 'Chamas Ativas', recommendedSize: '18x18', expectedFrames: 2 });
  register('fx_fumaca', { category: 'fx', label: 'Nuvem de Fumaça', recommendedSize: '18x18', expectedFrames: 1 });
  register('fx_poca', { category: 'fx', label: 'Poça Escorregadia', recommendedSize: '18x18', expectedFrames: 1 });
  register('icon_alerta', { category: 'icon', label: 'Ícone Hostil (!)', recommendedSize: '18x18', expectedFrames: 1 });
  register('icon_oculto', { category: 'icon', label: 'Ícone Oculto (?)', recommendedSize: '18x18', expectedFrames: 1 });
  register('icon_fala', { category: 'icon', label: 'Ícone Informante (...)', recommendedSize: '18x18', expectedFrames: 1 });
  register('icon_tabu', { category: 'icon', label: 'Ícone Tabu (X)', recommendedSize: '18x18', expectedFrames: 1 });

  // 6. Pisos e paredes modulares (mantidos intencionalmente em fallback procedural 80/20 limpo)
  for (const biomeId of data.BIOME_IDS || ['interior', 'cais', 'ruinas']) {
    register(`tile_floor_${biomeId}`, {
      category: `tile:${biomeId}`,
      label: `Piso Isométrico (${biomeId}) — Regra 80/20`,
      recommendedSize: '40x20',
      expectedFrames: 2,
      intentionalProcedural: true
    });
    register(`tile_wall_${biomeId}`, {
      category: `tile:${biomeId}`,
      label: `Parede Isométrica (${biomeId})`,
      recommendedSize: '40x42',
      expectedFrames: 1,
      intentionalProcedural: true
    });
  }

  return Array.from(map.values());
}

/**
 * Audita a lista esperada contra um manifesto normalizado.
 */
export function auditSpriteAtlas(expectedList, rawManifest) {
  const manifest = normalizeAtlasManifest(rawManifest);
  const covered = [];
  const fallback = [];
  const pendingVariations = [];

  for (const spec of expectedList) {
    const entry = manifest.sprites[spec.key];
    if (entry) {
      const missingNotes = [];
      if (entry.frames < spec.expectedFrames) {
        missingNotes.push(`2º frame (${entry.frames}/${spec.expectedFrames})`);
      }
      const dedicatedBrokenKey = `${spec.key}_quebrado`;
      if (spec.needsBrokenVariant && !manifest.sprites[dedicatedBrokenKey]) {
        missingNotes.push(`variação específica \`${dedicatedBrokenKey}\` (usa \`prop_quebrado\`)`);
      }
      if (missingNotes.length > 0) {
        pendingVariations.push({
          key: spec.key,
          label: spec.label,
          notes: missingNotes,
          prompt: buildBasePrompt({
            ...spec,
            label: `${spec.label} (quebrado / 2º frame)`
          })
        });
      }
      covered.push({
        ...spec,
        actualSize: `${entry.w}x${entry.h}`,
        actualFrames: entry.frames,
        anchor: `(${entry.anchorX}, ${entry.anchorY})`,
        source: entry.source,
        pendingNotes: missingNotes
      });
    } else {
      fallback.push({
        ...spec,
        prompt: buildBasePrompt(spec)
      });
    }
  }

  const interactiveSpecs = expectedList.filter(s => !s.intentionalProcedural);
  const interactiveCovered = covered.filter(s => !s.intentionalProcedural);

  return {
    totalExpected: expectedList.length,
    interactiveExpected: interactiveSpecs.length,
    interactiveCovered: interactiveCovered.length,
    covered,
    fallback,
    pendingVariations
  };
}

export function formatAuditMarkdown(report) {
  const lines = [];
  lines.push('### Relatório de Auditoria do Sprite Atlas (`audit-sprites.mjs`)');
  lines.push('');
  lines.push(
    `- **Peças interativas/entidades cobertas pelo Atlas CC0:** **${report.interactiveCovered}/${report.interactiveExpected}**`
  );
  lines.push(
    `- **Tiles arquiteturais em fallback procedural 80/20 limpo:** **${report.fallback.length}** (evita ruído de dithering no piso)`
  );
  lines.push(`- **Variações específicas opcionais pendentes:** **${report.pendingVariations.length}**`);
  lines.push('');

  lines.push('#### 1. Chaves Cobertas em `atlas.json`');
  lines.push('| Chave | Categoria | Tamanho | Frames | Âncora | Fonte | Variações Opcionais |');
  lines.push('| :--- | :--- | :---: | :---: | :---: | :--- | :--- |');
  for (const item of report.covered) {
    const notes = item.pendingNotes.length > 0 ? item.pendingNotes.join('; ') : 'Completa';
    lines.push(
      `| \`${item.key}\` | ${item.category} | \`${item.actualSize}\` | ${item.actualFrames} | \`${item.anchor}\` | \`${item.source}\` | ${notes} |`
    );
  }
  lines.push('');

  lines.push('#### 2. Chaves em Fallback Procedural Limpo');
  lines.push('| Chave | Papel | Dimensão Recomendada | Status | Prompt Base Padronizado (1-Bit Noir) |');
  lines.push('| :--- | :--- | :---: | :--- | :--- |');
  for (const item of report.fallback) {
    const status = item.intentionalProcedural ? 'Procedural 80/20 (Intencional)' : 'Fallback ativo';
    lines.push(
      `| \`${item.key}\` | ${item.label} | \`${item.recommendedSize}\` | ${status} | \`${item.prompt}\` |`
    );
  }

  if (report.pendingVariations.length > 0) {
    lines.push('');
    lines.push('#### 3. Prompts para Variações Específicas Futuras (`_quebrado` / 2º Frame)');
    for (const pv of report.pendingVariations) {
      lines.push(`- **\`${pv.key}\`** (${pv.notes.join(', ')}): \`${pv.prompt}\``);
    }
  }

  return lines.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  let rawManifest = { version: 1, image: './atlas.png', sprites: {} };
  if (fs.existsSync(DEFAULT_ATLAS_JSON)) {
    rawManifest = JSON.parse(fs.readFileSync(DEFAULT_ATLAS_JSON, 'utf8'));
  }
  const expected = collectExpectedSpritesFromData(dataMod);
  const report = auditSpriteAtlas(expected, rawManifest);
  console.log(formatAuditMarkdown(report));
}
