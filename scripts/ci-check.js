#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const LAUNCHER_BUDGET_BYTES = 30 * 1024; // 30 KB max for ultra-light TV launcher
const LAUNCHER_FILES = ['index.html', 'launcher.css', 'launcher.js', 'games.json'];

const errors = [];

function pass(msg) {
  console.log(`✔ ${msg}`);
}

function fail(msg) {
  errors.push(msg);
  console.error(`✖ ${msg}`);
}

function checkGamesCatalog() {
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

  if (errors.length === 0) {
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

  if (errors.length === 0) {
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

function checkJsSyntax() {
  const files = [
    path.join(ROOT, 'launcher.js'),
    ...collectJsFiles(path.join(ROOT, 'games')),
    ...collectJsFiles(path.join(ROOT, 'scripts'))
  ].filter(f => fs.existsSync(f));

  for (const file of files) {
    try {
      execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
    } catch (err) {
      const rel = path.relative(ROOT, file);
      fail(`Erro de sintaxe em ${rel}: ${err.stderr?.toString().trim() || err.message}`);
    }
  }

  pass(`Sintaxe JS validada em ${files.length} arquivo(s)`);
}

async function checkEsmImports() {
  const esmDir = path.join(ROOT, 'games', 'kukukaya', 'js');
  if (!fs.existsSync(esmDir)) return;

  const files = fs.readdirSync(esmDir)
    .filter(f => f.endsWith('.js') && f !== 'main.js')
    .map(f => path.join(esmDir, f));

  for (const file of files) {
    try {
      await import(pathToFileURL(file).href);
    } catch (err) {
      const rel = path.relative(ROOT, file);
      fail(`Falha ao importar módulo ESM ${rel}: ${err.message}`);
    }
  }

  pass(`Imports ESM validados em ${files.length} módulo(s)`);
}

async function main() {
  console.log('Iniciando Arcana Quality Gate...\n');
  const games = checkGamesCatalog();
  checkLauncherBudget();
  checkNoExternalCdns(games);
  checkJsSyntax();
  await checkEsmImports();

  console.log('');
  if (errors.length > 0) {
    console.error(`Quality Gate falhou com ${errors.length} erro(s).`);
    process.exit(1);
  }
  console.log('Quality Gate aprovado com sucesso!');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
