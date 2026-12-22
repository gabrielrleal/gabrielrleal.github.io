const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  GAME_TV_BOOT_BUDGET_BYTES,
  GAME_TV_TOTAL_BUDGET_BYTES,
  collectGameDirectories,
  isEsmModuleFile,
  checkJsFileSyntax,
  stripJsComments,
  extractModuleSpecifiers,
  analyzeArchitectureGraph,
  analyzeTvPerformanceGuardrails
} = require('../scripts/ci-check.js');

function withTempWorkspace(filesMap, fn) {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'arcana-ci-check-'));
  try {
    for (const [relPath, content] of Object.entries(filesMap)) {
      const fullPath = path.join(tmpRoot, relPath);
      fs.mkdirSync(path.dirname(fullPath), { recursive: true });
      fs.writeFileSync(fullPath, content, 'utf8');
    }
    return fn(tmpRoot);
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }
}

test('stripJsComments remove comentários preservando strings, regexes e quebras de linha', () => {
  const source = [
    "const url = 'https://arcana.local/a//b'; // comentário de linha",
    'const re = /https?:\\/\\//; /* comentário',
    'multilinha */ const ok = true;',
    '// import { Fake } from "./fake.js";',
    '/* export * from "./fake2.js"; */'
  ].join('\n');

  const cleaned = stripJsComments(source);
  assert.ok(cleaned.includes("'https://arcana.local/a//b'"));
  assert.ok(cleaned.includes('/https?:\\/\\//'));
  assert.ok(cleaned.includes('const ok = true;'));
  assert.equal(cleaned.includes('comentário de linha'), false);
  assert.equal(cleaned.includes('multilinha'), false);
  assert.equal(cleaned.includes('./fake.js'), false);
  assert.equal(cleaned.includes('./fake2.js'), false);
});

test('extractModuleSpecifiers captura imports multilinha, re-exports, dinâmicos e ignora falsos positivos', () => {
  const source = `
    // import { Ignorado } from './ignored.js';
    import {
      A,
      B
    } from './data.js';
    import './side-effect.js';
    export { helper } from './utils.js';
    export * as All from './all.js';
    const url = 'https://example.com';
    export const TEXT = "import { Nope } from './nope.js'";
    export function loadLazy() {
      return import('./lazy.js');
    }
  `;

  assert.deepEqual(extractModuleSpecifiers(source), [
    './data.js',
    './side-effect.js',
    './utils.js',
    './all.js',
    './lazy.js'
  ]);
});

test('analyzeArchitectureGraph aprova grafo válido no padrão Arcana', () => {
  withTempWorkspace(
    {
      'games/quiz/game-state.js': 'export const INITIAL = "lobby";\n',
      'games/quiz/js/data.js': 'export const QUESTIONS = [];\n',
      'games/quiz/js/protocol.js': 'export function parseMsg(m) { return m; }\n',
      'games/quiz/js/sound.js': 'export const Sound = {};\n',
      'games/quiz/js/utils.js': "import { Sound } from './sound.js';\nexport { Sound };\n",
      'games/quiz/js/tv-host.js': [
        "import { QUESTIONS } from './data.js';",
        "import { parseMsg } from './protocol.js';",
        "import { Sound } from './utils.js';",
        'export const TV = { QUESTIONS, parseMsg, Sound };'
      ].join('\n'),
      'games/quiz/js/phone-controller.js': [
        "import { parseMsg } from './protocol.js';",
        'export const Phone = { parseMsg };'
      ].join('\n'),
      'games/quiz/js/main.js': [
        "import { TV } from './tv-host.js';",
        "import { Phone } from './phone-controller.js';",
        'export { TV, Phone };'
      ].join('\n'),
      'games/quiz/tailwind.config.js': 'module.exports = {};\n',
      'games/quiz/vendor/lib.js': "import 'anything';\n"
    },
    root => {
      const result = analyzeArchitectureGraph(root);
      assert.deepEqual(result.violations, []);
      assert.equal(result.checkedFiles.length, 8);
    }
  );
});

