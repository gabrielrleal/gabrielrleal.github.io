#!/usr/bin/env node
'use strict';

const { execFileSync } = require('node:child_process');

function isLogicFile(filePath) {
  const normalized = String(filePath || '').replace(/\\/g, '/');
  if (!normalized.endsWith('.js')) return false;
  if (normalized.startsWith('tests/')) return false;
  if (normalized.includes('/vendor/')) return false;
  if (normalized.endsWith('/tailwind.config.js')) return false;

  return (
    normalized === 'launcher.js' ||
    normalized.startsWith('games/') ||
    normalized.startsWith('scripts/')
  );
}

function isTestFile(filePath) {
  const normalized = String(filePath || '').replace(/\\/g, '/');
  return normalized.startsWith('tests/') && normalized.endsWith('.test.js');
}

function evaluatePrTestGate({ changedFiles = [], labels = [] }) {
  const normalizedLabels = labels.map(l => String(l).trim().toLowerCase());
  if (normalizedLabels.includes('no-tests-needed')) {
    return {
      ok: true,
      skipped: true,
      logicFiles: [],
      testFiles: [],
      message: 'Gate de testes ignorado via label "no-tests-needed".'
    };
  }

  const logicFiles = changedFiles.filter(isLogicFile);
  const testFiles = changedFiles.filter(isTestFile);

  if (logicFiles.length > 0 && testFiles.length === 0) {
    return {
      ok: false,
      skipped: false,
      logicFiles,
      testFiles,
      message:
        `Arquivos de lógica alterados sem testes em tests/:\n` +
        logicFiles.map(f => `  - ${f}`).join('\n') +
        `\nAdicione ou atualize testes em tests/*.test.js (ou aplique a label "no-tests-needed" se for ajuste puramente visual/estrutural).`
    };
  }

  return {
    ok: true,
    skipped: false,
    logicFiles,
    testFiles,
    message:
      logicFiles.length === 0
        ? 'Nenhum arquivo de lógica JS alterado neste PR.'
        : `Gate de testes aprovado (${logicFiles.length} arquivo(s) de lógica, ${testFiles.length} arquivo(s) de teste).`
  };
}

function parseLabelsEnv(raw) {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // fallback to comma-separated list
  }
  return raw.split(',').map(s => s.trim()).filter(Boolean);
}

function runCli() {
  const baseRef = process.env.BASE_REF || 'origin/main';
  const labels = parseLabelsEnv(process.env.PR_LABELS || '');

  const diffOutput = execFileSync(
    'git',
    ['diff', '--name-only', '--diff-filter=ACMR', `${baseRef}...HEAD`],
    { encoding: 'utf8' }
  );

  const changedFiles = diffOutput
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);

  const result = evaluatePrTestGate({ changedFiles, labels });
  if (result.ok) {
    console.log(`✔ ${result.message}`);
    process.exit(0);
  } else {
    console.error(`✖ ${result.message}`);
    process.exit(1);
  }
}

if (require.main === module) {
  runCli();
}

module.exports = { isLogicFile, isTestFile, evaluatePrTestGate, parseLabelsEnv };
