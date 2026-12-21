#!/usr/bin/env node
/**
 * Tallgarden — Auditor de Sprites & Motor de Kanban de Coerência Procedural
 * (100% ESM universal: roda tanto no Node CLI/testes quanto diretamente no navegador pelo atlas-studio.html!)
 */

import * as dataMod from '../../games/tallgarden/js/data.js';
import { normalizeAtlasManifest } from '../../games/tallgarden/js/sprites.js';

export const PLACEMENT_LABELS = Object.freeze({
  wall: 'Encostado na parede',
  water_edge: 'Borda da água / píer',
  center: 'Centro do salão',
  near_table: 'Agrupado perto de mesa/balcão',
  any: 'Livre no piso transitável'
});

export const SPATIAL_COHERENCE_RULES = Object.freeze([
  {
    id: 'wall_anchoring',
    title: 'Ancoragem em Parede (Lareira, Tocha, Porta, Balcão, Cofre)',
    biome: 'interior / ruinas',
    status: 'active',
    detail: 'procgen.js posiciona fontes fixas de fogo, portas e móveis pesados adjacentes a tiles de parede.'
  },
  {
    id: 'water_anchoring',
    title: 'Ancoragem Marítima no Cais (Barco, Poste, Balde, Redes, Corda)',
    biome: 'cais',
    status: 'active',
    detail: 'Saída de barco e objetos portuários nascem junto à borda de água (tiles water).'
  },
  {
    id: 'furniture_clusters',
    title: 'Agrupamento Social (Mesas → Cadeiras e Jarros)',
    biome: 'interior',
    status: 'active',
    detail: 'Mesas e balcões são posicionados primeiro para que cadeiras e jarros ocupem tiles adjacentes.'
  },
  {
    id: 'bfs_connectivity',
    title: 'Garantia de Rota Livre (BFS 100%)',
    biome: 'todos',
    status: 'active',
    detail: 'Todos os spawns de heróis têm caminho validado até a saída, segredos e elemento-chave do Ato III.'
  },
  {
    id: 'tag_visual_distinctness',
    title: 'Distinção Visual Líquido vs. Álcool & Saída Aberta vs. Trancada',
    biome: 'todos',
    status: 'needs_p0_sprites',
    detail: 'Depende dos cards P0 do Kanban para que água/cura não reutilizem o sprite de barril explosivo.'
  }
]);

export function buildBasePrompt(spec) {
  return (
    `1-bit pixel art miniature of ${spec.label} (${spec.category}), strict #000000 and #FFFFFF only, ` +
    `clean high-contrast line art, zero gray, zero noisy dithering, solid 2px black outer silhouette border, ` +
    `transparent background, ${spec.recommendedSize}px, tabletop RPG token style`
  );
}

/**
 * Extrai todas as chaves esperadas para cenários procedurais coerentes:
 * - Peças titulares de cada objeto em data.js e procgen.js (incluindo quem hoje usa fallbackSprite)
 * - Variações de estado (_aberta para saídas/cofres, _quebrado para objetos frágeis principais)
 * - Elenco (4 heróis, 6 NPCs + líder infiltrado), efeitos e ícones
 * - Pisos/paredes modulares 80/20 (intencionalmente procedurais)
 */
