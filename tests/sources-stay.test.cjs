const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');
const sdr = fs.readFileSync('js/modules/sdr.mjs', 'utf8'), player = fs.readFileSync('js/modules/player.mjs', 'utf8');
const pick = (source, name) => { const at = source.indexOf('function ' + name + '('); return source.slice(at, source.indexOf('\n}', at) + 2); };
function scope(receivers) {
  const s = vm.createContext({ console, URL, Number, String, Date, Array, state: { receivers }, safeHttpUrl: u => u, kiwiSocketAddress: u => u,
    kiwiHealthCooldownActive: () => false, kiwiCurrentReceiver: null, kiwiPreferredFallback: null, kiwiControlValue: () => NaN });
  ['normalizeRx', 'kiwiBandRange', 'kiwiSameReceiver', 'kiwiHeadroom', 'kiwiReceiverChoices', 'kiwiHealthyChoices', 'kiwiFallbackReceiver'].forEach(n => vm.runInContext(pick(sdr, n), s));
  s.state.receivers = receivers.map(r => s.normalizeRx(r));
  return s;
}
const base = { users: 0, max_users: 7, ext_api: 6, band: '0-30 MHz', gps: [34.76, 32.53] };
const cyprus = { ...base, name: '0-30 MHz SDR | Cyprus', url: 'http://cyp.twrmon.net:8073', online: null, last_seen: '2026-12-15T09:59:04+00:00' };
const live = { ...base, name: 'Live', url: 'http://live.test:8073', online: true, gps: [47, 18] };

test('a receiver missing from the directory stays selectable but is never an automatic pick', () => {
  const s = scope([cyprus, live, { ...live, name: 'Off', url: 'http://off.test:8073', online: false }]);
  assert.deepEqual(Array.from(s.kiwiReceiverChoices(), r => r.name), ['Live', '0-30 MHz SDR | Cyprus']);
  assert.equal(s.state.receivers[0].online, false, 'it is not shown as online');
  assert.equal(s.kiwiFallbackReceiver('http://live.test:8073'), null);
  assert.equal(s.kiwiFallbackReceiver('http://other.test').name, 'Live');
});

test('Egyptian stations try Cyprus even while the directory has lost it, and prefer a listed receiver', () => {
  const s = scope([cyprus, { ...live, name: 'Listed nearby', url: 'http://near.test:8073', gps: [31, 31] }]);
  const easy = vm.createContext({ console, Math, Object });
  vm.runInContext(fs.readFileSync('js/modules/sdr-easy.mjs', 'utf8').replace('export function boot()', 'function boot()'), easy);
  const egypt = easy.easyActivity('egypt', 12);
  const ranked = easy.easyRank(s.kiwiHealthyChoices(), 864, egypt.area, () => false, [], egypt.reach);
  assert.deepEqual(Array.from(ranked, r => r.name), ['Listed nearby', '0-30 MHz SDR | Cyprus']);
});

test('a dead station offers its own page, and only then', () => {
  const el = {}; const $ = id => el[id] || (el[id] = { classList: { toggle() {} } });
  const s = vm.createContext({ $, t: k => k, syncActiveStationCards() {}, state: { playbackStation: { website: 'https://www.nogoumfm.net/live-radio-stream/' } } });
  vm.runInContext(pick(player, 'setPlayerStatus'), s);
  s.setPlayerStatus('dead');
  assert.equal($('player-dead-site').hidden, false);
  assert.equal($('player-dead-site').href, 'https://www.nogoumfm.net/live-radio-stream/');
  s.setPlayerStatus('connecting');
  assert.equal($('player-dead-site').hidden, true);
  s.state.playbackStation = { url: 'https://x.test/' };
  s.setPlayerStatus('dead');
  assert.equal($('player-dead-site').hidden, true);
});

test('a late pause event does not turn a failed station into a paused one', () => {
  assert.match(player, /if \(state\.playbackAttemptFailed && state\.playbackIndex >= state\.playbackSources\.length\) return;\n    clearSourceWatchdog/);
});
