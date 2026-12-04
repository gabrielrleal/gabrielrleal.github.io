#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const LAUNCHER_BUDGET_BYTES = 30 * 1024; // 30 KB max for ultra-light TV launcher
const LAUNCHER_FILES = ['index.html', 'launcher.css', 'launcher.js', 'games.json'];
const GAME_TV_BOOT_BUDGET_BYTES = 160 * 1024; // 160 KB max for initial game boot assets (HTML + declared local CSS/JS)
const GAME_TV_TOTAL_BUDGET_BYTES = 250 * 1024; // 250 KB max for TV-mode HTML/CSS/JS per game (excluding vendor & phone-only modules)
const PHONE_ONLY_GAME_FILES = new Set(['phone-controller.js', 'story-card.js', 'brand.js']);
const CORE_PURE_FILES = new Set(['game-state.js', 'protocol.js']);
const IMPURE_GAME_MODULES = new Set([
  'tv-host.js',
  'phone-controller.js',
  'main.js',
  'sound.js',
  'story-card.js',
  'utils.js'
]);
const REGEX_PREV_CHAR_RE = /[(\[{,;=!:&|?+\-*%~^<>\n]/;
const REGEX_PREV_KEYWORDS = new Set([
  'return',
  'throw',
  'case',
  'in',
  'of',
  'typeof',
  'void',
  'delete',
  'await',
  'yield',
  'else'
]);

const errors = [];

function pass(msg) {
  console.log(`✔ ${msg}`);
}

function fail(msg) {
  errors.push(msg);
  console.error(`✖ ${msg}`);
}

function toPosix(filePath) {
  return String(filePath || '').replace(/\\/g, '/');
}

function checkGamesCatalog() {
  const beforeErrors = errors.length;
  const catalogPath = path.join(ROOT, 'games.json');
  let games;
  try {
    games = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  } catch (err) {
    fail(`games.json inválido: ${err.message}`);
    return [];
  }

  if (!Array.isArray(games) || games.length === 0) {
    fail('games.json deve ser um array não vazio');
    return [];
  }

  const seenIds = new Set();
  for (const game of games) {
    const valid =
      game &&
      typeof game.id === 'string' && /^[a-z0-9-]+$/i.test(game.id) &&
      typeof game.title === 'string' && game.title.trim().length > 0 &&
      typeof game.description === 'string' &&
      typeof game.icon === 'string' &&
      typeof game.path === 'string' && /^\.\/[\w./-]+\.html$/i.test(game.path) &&
      typeof game.enabled === 'boolean';

    if (!valid) {
      fail(`Entrada inválida em games.json: ${JSON.stringify(game)}`);
      continue;
    }

    if (seenIds.has(game.id)) {
      fail(`ID duplicado em games.json: "${game.id}"`);
    }
    seenIds.add(game.id);

    const targetFile = path.resolve(ROOT, game.path);
    if (!fs.existsSync(targetFile)) {
      fail(`Arquivo de jogo não encontrado para "${game.id}": ${game.path}`);
    }
  }

  if (errors.length === beforeErrors) {
    pass(`Catálogo games.json válido (${games.length} jogo(s))`);
  }
  return games;
}

function checkLauncherBudget() {
  let totalBytes = 0;
  for (const rel of LAUNCHER_FILES) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) {
      fail(`Arquivo essencial do launcher ausente: ${rel}`);
      return;
    }
    totalBytes += fs.statSync(full).size;
  }

  const kb = (totalBytes / 1024).toFixed(2);
  const limitKb = (LAUNCHER_BUDGET_BYTES / 1024).toFixed(0);
  if (totalBytes > LAUNCHER_BUDGET_BYTES) {
    fail(`Launcher excedeu o orçamento de TV: ${kb} KB (limite: ${limitKb} KB)`);
  } else {
    pass(`Orçamento de TV do launcher OK: ${kb} KB / ${limitKb} KB`);
  }
}

function checkNoExternalCdns(games) {
  const beforeErrors = errors.length;
  const htmlFiles = [
    'index.html',
    ...games.map(g => g.path.replace(/^\.\//, ''))
  ];

  const externalAssetRegex = /<(?:script|link)\b[^>]*(?:src|href)=["']https?:\/\//gi;

  for (const rel of htmlFiles) {
    const full = path.join(ROOT, rel);
    if (!fs.existsSync(full)) continue;
    const content = fs.readFileSync(full, 'utf8');
    const matches = content.match(externalAssetRegex);
    if (matches) {
      fail(`Dependência externa (CDN) detectada em ${rel}: ${matches.join(', ')}`);
    }
  }

  if (errors.length === beforeErrors) {
    pass(`Guardrail zero-CDN validado em ${htmlFiles.length} arquivo(s) HTML`);
  }
}

function collectJsFiles(dir, result = []) {
  if (!fs.existsSync(dir)) return result;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'vendor' || entry.name === 'node_modules' || entry.name.startsWith('.')) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectJsFiles(full, result);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      result.push(full);
    }
  }
  return result;
}

function isEsmModuleFile(rootDir, filePath) {
  const rel = toPosix(path.relative(path.resolve(rootDir), path.resolve(filePath)));
  return /^games\/[^/]+\/js\/.*\.js$/.test(rel);
}

function checkJsFileSyntax(filePath, isModule = false) {
  if (isModule) {
    const source = fs.readFileSync(filePath, 'utf8');
    execFileSync(process.execPath, ['--input-type=module', '--check'], {
      input: source,
      stdio: ['pipe', 'pipe', 'pipe']
    });
    return;
  }
  execFileSync(process.execPath, ['--check', filePath], { stdio: 'pipe' });
}

function checkJsSyntax() {
  const beforeErrors = errors.length;
  const files = [
    path.join(ROOT, 'launcher.js'),
    ...collectJsFiles(path.join(ROOT, 'games')),
    ...collectJsFiles(path.join(ROOT, 'scripts'))
  ].filter(f => fs.existsSync(f));

  for (const file of files) {
    try {
      checkJsFileSyntax(file, isEsmModuleFile(ROOT, file));
    } catch (err) {
      const rel = path.relative(ROOT, file);
      fail(`Erro de sintaxe em ${rel}: ${err.stderr?.toString().trim() || err.message}`);
    }
  }

  if (errors.length === beforeErrors) {
    pass(`Sintaxe JS validada em ${files.length} arquivo(s)`);
  }
}

function collectGameDirectories(rootDir, games = []) {
  const dirs = new Set();

  for (const game of games) {
    if (game && typeof game.path === 'string') {
      dirs.add(path.dirname(path.resolve(rootDir, game.path)));
    }
  }

  const gamesRoot = path.join(rootDir, 'games');
  if (fs.existsSync(gamesRoot)) {
    for (const entry of fs.readdirSync(gamesRoot, { withFileTypes: true })) {
      if (entry.isDirectory() && !entry.name.startsWith('.')) {
        dirs.add(path.join(gamesRoot, entry.name));
      }
    }
  }

  return Array.from(dirs).sort();
}

async function checkEsmImports(games = []) {
  const beforeErrors = errors.length;
  const gameDirs = collectGameDirectories(ROOT, games);
  let totalModules = 0;
  let checkedGames = 0;

  for (const gameDir of gameDirs) {
    const esmDir = path.join(gameDir, 'js');
    if (!fs.existsSync(esmDir)) continue;

    const files = collectJsFiles(esmDir)
      .filter(f => toPosix(path.relative(esmDir, f)) !== 'main.js')
      .sort();

    if (files.length === 0) continue;
    checkedGames += 1;

    for (const file of files) {
      totalModules += 1;
      try {
        await import(pathToFileURL(file).href);
      } catch (err) {
        const rel = toPosix(path.relative(ROOT, file));
        fail(`Falha ao importar módulo ESM ${rel}: ${err.message}`);
      }
    }
  }

  if (errors.length === beforeErrors) {
    pass(`Imports ESM validados em ${totalModules} módulo(s) de ${checkedGames} jogo(s)`);
  }
}

/**
 * Remove comentários JS (`//` e `/* ... *\/`), preservando strings,
 * templates, literais regex e quebras de linha.
 */
function stripJsComments(source) {
  const input = String(source || '').replace(/\r\n?/g, '\n');
  let out = '';
  let i = 0;
  const len = input.length;
  let lastNonWs = '';
  let lastWord = '';

  const canStartRegex = () =>
    lastNonWs === '' ||
    REGEX_PREV_CHAR_RE.test(lastNonWs) ||
    REGEX_PREV_KEYWORDS.has(lastWord);

  while (i < len) {
    const ch = input[i];
    const next = input[i + 1];

    if (ch === "'" || ch === '"' || ch === '`') {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < len) {
        const c = input[i];
        out += c;
        i += 1;
        if (c === '\\' && i < len) {
          out += input[i];
          i += 1;
          continue;
        }
        if (c === quote) break;
      }
      lastNonWs = quote;
      lastWord = '';
      continue;
    }

    if (ch === '/' && next === '/') {
      i += 2;
      while (i < len && input[i] !== '\n') {
        i += 1;
      }
      continue;
    }

    if (ch === '/' && next === '*') {
      out += ' ';
      i += 2;
      while (i < len) {
        if (input[i] === '*' && input[i + 1] === '/') {
          i += 2;
          break;
        }
        if (input[i] === '\n') {
          out += '\n';
          lastNonWs = '\n';
        }
        i += 1;
      }
      lastWord = '';
      continue;
    }

    if (ch === '/' && next !== '/' && next !== '*' && canStartRegex()) {
      out += ch;
      i += 1;
      let inClass = false;
      while (i < len) {
        const c = input[i];
        out += c;
        i += 1;
        if (c === '\\' && i < len) {
          out += input[i];
          i += 1;
          continue;
        }
        if (c === '[') inClass = true;
        else if (c === ']') inClass = false;
        else if (c === '/' && !inClass) break;
        else if (c === '\n') break;
      }
      lastNonWs = '/';
      lastWord = '';
      continue;
    }

    out += ch;
    if (ch === '\n') {
      lastNonWs = '\n';
      lastWord = '';
    } else if (!/\s/.test(ch)) {
      lastNonWs = ch;
      if (/[$\w]/.test(ch)) {
        lastWord += ch;
      } else {
        lastWord = '';
      }
    } else if (lastWord) {
      // keep lastWord across horizontal whitespace until punctuation or new word
      if (i + 1 < len && /[$\w]/.test(input[i + 1])) {
        lastWord = '';
      }
    }
    i += 1;
  }

  return out;
}