export function collectExpectedSpritesFromData(data = dataMod) {
  const map = new Map();
  const register = (key, info) => {
    if (!key) return;
    if (!map.has(key)) {
      const [rw, rh] = String(info.recommendedSize || '22x24').split('x').map(Number);
      map.set(key, {
        key,
        category: info.category || 'prop',
        biomeGroup: info.biomeGroup || 'sistemico',
        biomeFloor: info.biomeFloor || 'interior',
        priority: info.priority || 'P1',
        label: info.label || key,
        tags: Array.isArray(info.tags) ? [...info.tags] : [],
        placement: info.placement || 'any',
        placementLabel: PLACEMENT_LABELS[info.placement || 'any'] || PLACEMENT_LABELS.any,
        borrowedFrom: info.borrowedFrom || null,
        whyItMatters: info.whyItMatters || 'Peça base para leitura imediata do cenário na TV.',
        recommendedSize: info.recommendedSize || '22x24',
        recommendedW: rw || 22,
        recommendedH: rh || 24,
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
      biomeGroup: 'elenco',
      biomeFloor: 'interior',
      priority: 'P0',
      label: `Herói ${role.name}`,
      tags: role.equipTags || [],
      recommendedSize: '20x20',
      expectedFrames: 2,
      whyItMatters: `Miniatura principal do assento ${role.name} com 2 frames idle.`
    });
  }

  // 2. Arquétipos de NPC
  for (const npc of data.NPC_ARCHETYPES || []) {
    register(npc.sprite, {
      category: 'npc',
      biomeGroup: 'elenco',
      biomeFloor: 'interior',
      priority: 'P0',
      label: `NPC ${npc.label}`,
      recommendedSize: '20x20',
      expectedFrames: 2,
      whyItMatters: `Silhueta distinta do arquétipo ${npc.label} para leitura social/combate.`
    });
  }

  // 3. Elementos-chave do Ato III (Clímax)
  for (const ke of data.KEY_ELEMENTS || []) {
    register(ke.sprite, {
      category: ke.kind === 'npc' ? 'npc:ato3' : 'prop:ato3',
      biomeGroup: 'ato3',
      biomeFloor: 'ruinas',
      priority: 'P1',
      label: `${ke.name} (Elemento-Chave Ato III)`,
      tags: ke.tags || [],
      placement: ke.placement || 'center',
      borrowedFrom: ke.fallbackSprite || null,
      recommendedSize: ke.kind === 'npc' ? '20x20' : '22x22',
      expectedFrames: ke.kind === 'npc' ? 2 : 1,
      needsBrokenVariant: Boolean(ke.tags?.includes('fragil')),
      whyItMatters: `Objetivo central do Ato III — precisa destacar-se visualmente de baús comuns (${ke.fallbackSprite || 'único'}).`
    });
  }

  // 4. Objetos, luzes e saídas dos 3 biomas
  for (const biome of Object.values(data.BIOMES || {})) {
    register(biome.lightSprite, {
      category: `light:${biome.id}`,
      biomeGroup: biome.id,
      biomeFloor: biome.id,
      priority: 'P0',
      label: biome.lightName,
      tags: biome.id === 'cais' ? ['luz', 'fragil'] : ['luz', 'fogo'],
      placement: biome.lightPlacement || 'wall',
      recommendedSize: '20x20',
      expectedFrames: 2,
      whyItMatters: `Fonte primária de iluminação do bioma ${biome.label} ancorada em ${PLACEMENT_LABELS[biome.lightPlacement || 'wall'].toLowerCase()}.`
    });

    register(biome.exitSprite, {
      category: `exit:${biome.id}`,
      biomeGroup: biome.id,
      biomeFloor: biome.id,
      priority: 'P0',
      label: `${biome.exitName} (Saída)`,
      tags: ['saida', 'trancada'],
      placement: biome.exitPlacement || 'wall',
      recommendedSize: '26x32',
      expectedFrames: 1,
      whyItMatters: `Ponto de fuga obrigatório validado via BFS no bioma ${biome.label}.`
    });

    // Variação visual de saída destrancada/aberta
    register(`${biome.exitSprite}_aberta`, {
      category: `state:${biome.id}`,
      biomeGroup: biome.id,
      biomeFloor: biome.id,
      priority: 'P0',
      label: `${biome.exitName} (Destrancada / Aberta)`,
      tags: ['saida'],
      placement: biome.exitPlacement || 'wall',
      borrowedFrom: biome.exitSprite,
      recommendedSize: '26x32',
      expectedFrames: 1,
      whyItMatters: 'Permite ver na TV imediatamente quando a saída foi destrancada sem ler texto.'
    });

    for (const prop of biome.props || []) {
      const isLiquidBorrowingBarrel =
        prop.tags?.includes('liquido') && prop.fallbackSprite === 'prop_barril';
      const priority = isLiquidBorrowingBarrel ? 'P0' : 'P1';
      const why = isLiquidBorrowingBarrel
        ? 'CRÍTICO: diferencia [LIQUIDO] (apaga fogo) de barril de [ALCOOL] explosivo na TV!'
        : prop.fallbackSprite
          ? `Dá identidade própria a "${prop.name}" em ${biome.label} (hoje empresta ${prop.fallbackSprite}).`
          : `Mobília estrutural de ${biome.label} (${PLACEMENT_LABELS[prop.placement || 'any'].toLowerCase()}).`;

      register(prop.sprite, {
        category: `prop:${biome.id}`,
        biomeGroup: biome.id,
        biomeFloor: biome.id,
        priority,
        label: prop.name,
        tags: prop.tags || [],
        placement: prop.placement || 'any',
        borrowedFrom: prop.fallbackSprite || null,
        recommendedSize: '24x26',
        expectedFrames: 1,
        needsBrokenVariant: Boolean(prop.tags?.includes('fragil')),
        whyItMatters: why
      });
    }
  }

  // Item bônus de continuidade (worldMemory: informante_ajudado)
  register('prop_frasco', {
    category: 'prop:bonus',
    biomeGroup: 'ato3',
    biomeFloor: 'interior',
    priority: 'P0',
    label: 'Frasco do Informante (Recompensa worldMemory)',
    tags: ['liquido', 'cura', 'arremessavel'],
    placement: 'any',
    borrowedFrom: 'prop_barril',
    recommendedSize: '18x20',
    expectedFrames: 1,
    whyItMatters: 'Item de cura gerado quando o grupo ajuda um informante — não deve parecer um barril.'
  });

  // 5. Destroços gerais e variações _quebrado específicas
  register('prop_quebrado', {
    category: 'prop:broken',
    biomeGroup: 'sistemico',
    biomeFloor: 'interior',
    priority: 'P0',
    label: 'Destroços Gerais (Fallback Quebrado)',
    tags: ['quebrado'],
    recommendedSize: '26x22',
    expectedFrames: 1,
    whyItMatters: 'Sprite universal de mobília destruída que libera passagem no grid.'
  });

  const specificBrokenTargets = [
    { base: 'prop_barril', biome: 'interior', label: 'Barril Estilhaçado (Poça de Rum)' },
    { base: 'prop_caixote', biome: 'cais', label: 'Caixote Despedaçado' },
    { base: 'prop_tonel', biome: 'cais', label: 'Tonéis Rompidos' },
    { base: 'prop_estatua', biome: 'ruinas', label: 'Estátua Derrubada (Pedras)' }
  ];
  for (const br of specificBrokenTargets) {
    register(`${br.base}_quebrado`, {
      category: `state:${br.biome}`,
      biomeGroup: br.biome,
      biomeFloor: br.biome,
      priority: 'P2',
      label: br.label,
      tags: ['quebrado'],
      borrowedFrom: 'prop_quebrado',
      recommendedSize: '26x22',
      expectedFrames: 1,
      whyItMatters: `Mantém coerência material ao quebrar (${br.biome}) em vez de virar mesa quebrada.`
    });
  }

  // 6. Efeitos sistêmicos e ícones de HUD no palco
  register('fx_fogo', { category: 'fx', biomeGroup: 'sistemico', priority: 'P0', label: 'Chamas Ativas', tags: ['fogo'], recommendedSize: '18x18', expectedFrames: 2 });
  register('fx_fumaca', { category: 'fx', biomeGroup: 'sistemico', priority: 'P1', label: 'Nuvem de Fumaça', recommendedSize: '18x18', expectedFrames: 1 });
  register('fx_poca', { category: 'fx', biomeGroup: 'sistemico', priority: 'P0', label: 'Poça Escorregadia', tags: ['escorregadio'], recommendedSize: '18x18', expectedFrames: 1 });
  register('icon_alerta', { category: 'icon', biomeGroup: 'sistemico', priority: 'P0', label: 'Ícone Hostil (!)', tags: ['hostil'], recommendedSize: '18x18', expectedFrames: 1 });
  register('icon_oculto', { category: 'icon', biomeGroup: 'sistemico', priority: 'P0', label: 'Ícone Oculto (?)', tags: ['oculto'], recommendedSize: '18x18', expectedFrames: 1 });
  register('icon_fala', { category: 'icon', biomeGroup: 'sistemico', priority: 'P1', label: 'Ícone Informante (...)', tags: ['informante'], recommendedSize: '18x18', expectedFrames: 1 });
  register('icon_tabu', { category: 'icon', biomeGroup: 'sistemico', priority: 'P0', label: 'Ícone Tabu (X)', recommendedSize: '18x18', expectedFrames: 1 });

  // 7. Pisos e paredes modulares (mantidos intencionalmente em fallback procedural 80/20 limpo)
  for (const biomeId of data.BIOME_IDS || ['interior', 'cais', 'ruinas']) {
    register(`tile_floor_${biomeId}`, {
      category: `tile:${biomeId}`,
      biomeGroup: biomeId,
      biomeFloor: biomeId,
      label: `Piso Isométrico (${biomeId}) — Regra 80/20`,
      recommendedSize: '40x20',
      expectedFrames: 2,
      intentionalProcedural: true
    });
    register(`tile_wall_${biomeId}`, {
      category: `tile:${biomeId}`,
      biomeGroup: biomeId,
      biomeFloor: biomeId,
      label: `Parede Isométrica (${biomeId})`,
      recommendedSize: '40x42',
      expectedFrames: 1,
      intentionalProcedural: true
    });
  }

  return Array.from(map.values());
}

/**
 * Constrói o quadro Kanban completo para o Atlas Studio e para relatórios de prontidão procedural.
 */
export function buildProceduralKanban(expectedList, rawManifest, activeEditKey = null) {
  const manifest = normalizeAtlasManifest(rawManifest);
  const columns = {
    todoP0: [],
    todoP1P2: [],
    inProgress: [],
    done: []
  };

  const groupsMeta = {
    interior: { id: 'interior', label: 'Interior (Taverna)', done: 0, total: 0, p0Left: 0 },
    cais: { id: 'cais', label: 'Cais (Docas)', done: 0, total: 0, p0Left: 0 },
    ruinas: { id: 'ruinas', label: 'Ruínas (Farol)', done: 0, total: 0, p0Left: 0 },
    ato3: { id: 'ato3', label: 'Ato III & Memória', done: 0, total: 0, p0Left: 0 },
    elenco: { id: 'elenco', label: 'Elenco (Heróis/NPCs)', done: 0, total: 0, p0Left: 0 },
    sistemico: { id: 'sistemico', label: 'Efeitos & Ícones', done: 0, total: 0, p0Left: 0 }
  };

  let overallDone = 0;
  let overallTotal = 0;

  for (const spec of expectedList) {
    if (spec.intentionalProcedural) continue;

    const atlasEntry = manifest.sprites[spec.key] || null;
    const isCovered = Boolean(atlasEntry);
    const grp = groupsMeta[spec.biomeGroup] || groupsMeta.sistemico;

    overallTotal += 1;
    grp.total += 1;
    if (isCovered) {
      overallDone += 1;
      grp.done += 1;
    } else if (spec.priority === 'P0') {
      grp.p0Left += 1;
    }

    const card = {
      ...spec,
      isCovered,
      atlasEntry,
      prompt: buildBasePrompt(spec)
    };

    if (activeEditKey && spec.key === activeEditKey) {
      columns.inProgress.push(card);
    } else if (isCovered) {
      columns.done.push(card);
    } else if (spec.priority === 'P0') {
      columns.todoP0.push(card);
    } else {
      columns.todoP1P2.push(card);
    }
  }

  for (const g of Object.values(groupsMeta)) {
    g.pct = g.total > 0 ? Math.round((g.done / g.total) * 100) : 100;
  }

  const p0RemainingTotal = Object.values(groupsMeta).reduce((acc, g) => acc + g.p0Left, 0);
  const rules = SPATIAL_COHERENCE_RULES.map(r => ({
    ...r,
    status: r.id === 'tag_visual_distinctness' && p0RemainingTotal === 0 ? 'active' : r.status
  }));

  return {
    overall: {
      done: overallDone,
      total: overallTotal,
      pct: overallTotal > 0 ? Math.round((overallDone / overallTotal) * 100) : 100,
      p0Remaining: p0RemainingTotal
    },
    groups: groupsMeta,
    columns,
    spatialRules: rules
  };
}

/**
 * Audita a lista esperada contra um manifesto normalizado.
 */
export function auditSpriteAtlas(expectedList, rawManifest) {
  const manifest = normalizeAtlasManifest(rawManifest);
  const covered = [];
  const fallback = [];
  const borrowed = [];

  for (const spec of expectedList) {
    const entry = manifest.sprites[spec.key];
    if (entry) {
      covered.push({
        ...spec,
        actualSize: `${entry.w}x${entry.h}`,
        actualFrames: entry.frames,
        anchor: `(${entry.anchorX}, ${entry.anchorY})`,
        source: entry.source
      });
    } else if (spec.borrowedFrom && manifest.sprites[spec.borrowedFrom]) {
      borrowed.push({
        ...spec,
        prompt: buildBasePrompt(spec)
      });
    } else {
      fallback.push({
        ...spec,
        prompt: buildBasePrompt(spec)
      });
    }
  }

  const interactiveSpecs = expectedList.filter(s => !s.intentionalProcedural);
  const kanban = buildProceduralKanban(expectedList, rawManifest);

  return {
    totalExpected: expectedList.length,
    interactiveExpected: interactiveSpecs.length,
    interactiveCovered: covered.filter(s => !s.intentionalProcedural).length,
    borrowedCount: borrowed.length,
    covered,
    borrowed,
    fallback,
    kanban
  };
}

export function formatAuditMarkdown(report) {
  const lines = [];
  lines.push('### Relatório de Auditoria & Kanban Procedural (`audit-sprites.mjs`)');
  lines.push('');
  lines.push(
    `- **Sprites dedicados prontos no ` + '`atlas.json`' + `:** **${report.interactiveCovered}/${report.interactiveExpected}** (${report.kanban.overall.pct}%)`
  );
  lines.push(
    `- **Peças usando sprite emprestado (backlog do Kanban no Atlas Studio):** **${report.borrowedCount}** (${report.kanban.overall.p0Remaining} P0 de clareza de tags)`
  );
  lines.push(
    `- **Tiles arquiteturais em fallback procedural 80/20 limpo:** **${report.fallback.filter(f => f.intentionalProcedural).length}**`
  );
  lines.push('');

  lines.push('#### 1. Prontidão por Bioma / Camada Procedural');
  lines.push('| Camada | Prontos | Total | % | Pendências P0 |');
  lines.push('| :--- | :---: | :---: | :---: | :---: |');
  for (const g of Object.values(report.kanban.groups)) {
    lines.push(`| **${g.label}** | ${g.done} | ${g.total} | ${g.pct}% | ${g.p0Left} |`);
  }
  lines.push('');

  lines.push('#### 2. Backlog do Kanban — O que falta criar para máxima coerência procedural');
  lines.push('| Prioridade | Chave Alvo | Objeto / Estado | Bioma | Hoje Usa | Por que importa na TV |');
  lines.push('| :---: | :--- | :--- | :---: | :--- | :--- |');
  const pendingCards = [...report.kanban.columns.todoP0, ...report.kanban.columns.todoP1P2];
  if (pendingCards.length === 0) {
    lines.push('| ✓ | — | Todos os sprites dedicados concluídos! | — | — | 100% único |');
  } else {
    for (const c of pendingCards) {
      lines.push(
        `| **${c.priority}** | \`${c.key}\` | ${c.label} | \`${c.biomeGroup}\` | \`${c.borrowedFrom || 'procedural'}\` | ${c.whyItMatters} |`
      );
    }
  }
  lines.push('');

  lines.push('#### 3. Chaves Já Prontas em `atlas.json`');
  lines.push('| Chave | Categoria | Tamanho | Frames | Âncora | Fonte |');
  lines.push('| :--- | :--- | :---: | :---: | :---: | :--- |');
  for (const item of report.covered) {
    lines.push(
      `| \`${item.key}\` | ${item.category} | \`${item.actualSize}\` | ${item.actualFrames} | \`${item.anchor}\` | \`${item.source}\` |`
    );
  }

  return lines.join('\n');
}

// Execução via CLI no Node (sem quebrar importação direta no navegador!)
const isNodeCli =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());

if (isNodeCli) {
  Promise.all([import('node:fs'), import('node:path'), import('node:url')]).then(([fsMod, pathMod, urlMod]) => {
    const fs = fsMod.default || fsMod;
    const path = pathMod.default || pathMod;
    const here = path.dirname(urlMod.fileURLToPath(import.meta.url));
    const atlasPath = path.resolve(here, '../../games/tallgarden/assets/atlas.json');
    let rawManifest = { version: 1, image: './atlas.png', sprites: {} };
    if (fs.existsSync(atlasPath)) {
      rawManifest = JSON.parse(fs.readFileSync(atlasPath, 'utf8'));
    }
    const expected = collectExpectedSpritesFromData(dataMod);
    const report = auditSpriteAtlas(expected, rawManifest);
    console.log(formatAuditMarkdown(report));
  });
}