test('analyzeArchitectureGraph bloqueia acoplamento direto entre tv-host.js e phone-controller.js', () => {
  withTempWorkspace(
    {
      'games/quiz/js/tv-host.js': "import { Phone } from './phone-controller.js';\nexport { Phone };\n",
      'games/quiz/js/phone-controller.js': 'export const Phone = {};\n'
    },
    root => {
      const result = analyzeArchitectureGraph(root);
      assert.equal(result.violations.length, 1);
      assert.match(result.violations[0], /Separação TV\/Celular violada/);
    }
  );

  withTempWorkspace(
    {
      'games/quiz/js/tv-host.js': 'export const TV = {};\n',
      'games/quiz/js/phone-controller.js': "import { TV } from './tv-host.js';\nexport { TV };\n"
    },
    root => {
      const result = analyzeArchitectureGraph(root);
      assert.equal(result.violations.length, 1);
      assert.match(result.violations[0], /Separação TV\/Celular violada/);
    }
  );
});

test('analyzeArchitectureGraph protege pureza de protocol.js e game-state.js', () => {
  withTempWorkspace(
    {
      'games/quiz/game-state.js': "import { Sound } from './js/sound.js';\nexport { Sound };\n",
      'games/quiz/js/protocol.js': "import { showToast } from './utils.js';\nexport { showToast };\n",
      'games/quiz/js/sound.js': 'export const Sound = {};\n',
      'games/quiz/js/utils.js': 'export function showToast() {}\n'
    },
    root => {
      const result = analyzeArchitectureGraph(root);
      assert.equal(result.violations.length, 2);
      assert.ok(result.violations.every(v => /Pureza de módulo violada/.test(v)));
    }
  );
});

test('analyzeArchitectureGraph detecta ciclos diretos e indiretos sem duplicar', () => {
  withTempWorkspace(
    {
      'games/quiz/js/a.js': "import './b.js';\n",
      'games/quiz/js/b.js': "import './a.js';\n"
    },
    root => {
      const result = analyzeArchitectureGraph(root);
      assert.equal(result.violations.length, 1);
      assert.match(result.violations[0], /Dependência circular detectada: games\/quiz\/js\/a\.js -> games\/quiz\/js\/b\.js -> games\/quiz\/js\/a\.js/);
    }
  );

  withTempWorkspace(
    {
      'games/quiz/js/a.js': "import './b.js';\n",
      'games/quiz/js/b.js': "import './c.js';\n",
      'games/quiz/js/c.js': "import './a.js';\n"
    },
    root => {
      const result = analyzeArchitectureGraph(root);
      assert.equal(result.violations.length, 1);
      assert.match(result.violations[0], /Dependência circular detectada: .*a\.js -> .*b\.js -> .*c\.js -> .*a\.js/);
    }
  );
});

test('analyzeArchitectureGraph bloqueia import cruzado entre jogos, CDN, bare specifier e arquivo ausente', () => {
  withTempWorkspace(
    {
      'games/jogo-a/js/a.js': [
        "import '../../jogo-b/js/b.js';",
        "import 'https://cdn.example.com/lib.js';",
        "import 'lodash';",
        "import './nao-existe.js';"
      ].join('\n'),
      'games/jogo-b/js/b.js': 'export const B = 1;\n'
    },
    root => {
      const result = analyzeArchitectureGraph(root);
      assert.equal(result.violations.length, 4);
      assert.ok(result.violations.some(v => /Isolamento entre jogos violado/.test(v)));
      assert.ok(result.violations.some(v => /Import externo\/CDN não permitido/.test(v)));
      assert.ok(result.violations.some(v => /Import não relativo não permitido/.test(v)));
      assert.ok(result.violations.some(v => /arquivo inexistente/.test(v)));
    }
  );
});

test('collectGameDirectories descobre jogos pelo catálogo e pelas pastas em games/', () => {
  withTempWorkspace(
    {
      'games/kukukaya/index.html': '<!doctype html>',
      'games/novo-jogo/index.html': '<!doctype html>'
    },
    root => {
      const dirs = collectGameDirectories(root, [{ path: './games/kukukaya/index.html' }]);
      assert.deepEqual(
        dirs.map(d => path.basename(d)),
        ['kukukaya', 'novo-jogo']
      );
    }
  );
});

test('repositório real games/ passa sem violações arquiteturais', () => {
  const repoRoot = path.resolve(__dirname, '..');
  const result = analyzeArchitectureGraph(repoRoot);
  assert.deepEqual(result.violations, []);
  assert.ok(result.checkedFiles.includes('games/kukukaya/js/tv-host.js'));
  assert.ok(result.checkedFiles.includes('games/kukukaya/js/phone-controller.js'));
});