/**
 * Extrai os specifiers de módulos ESM (`import ... from`, `import '...'`,
 * `export ... from` e `import('...')`) ignorando comentários.
 */
function extractModuleSpecifiers(source) {
  const cleaned = stripJsComments(source);
  const specifiers = [];
  const patterns = [
    /(?:^|[;\n])\s*import\s+(?:[^;={}'"`]+|\{[^}]*\})+?\s+from\s*['"]([^'"]+)['"]/g,
    /(?:^|[;\n])\s*import\s*['"]([^'"]+)['"]/g,
    /(?:^|[;\n])\s*export\s+(?:\*(?:\s+as\s+[$\w]+)?|\{[^}]*\})\s+from\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g
  ];

  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match;
    while ((match = pattern.exec(cleaned)) !== null) {
      specifiers.push(match[1]);
    }
  }

  return specifiers;
}

function canonicalCycleKey(cycleNodes) {
  const nodes = cycleNodes.slice(0, -1);
  if (nodes.length === 0) return '';
  let minIdx = 0;
  for (let i = 1; i < nodes.length; i += 1) {
    if (nodes[i] < nodes[minIdx]) minIdx = i;
  }
  const rotated = [...nodes.slice(minIdx), ...nodes.slice(0, minIdx)];
  return rotated.join(' -> ');
}

