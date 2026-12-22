const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

test('launcher suporta toggle de tela cheia, oculta botão quando indisponível e exibe dicas de TV', () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'launcher.css'), 'utf8');
  const js = fs.readFileSync(path.join(ROOT, 'launcher.js'), 'utf8');

  assert.match(html, /class="icon-button__label"/);
  assert.match(html, /class="launcher__footer"/);
  assert.match(html, /↑↓←→ Navegar/);

  assert.match(css, /\.icon-button:focus/);
  assert.match(css, /\.game-card:focus/);
  assert.match(css, /\.launcher__footer/);

  assert.match(js, /document\.fullscreenEnabled/);
  assert.match(js, /exitFullscreen/);
  assert.match(js, /fullscreenchange/);
  assert.match(js, /lastOpenedGameId/);
  assert.match(js, /data-game-id/);
  assert.doesNotMatch(html, /<iframe[^>]*\btitle=/i);
});