test('isEsmModuleFile e checkJsFileSyntax detectam import duplicado em ES Modules', () => {
  withTempWorkspace(
    {
      'games/kukukaya/js/bad.js': [
        "import { SoundFX } from './sound.js';",
        "import { SoundFX } from './sound.js';",
        'export const ok = SoundFX;'
      ].join('\n'),
      'games/kukukaya/js/good.js': "import { SoundFX } from './sound.js';\nexport const ok = SoundFX;\n",
      'launcher.js': 'const x = 1;\n'
    },
    root => {
      const badPath = path.join(root, 'games/kukukaya/js/bad.js');
      const goodPath = path.join(root, 'games/kukukaya/js/good.js');
      const launcherPath = path.join(root, 'launcher.js');

      assert.equal(isEsmModuleFile(root, badPath), true);
      assert.equal(isEsmModuleFile(root, launcherPath), false);

      assert.throws(() => checkJsFileSyntax(badPath, true));
      assert.doesNotThrow(() => checkJsFileSyntax(goodPath, true));
      assert.doesNotThrow(() => checkJsFileSyntax(launcherPath, false));
    }
  );
});

test('analyzeTvPerformanceGuardrails aprova repositório real dentro dos limites de TV', () => {
  const repoRoot = path.resolve(__dirname, '..');
  const result = analyzeTvPerformanceGuardrails(repoRoot);
  assert.deepEqual(result.violations, []);

  const kukukaya = result.gameMetrics.find(g => g.id === 'kukukaya');
  assert.ok(kukukaya);
  assert.ok(kukukaya.bootBytes > 0 && kukukaya.bootBytes <= GAME_TV_BOOT_BUDGET_BYTES);
  assert.ok(kukukaya.totalTvBytes > 0 && kukukaya.totalTvBytes <= GAME_TV_TOTAL_BUDGET_BYTES);
});

test('analyzeTvPerformanceGuardrails bloqueia estouro de orçamento TV e regressões de GPU', () => {
  withTempWorkspace(
    {
      'index.html': '<!doctype html><div class="backdrop-blur-md"></div>',
      'launcher.css': '@keyframes pulseGlow { 0% { box-shadow: 0 0 0 #000; } 100% { box-shadow: 0 0 20px #fff; } }',
      'launcher.js': 'console.log("ok");',
      'games.json': JSON.stringify([{ id: 'demo', title: 'Demo', description: '', icon: '🎴', path: './games/demo/index.html', enabled: true }]),
      'games/demo/index.html': '<!doctype html><link rel="stylesheet" href="./style.css"><script src="./app.js"></script><svg><filter id="blur"><feGaussianBlur stdDeviation="4"/></filter></svg>',
      'games/demo/style.css': '.panel { backdrop-filter: blur(8px); }',
      'games/demo/app.js': `const card = "${'x'.repeat(300)}";\n/* backdrop-blur-sm <filter> ignorados no comentário */`,
      'games/demo/js/phone-controller.js': `const phoneOnly = "${'y'.repeat(2000)}";`
    },
    root => {
      const res = analyzeTvPerformanceGuardrails(root, null, {
        bootBudgetBytes: 250,
        totalTvBudgetBytes: 350
      });

      assert.ok(res.violations.some(v => /Orçamento de boot TV excedido em "demo"/.test(v)));
      assert.ok(res.violations.some(v => /Orçamento total TV excedido em "demo"/.test(v)));
      assert.ok(res.violations.some(v => /backdrop-filter proibido em launcher\.css|backdrop-filter proibido em games\/demo\/style\.css/.test(v)));
      assert.ok(res.violations.some(v => /@keyframes "pulseGlow" anima propriedade pesada \(box-shadow\)/.test(v)));
      assert.ok(res.violations.some(v => /classe backdrop-blur proibida em index\.html/.test(v)));
      assert.ok(res.violations.some(v => /filtro SVG pesado .* proibido em games\/demo\/index\.html/.test(v)));
      assert.equal(res.violations.some(v => /games\/demo\/app\.js/.test(v)), false);
    }
  );
});