/**
 * Analisa fronteiras arquiteturais e dependências circulares nos módulos JS de `games/`.
 */
function analyzeArchitectureGraph(rootDir, files) {
  const resolvedRoot = path.resolve(rootDir);
  const rawFiles = Array.isArray(files)
    ? files.map(f => (path.isAbsolute(f) ? f : path.resolve(resolvedRoot, f)))
    : collectJsFiles(path.join(resolvedRoot, 'games'));

  const checkedFiles = Array.from(
    new Set(
      rawFiles
        .map(f => toPosix(path.relative(resolvedRoot, f)))
        .filter(rel =>
          rel.startsWith('games/') &&
          rel.endsWith('.js') &&
          !rel.includes('/vendor/') &&
          !rel.endsWith('/tailwind.config.js')
        )
    )
  ).sort();

  const violations = [];
  const adjacency = new Map(checkedFiles.map(file => [file, []]));

  for (const relPath of checkedFiles) {
    const absPath = path.join(resolvedRoot, relPath);
    if (!fs.existsSync(absPath)) {
      violations.push(`Arquivo não encontrado para análise arquitetural: ${relPath}`);
      continue;
    }

    const content = fs.readFileSync(absPath, 'utf8');
    const specifiers = extractModuleSpecifiers(content);
    const sourceGameMatch = relPath.match(/^games\/([^/]+)\//);
    const sourceGame = sourceGameMatch ? sourceGameMatch[1] : '';
    const sourceBase = path.basename(relPath);
    const neighbors = adjacency.get(relPath);

    for (const specifier of specifiers) {
      if (/^https?:\/\//i.test(specifier)) {
        violations.push(`Import externo/CDN não permitido em ${relPath}: "${specifier}"`);
        continue;
      }

      if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
        violations.push(`Import não relativo não permitido em ${relPath}: "${specifier}"`);
        continue;
      }

      const targetAbs = path.resolve(resolvedRoot, path.dirname(relPath), specifier);
      const targetRel = toPosix(path.relative(resolvedRoot, targetAbs));

      if (!fs.existsSync(targetAbs) || !fs.statSync(targetAbs).isFile()) {
        violations.push(`Import aponta para arquivo inexistente em ${relPath}: "${specifier}"`);
        continue;
      }

      const targetGameMatch = targetRel.match(/^games\/([^/]+)\//);
      if (!targetGameMatch || targetGameMatch[1] !== sourceGame) {
        violations.push(
          `Isolamento entre jogos violado em ${relPath}: "${specifier}" resolve para "${targetRel}"`
        );
        continue;
      }

      const targetBase = path.basename(targetRel);
      if (
        (sourceBase === 'tv-host.js' && targetBase === 'phone-controller.js') ||
        (sourceBase === 'phone-controller.js' && targetBase === 'tv-host.js')
      ) {
        violations.push(
          `Separação TV/Celular violada: ${relPath} não pode importar ${targetRel}`
        );
      }

      if (CORE_PURE_FILES.has(sourceBase) && IMPURE_GAME_MODULES.has(targetBase)) {
        violations.push(
          `Pureza de módulo violada: ${relPath} não pode importar ${targetRel}`
        );
      }

      if (!neighbors.includes(targetRel)) {
        neighbors.push(targetRel);
      }
    }
  }

  const visitState = new Map(); // 0/undefined: unvisited, 1: visiting, 2: visited
  const stack = [];
  const seenCycles = new Set();

  function dfs(node) {
    visitState.set(node, 1);
    stack.push(node);

    const neighbors = adjacency.get(node) || [];
    for (const next of neighbors) {
      const state = visitState.get(next);
      if (state === 1) {
        const startIdx = stack.indexOf(next);
        const cycle = [...stack.slice(startIdx), next];
        const key = canonicalCycleKey(cycle);
        if (!seenCycles.has(key)) {
          seenCycles.add(key);
          violations.push(`Dependência circular detectada: ${cycle.join(' -> ')}`);
        }
      } else if (!state && adjacency.has(next)) {
        dfs(next);
      }
    }

    stack.pop();
    visitState.set(node, 2);
  }

  for (const file of checkedFiles) {
    if (!visitState.get(file)) {
      dfs(file);
    }
  }

  return { checkedFiles, violations };
}

function checkArchitectureBoundaries() {
  const { checkedFiles, violations } = analyzeArchitectureGraph(ROOT);
  if (violations.length > 0) {
    for (const violation of violations) {
      fail(violation);
    }
    return;
  }
  pass(
    `Fronteiras arquiteturais e grafo acíclico validados em ${checkedFiles.length} arquivo(s) de jogos`
  );
}

function collectWebAssets(dir, result = []) {
  if (!fs.existsSync(dir)) return result;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'vendor' || entry.name === 'node_modules' || entry.name.startsWith('.')) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      collectWebAssets(full, result);
    } else if (entry.isFile() && /\.(?:html|css|js)$/i.test(entry.name)) {
      result.push(full);
    }
  }
  return result;
}

