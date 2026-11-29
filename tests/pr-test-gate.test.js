const test = require('node:test');
const assert = require('node:assert/strict');

const {
  isLogicFile,
  isTestFile,
  evaluatePrTestGate,
  parseLabelsEnv
} = require('../scripts/pr-test-gate.js');

test('isLogicFile identifica arquivos JS de lógica e ignora vendor/config/testes', () => {
  assert.equal(isLogicFile('launcher.js'), true);
  assert.equal(isLogicFile('games/kukukaya/js/tv-host.js'), true);
  assert.equal(isLogicFile('scripts/ci-check.js'), true);

  assert.equal(isLogicFile('games/kukukaya/vendor/peerjs.min.js'), false);
  assert.equal(isLogicFile('games/kukukaya/tailwind.config.js'), false);
  assert.equal(isLogicFile('tests/game-state.test.js'), false);
  assert.equal(isLogicFile('README.md'), false);
  assert.equal(isLogicFile('launcher.css'), false);
});

test('isTestFile reconhece apenas testes em tests/*.test.js', () => {
  assert.equal(isTestFile('tests/game-state.test.js'), true);
  assert.equal(isTestFile('tests/pr-test-gate.test.js'), true);
  assert.equal(isTestFile('scripts/pr-test-gate.js'), false);
});

test('evaluatePrTestGate falha quando há lógica alterada sem testes', () => {
  const result = evaluatePrTestGate({
    changedFiles: ['games/kukukaya/js/tv-host.js', 'games/kukukaya/kukukaya.css'],
    labels: []
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.logicFiles, ['games/kukukaya/js/tv-host.js']);
});

test('evaluatePrTestGate aprova quando lógica vem acompanhada de teste', () => {
  const result = evaluatePrTestGate({
    changedFiles: ['games/kukukaya/js/data.js', 'tests/kukukaya-modules.test.js'],
    labels: []
  });
  assert.equal(result.ok, true);
  assert.equal(result.skipped, false);
});

test('evaluatePrTestGate aprova PR apenas de CSS/docs sem exigir testes', () => {
  const result = evaluatePrTestGate({
    changedFiles: ['README.md', 'launcher.css'],
    labels: []
  });
  assert.equal(result.ok, true);
});

test('evaluatePrTestGate respeita label de exceção no-tests-needed', () => {
  const result = evaluatePrTestGate({
    changedFiles: ['launcher.js'],
    labels: ['no-tests-needed']
  });
  assert.equal(result.ok, true);
  assert.equal(result.skipped, true);
});

test('parseLabelsEnv aceita JSON array e lista separada por vírgula', () => {
  assert.deepEqual(parseLabelsEnv('["chore","no-tests-needed"]'), ['chore', 'no-tests-needed']);
  assert.deepEqual(parseLabelsEnv('feat, perf'), ['feat', 'perf']);
  assert.deepEqual(parseLabelsEnv(''), []);
});
