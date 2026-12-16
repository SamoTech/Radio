'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const app = fs.readFileSync('js/app.js', 'utf8');
const css = fs.readFileSync('css/styles.css', 'utf8');
const html = fs.readFileSync('index.html', 'utf8');

test('the dial lists every Arab country once, east to west', () => {
  const dial = vm.runInNewContext(app.match(/var DIAL_CC = (\[.*?\]);/)[1]);
  const arab = vm.runInNewContext(app.match(/var ARAB_CC = (\[.*?\]);/)[1]);
  assert.deepEqual([...dial].sort(), [...arab].sort());
  assert.ok(dial.indexOf('OM') < dial.indexOf('EG') && dial.indexOf('EG') < dial.indexOf('MA'));
});

test('the dial has a keyboard and a plain select path to the same choice', () => {
  for (const id of ['dial-scale', 'dial-name', 'dial-count', 'dial-play', 'home-country']) assert.ok(html.includes('id="' + id + '"'), id);
  assert.match(html, /id="dial-scale"[^>]*tabindex="0"/);
  assert.match(app, /ArrowLeft/);
});

test('fonts are ours, precached, and no page waits for Google Fonts', () => {
  const sw = fs.readFileSync('sw.js', 'utf8');
  for (const file of ['alexandria-arabic', 'alexandria-latin']) {
    assert.ok(fs.existsSync('fonts/' + file + '.woff2'));
    assert.ok(css.includes('fonts/' + file + '.woff2') && sw.includes('fonts/' + file + '.woff2'));
  }
  for (const page of ['index', 'about', 'contact', 'privacy', 'terms', 'dmca', 'offline']) assert.doesNotMatch(fs.readFileSync(page + '.html', 'utf8'), /fonts\.googleapis/);
});

test('text and controls keep readable contrast in both themes', () => {
  const vars = block => Object.fromEntries([...block.matchAll(/--([\w-]+):(#[0-9a-f]{6})/g)].map(m => [m[1], m[2]]));
  const dark = vars(css.match(/:root\{[^}]*\}/)[0]), light = { ...dark, ...vars(css.match(/:root\[data-theme="light"\]\{[^}]*\}/)[0]) };
  const lum = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  for (const [name, v] of [['dark', dark], ['light', light]]) for (const [fg, bg] of [['text', 'bg'], ['muted', 'bg'], ['text', 'chipbg'], ['muted', 'panel'], ['accent-text', 'accent'], ['good', 'bg'], ['warn', 'bg'], ['bad', 'bg'], ['glass-ink', 'glass'], ['glass-dim', 'glass-deep']])
    assert.ok(ratio(v[fg], v[bg]) >= 4.5, name + ' ' + fg + ' on ' + bg + ' ' + ratio(v[fg], v[bg]).toFixed(2));
});

test('the world map draws land in map units and survives opening first', () => {
  const map = fs.readFileSync('js/modules/map.mjs', 'utf8');
  assert.match(map, /class="map-land" transform="matrix\(2 0 0 -2 360 180\)"/);
  assert.doesNotMatch(map, /\bCAIRO\b/, 'a name from another module crashed the first open');
});
