#!/usr/bin/env node
/**
 * Simulador de partidas — "Era Uma Vez... o Caos"
 * 
 * Uso:
 *   node scripts/simulate-match.mjs [--matches N] [--seed N] [--json] [--csv] [--quiet]
 * 
 * Exemplos:
 *   node scripts/simulate-match.mjs --matches 100 --seed 42 --json > sim-results.json
 *   node scripts/simulate-match.mjs --matches 500 --csv > sim-results.csv
 *   npm run simulate -- --matches 1000
 */

import { StoryState, CLIMAX_CHAPTER } from '../games/masmorra-do-caos/game-state.js';
import { getPlaceById, PLACES, INTRUDERS, NIGHT_GOALS } from '../games/masmorra-do-caos/js/world-data.js';
import { createDirectorState } from '../games/masmorra-do-caos/js/story-director.js';

function parseArgs() {
  const args = process.argv.slice(2);
  const opts = { matches: 100, seed: null, json: false, csv: false, quiet: false };
  
  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case '--matches':
      case '-m':
        opts.matches = parseInt(args[++i], 10) || 100;
        break;
      case '--seed':
      case '-s':
        opts.seed = parseInt(args[++i], 10) || null;
        break;
      case '--json':
      case '-j':
        opts.json = true;
        break;
      case '--csv':
      case '-c':
        opts.csv = true;
        break;
      case '--quiet':
      case '-q':
        opts.quiet = true;
        break;
      case '--help':
      case '-h':
        printHelp();
        process.exit(0);
    }
  }
  return opts;
}

function printHelp() {
  console.log(`
Simulador de partidas — "Era Uma Vez... o Caos"

Uso:
  node scripts/simulate-match.mjs [opções]

Opções:
  -m, --matches N     Número de partidas para simular (padrão: 100)
  -s, --seed N        Seed base para RNG determinístico (padrão: aleatório)
  -j, --json          Saída JSON (padrão: stdout)
  -c, --csv           Saída CSV (padrão: stdout)
  -q, --quiet         Suprime logs de progresso
  -h, --help          Mostra esta ajuda

Exemplos:
  node scripts/simulate-match.mjs --matches 100 --seed 42 --json > sim-results.json
  node scripts/simulate-match.mjs --matches 500 --csv > sim-results.csv
  npm run simulate -- --matches 1000
`);
}