function stripCssComments(css) {
  return String(css || '').replace(/\/\*[\s\S]*?\*\//g, '');
}

function stripHtmlComments(html) {
  return String(html || '').replace(/<!--[\s\S]*?-->/g, '');
}

function extractKeyframeBlocks(css) {
  const blocks = [];
  const pattern = /@(?:-webkit-)?keyframes\s+([\w-]+)\s*\{/g;
  let match;
  while ((match = pattern.exec(css)) !== null) {
    const name = match[1];
    let depth = 1;
    let idx = pattern.lastIndex;
    while (idx < css.length && depth > 0) {
      if (css[idx] === '{') depth += 1;
      else if (css[idx] === '}') depth -= 1;
      idx += 1;
    }
    blocks.push({
      name,
      body: css.slice(pattern.lastIndex, Math.max(pattern.lastIndex, idx - 1))
    });
    pattern.lastIndex = idx;
  }
  return blocks;
}

/**
 * Audita orçamento de bundle TV e bloqueia regressões pesadas de GPU/paint para Smart TVs fracas.
 */
function analyzeTvPerformanceGuardrails(rootDir, games = null, options = {}) {
  const resolvedRoot = path.resolve(rootDir);
  const bootBudgetBytes = Number.isFinite(options.bootBudgetBytes)
    ? options.bootBudgetBytes
    : GAME_TV_BOOT_BUDGET_BYTES;
  const totalTvBudgetBytes = Number.isFinite(options.totalTvBudgetBytes)
    ? options.totalTvBudgetBytes
    : GAME_TV_TOTAL_BUDGET_BYTES;

  let effectiveGames = games;
  if (!Array.isArray(effectiveGames)) {
    const catalogPath = path.join(resolvedRoot, 'games.json');
    if (fs.existsSync(catalogPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
        if (Array.isArray(parsed)) effectiveGames = parsed;
      } catch {}
    }
  }

  const gameDirs = collectGameDirectories(resolvedRoot, Array.isArray(effectiveGames) ? effectiveGames : []);
  const checkedGames = [];
  const checkedFiles = [];
  const gameMetrics = [];
  const violations = [];

  const scanTargets = ['index.html', 'launcher.css', 'launcher.js']
    .map(rel => path.join(resolvedRoot, rel))
    .filter(abs => fs.existsSync(abs));

  for (const gameDir of gameDirs) {
    const gameId = path.basename(gameDir);
    checkedGames.push(gameId);

    const htmlPath = path.join(gameDir, 'index.html');
    const seenBootFiles = new Set();
    let bootBytes = 0;

    if (fs.existsSync(htmlPath)) {
      seenBootFiles.add(htmlPath);
      bootBytes += fs.statSync(htmlPath).size;
      const htmlContent = fs.readFileSync(htmlPath, 'utf8');
      const assetRefRegex = /<(?:link\b[^>]*href|script\b[^>]*src)=["'](\.[^"']+)["'][^>]*>/gi;
      let match;
      while ((match = assetRefRegex.exec(htmlContent)) !== null) {
        const tag = match[0];
        if (/^<link\b/i.test(tag) && !/\brel=["']stylesheet["']/i.test(tag)) {
          continue;
        }
        const cleanRef = match[1].split(/[?#]/)[0];
        const targetAbs = path.resolve(gameDir, cleanRef);
        if (fs.existsSync(targetAbs) && fs.statSync(targetAbs).isFile() && !seenBootFiles.has(targetAbs)) {
          seenBootFiles.add(targetAbs);
          bootBytes += fs.statSync(targetAbs).size;
        }
      }
    }

    const gameAssets = collectWebAssets(gameDir);
    let totalTvBytes = 0;
    for (const assetAbs of gameAssets) {
      scanTargets.push(assetAbs);
      if (PHONE_ONLY_GAME_FILES.has(path.basename(assetAbs))) {
        continue;
      }
      totalTvBytes += fs.statSync(assetAbs).size;
    }

    gameMetrics.push({
      id: gameId,
      bootBytes,
      totalTvBytes
    });

    if (bootBytes > bootBudgetBytes) {
      violations.push(
        `Orçamento de boot TV excedido em "${gameId}": ${(bootBytes / 1024).toFixed(2)} KB (limite: ${(bootBudgetBytes / 1024).toFixed(0)} KB)`
      );
    }
    if (totalTvBytes > totalTvBudgetBytes) {
      violations.push(
        `Orçamento total TV excedido em "${gameId}": ${(totalTvBytes / 1024).toFixed(2)} KB (limite: ${(totalTvBudgetBytes / 1024).toFixed(0)} KB)`
      );
    }
  }

  const heavyKeyframePropRe = /\b(?:box-shadow|(?:-webkit-)?backdrop-filter|filter|width|height|top|left|right|bottom)\s*:/i;
  const cssBackdropRe = /(?:-webkit-)?backdrop-filter\s*:/i;
  const backdropBlurClassRe = /\bbackdrop-blur(?:-[a-z0-9[\]./-]+)?\b/i;
  const svgHeavyFilterRe = /<filter\b|\bfe(?:GaussianBlur|DropShadow|Turbulence|DisplacementMap)\b/;

  for (const absPath of Array.from(new Set(scanTargets)).sort()) {
    const relPath = toPosix(path.relative(resolvedRoot, absPath));
    const baseName = path.basename(absPath);
    if (baseName === 'tailwind.local.css' || baseName === 'tailwind.config.js') {
      continue;
    }

    checkedFiles.push(relPath);
    const raw = fs.readFileSync(absPath, 'utf8');

    if (absPath.endsWith('.css')) {
      const cleanCss = stripCssComments(raw);
      if (cssBackdropRe.test(cleanCss)) {
        violations.push(`Guardrail GPU: backdrop-filter proibido em ${relPath}`);
      }
      for (const kf of extractKeyframeBlocks(cleanCss)) {
        const propMatch = kf.body.match(heavyKeyframePropRe);
        if (propMatch) {
          violations.push(
            `Guardrail GPU: @keyframes "${kf.name}" anima propriedade pesada (${propMatch[0].replace(':', '').trim()}) em ${relPath}`
          );
        }
      }
      continue;
    }

    const cleanCode = absPath.endsWith('.js') ? stripJsComments(raw) : stripHtmlComments(raw);
    if (backdropBlurClassRe.test(cleanCode)) {
      violations.push(`Guardrail GPU: classe backdrop-blur proibida em ${relPath}`);
    }
    if (cssBackdropRe.test(cleanCode)) {
      violations.push(`Guardrail GPU: backdrop-filter inline proibido em ${relPath}`);
    }
    if (svgHeavyFilterRe.test(cleanCode)) {
      violations.push(`Guardrail GPU: filtro SVG pesado (<filter>/feGaussianBlur/feDropShadow) proibido em ${relPath}`);
    }
  }

  return { checkedGames, checkedFiles, gameMetrics, violations };
}

function checkTvPerformanceGuardrails(games = []) {
  const result = analyzeTvPerformanceGuardrails(ROOT, games);
  if (result.violations.length > 0) {
    for (const violation of result.violations) {
      fail(violation);
    }
    return;
  }
  const metricsText = result.gameMetrics
    .map(m => `${m.id}: boot ${(m.bootBytes / 1024).toFixed(1)} KB / TV ${(m.totalTvBytes / 1024).toFixed(1)} KB`)
    .join('; ');
  pass(`Guardrails de TV fraca validados (${metricsText || `${result.checkedFiles.length} arquivos`})`);
}

async function main() {
  console.log('Iniciando Arcana Quality Gate...\n');
  const games = checkGamesCatalog();
  checkLauncherBudget();
  checkNoExternalCdns(games);
  checkJsSyntax();
  await checkEsmImports(games);
  checkArchitectureBoundaries();
  checkTvPerformanceGuardrails(games);

  console.log('');
  if (errors.length > 0) {
    console.error(`Quality Gate falhou com ${errors.length} erro(s).`);
    process.exit(1);
  }
  console.log('Quality Gate aprovado com sucesso!');
}

if (require.main === module) {
  main().catch(err => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = {
  GAME_TV_BOOT_BUDGET_BYTES,
  GAME_TV_TOTAL_BUDGET_BYTES,
  PHONE_ONLY_GAME_FILES,
  CORE_PURE_FILES,
  IMPURE_GAME_MODULES,
  collectJsFiles,
  collectGameDirectories,
  isEsmModuleFile,
  checkJsFileSyntax,
  stripJsComments,
  extractModuleSpecifiers,
  analyzeArchitectureGraph,
  analyzeTvPerformanceGuardrails
};
