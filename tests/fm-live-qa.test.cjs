const assert = require('node:assert/strict');
const test = require('node:test');
const { rotatedStations } = require('../scripts/fm_live_qa.cjs');

test('rotating FM sample stays reproducible and uses distinct countries and providers', () => {
  const row = (name, cc, url) => ({ name, cc, url });
  const excluded = new Set(['https://excluded.example/radio']);
  const rows = [
    row('Egypt 1', 'EG', 'https://provider.example/eg'),
    row('Egypt 2', 'EG', 'https://other.example/eg'),
    row('Germany', 'DE', 'https://provider.example/de'),
    row('France', 'FR', 'https://third.example/fr'),
    row('Japan', 'JP', 'https://fourth.example/jp'),
    row('Excluded', 'US', 'https://excluded.example/radio'),
    row('No TLS', 'GB', 'http://plain.example/stream'),
    row('Excluded region', 'IL', 'https://unused.example/stream'),
  ];
  const sample = rotatedStations(rows, excluded, 2, 3);
  assert.equal(sample.length, 3);
  assert.equal(new Set(sample.map(entry => entry.cc)).size, 3);
  assert.equal(new Set(sample.map(entry => new URL(entry.url).host)).size, 3);
  assert.ok(sample.every(entry => !['Excluded', 'No TLS', 'Excluded region'].includes(entry.name)));
  assert.deepEqual(rotatedStations(rows, excluded, 2, 3), sample);
  assert.notDeepEqual(rotatedStations(rows, excluded, 3, 3), sample);
});