// Mulberry32 — RNG rápido e determinístico
function mulberry32(a) {
  return function() {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickRandom(list, rng) {
  if (!Array.isArray(list) || list.length === 0) return null;
  return list[Math.floor(rng() * list.length)] || list[0];
}

function simulateOne(baseSeed, matchIndex) {
  const seed = baseSeed !== null ? baseSeed + matchIndex * 1000 : Math.random() * 1e9;
  const rng = mulberry32(seed);
  
  const state = new StoryState(rng);
  
  // 4 bots (número ideal para testar todas as vibes)
  state.fillWithBots(4);
  state.startStory();
  state.skipIntro(); // pula direto pro capítulo 1
  
  const maxChapters = 12; // segurança contra loop infinito
  let earlyFinish = false;
  
  for (let ch = 1; ch <= maxChapters; ch++) {
    state.openChoices();
    
    // Bots escolhem aleatoriamente entre as 4 opções
    for (const p of state.players) {
      const opts = state.getOptionsForPlayer(p.id);
      if (opts.length === 0) continue;
      const pick = opts[Math.floor(rng() * opts.length)];
      state.submitChoice(p.id, pick.id);
    }
    
    state.beginReveal();
    while (state.phase === 'scene_reveal') {
      state.advanceReveal();
    }
    
    if (state.phase === 'chapter_end') {
      // Vota no primeiro destino disponível (ou __finish__ no clímax)
      const dest = state.nextDestinations[0]?.id || '__finish__';
      for (const p of state.players) {
        // No clímax, 30% chance de votar finish
        if (state.getSnapshot().isClimaxMoment && rng() < 0.3) {
          state.submitNextVote(p.id, '__finish__');
        } else {
          state.submitNextVote(p.id, dest);
        }
      }
      state.resolveNextVote();
      
      if (state.phase === 'chronicle') {
        earlyFinish = true;
        break;
      }
    }
  }
  
  // Coleta métricas
  const vibeCounts = { caos: 0, charme: 0, fuga: 0, drama: 0 };
  for (const p of state.players) {
    for (const [vibe, count] of Object.entries(p.vibeCounts || {})) {
      vibeCounts[vibe] = (vibeCounts[vibe] || 0) + count;
    }
  }
  
  const totalChoices = Object.values(vibeCounts).reduce((a, b) => a + b, 0);
  const vibeDist = {};
  for (const [vibe, count] of Object.entries(vibeCounts)) {
    vibeDist[vibe] = totalChoices > 0 ? (count / totalChoices * 100).toFixed(1) : 0;
  }
  
  return {
    seed,
    matchIndex,
    chapters: state.chapterNumber,
    earlyFinish,
    reachedClimax: state.chapterNumber >= CLIMAX_CHAPTER,
    route: state.routeNames.join(' → '),
    routeLength: state.routeNames.length,
    uniquePlaces: new Set(state.routeNames).size,
    vibeCounts,
    vibeDist,
    badges: state.players.map(p => p.badge).filter(Boolean),
    awards: state.awards.map(a => a.title),
    goalVerdict: state.goalVerdict ? 'chaos' : 'calm',
    storyTitle: state.storyTitle,
    nightGoal: state.nightGoal,
    players: state.players.map(p => ({
      name: p.name,
      styleId: p.styleId,
      vibeCounts: p.vibeCounts,
      badge: p.badge
    }))
  };
}

function printProgress(current, total, startTime) {
  if (current % 10 === 0 || current === total) {
    const elapsed = (Date.now() - startTime) / 1000;
    const rate = current / elapsed;
    const eta = (total - current) / rate;
    process.stderr.write(`\r[${current}/${total}] ${elapsed.toFixed(1)}s | ${rate.toFixed(1)}/s | ETA: ${eta.toFixed(1)}s`);
  }
}

function formatCSV(results) {
  if (results.length === 0) return '';
  
  const headers = [
    'matchIndex', 'seed', 'chapters', 'earlyFinish', 'reachedClimax',
    'route', 'routeLength', 'uniquePlaces',
    'vibe_caos', 'vibe_charme', 'vibe_fuga', 'vibe_drama',
    'badges', 'awards', 'goalVerdict', 'storyTitle', 'nightGoal'
  ];
  
  const rows = results.map(r => [
    r.matchIndex,
    r.seed,
    r.chapters,
    r.earlyFinish,
    r.reachedClimax,
    `"${r.route}"`,
    r.routeLength,
    r.uniquePlaces,
    r.vibeCounts.caos || 0,
    r.vibeCounts.charme || 0,
    r.vibeCounts.fuga || 0,
    r.vibeCounts.drama || 0,
    `"${r.badges.join(';')}"`,
    `"${r.awards.join(';')}"`,
    r.goalVerdict,
    `"${r.storyTitle.replace(/"/g, '""')}"`,
    `"${r.nightGoal.replace(/"/g, '""')}"`
  ].join(','));
  
  return [headers.join(','), ...rows].join('\n');
}

function printSummary(results) {
  const total = results.length;
  const avgChapters = results.reduce((s, r) => s + r.chapters, 0) / total;
  const climaxRate = results.filter(r => r.reachedClimax).length / total * 100;
  const earlyFinishRate = results.filter(r => r.earlyFinish).length / total * 100;
  
  const vibeTotals = { caos: 0, charme: 0, fuga: 0, drama: 0 };
  const badgeCounts = {};
  const awardCounts = {};
  const routeCounts = {};
  
  for (const r of results) {
    for (const [v, c] of Object.entries(r.vibeCounts)) vibeTotals[v] += c;
    for (const b of r.badges) badgeCounts[b] = (badgeCounts[b] || 0) + 1;
    for (const a of r.awards) awardCounts[a] = (awardCounts[a] || 0) + 1;
    routeCounts[r.route] = (routeCounts[r.route] || 0) + 1;
  }
  
  const totalChoices = Object.values(vibeTotals).reduce((a, b) => a + b, 0);
  
  console.log('\n\n📊 RESUMO DA SIMULAÇÃO');
  console.log('═'.repeat(50));
  console.log(`Partidas simuladas:     ${total}`);
  console.log(`Capítulos médios:       ${avgChapters.toFixed(1)}`);
  console.log(`Clímax alcançado:       ${climaxRate.toFixed(1)}%`);
  console.log(`Encerramento antecipado: ${earlyFinishRate.toFixed(1)}%`);
  console.log('');
  console.log('Distribuição de Vibes:');
  for (const [vibe, count] of Object.entries(vibeTotals)) {
    const pct = totalChoices > 0 ? (count / totalChoices * 100).toFixed(1) : 0;
    const bar = '█'.repeat(Math.round(pct / 2));
    console.log(`  ${vibe.padEnd(6)} ${pct.padStart(5)}% ${bar}`);
  }
  console.log('');
  console.log('Badges conquistados:');
  for (const [badge, count] of Object.entries(badgeCounts).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${badge}: ${count} (${(count/total*100).toFixed(1)}%)`);
  }
  console.log('');
  console.log('Prêmios (Awards):');
  for (const [award, count] of Object.entries(awardCounts).sort((a, b) => b[1] - a[1])) {
    console.log(`  ${award}: ${count} (${(count/total*100).toFixed(1)}%)`);
  }
  console.log('');
  console.log('Top 5 Rotas:');
  const topRoutes = Object.entries(routeCounts).sort((a, b) => b[1] - a[1]).slice(0, 5);
  for (const [route, count] of topRoutes) {
    console.log(`  ${count}x: ${route}`);
  }
  console.log('');
  console.log(`Rotas únicas no total: ${Object.keys(routeCounts).length}`);
}

async function main() {
  const opts = parseArgs();
  
  if (!opts.quiet) {
    console.log(`🎲 Simulando ${opts.matches} partidas...${opts.seed !== null ? ` (seed base: ${opts.seed})` : ''}`);
  }
  
  const startTime = Date.now();
  const results = [];
  
  for (let i = 0; i < opts.matches; i++) {
    if (!opts.quiet) printProgress(i + 1, opts.matches, startTime);
    const result = simulateOne(opts.seed, i);
    results.push(result);
  }
  
  if (!opts.quiet) {
    process.stderr.write('\r' + ' '.repeat(80) + '\r'); // limpa linha de progresso
  }
  
  // Output
  if (opts.json) {
    console.log(JSON.stringify(results, null, 2));
  } else if (opts.csv) {
    console.log(formatCSV(results));
  } else {
    printSummary(results);
  }
  
  if (!opts.quiet) {
    const elapsed = (Date.now() - startTime) / 1000;
    console.log(`\n⏱️  Tempo total: ${elapsed.toFixed(2)}s (${(opts.matches/elapsed).toFixed(1)} partidas/s)`);
  }
}

main().catch(err => {
  console.error('❌ Erro na simulação:', err);
  process.exit(1);
});