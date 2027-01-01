'use strict';
/* UX-1 — official stations first, small files first, stable stream links,
   live reconnection and the SDR easy mode. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function app(overrides) {
  const scope = {
    console, Intl, URL, URLSearchParams, setTimeout, clearTimeout,
    document: { addEventListener() {}, getElementById: () => null },
    navigator: {}, localStorage: { getItem: () => null, setItem() {} },
    fetch: async () => { throw new Error('no network'); }, ...overrides
  };
  scope.window = scope;
  vm.createContext(scope);
  vm.runInContext(fs.readFileSync('js/app.js', 'utf8'), scope);
  vm.runInContext('(function(){'+fs.readFileSync('js/modules/health.mjs','utf8').replace('export function boot()', 'function boot()')+';boot();})();', scope);
  for (const name of ['renderFM', 'renderFav', 'renderEG', 'renderAR', 'renderRel', 'buildFMFacets', 'renderCatalogState',
    'renderHomeCountrySelect', 'initTrending', 'initResume', 'handleShareHash', 'preloadPlayer', 'loadStreamChecks']) scope[name] = () => {};
  return scope;
}

test('session tokens are removed and unrelated addresses stay untouched', () => {
  const { cleanStreamUrl } = app();
  assert.equal(cleanStreamUrl('https://stream-283.surfernetwork.com/abc123?zt=old.token'), 'https://stream.zeno.fm/abc123');
  assert.equal(cleanStreamUrl('http://stream-36.zeno.fm/abc123?zs=x'), 'https://stream.zeno.fm/abc123');
  assert.equal(cleanStreamUrl('http://n0c.radiojar.com/8s5u?rj-ttl=5&rj-tok=A'), 'https://stream.radiojar.com/8s5u');
  for (const url of ['https://edge.surfernetwork.com/abc', 'https://radio.test/live?zt=1', 'http://n0c.radiojar.com:8000/x']) {
    assert.equal(cleanStreamUrl(url), url);
  }
});

test('plain HTTP on the default port gets one secure attempt and keeps the external link', () => {
  const scope = app();
  assert.equal(scope.httpsTwin('http://radio.test/live'), 'https://radio.test/live');
  for (const url of ['http://radio.test:8000/live', 'http://10.1.2.3/live', 'https://radio.test/live']) assert.equal(scope.httpsTwin(url), '');
  const card = scope.cardFm(scope.normalizeFm({ name: 'A', url: 'http://radio.test/live' }, '', ''));
  assert.match(card, /data-url="https:\/\/radio\.test\/live"/);
  assert.match(card, /href="http:\/\/radio\.test\/live"/);
});

test('dialects and misspellings join one language; junk never becomes a filter', () => {
  const scope = app();
  for (const [raw, expected] of [['American English', 'english'], ['Español México', 'spanish'], ['Kurdish.', 'kurdish'],
    ['Portugues do Brasil', 'portuguese'], ['Ukranian', 'ukrainian'], ['Romania', 'romanian'], ['rare conlang', 'rare conlang']]) {
    assert.equal(scope.canonicalLanguage(raw), expected);
  }
});

test('boot downloads the first paint and one country, never the full catalog', async () => {
  const requests = [];
  const scope = app();
  scope.state.homeCountry = 'EG';
  scope.fetchJSON = async url => {
    requests.push(url);
    if (url.endsWith('countries_index.json')) return { countries: [{ cc: 'EG', n: 2, o: 1 }] };
    if (url.endsWith('eg.json')) return { stations: [{ name: 'B', url: 'https://b.test/', cc: 'EG', st: 'a' }] };
    return { stations: [{ name: 'A', url: 'https://a.test/', cc: 'EG', official: true }] };
  };
  await scope.bootCatalog();
  assert.deepEqual(requests.sort(), ['data/by_country/eg.json', 'data/countries_index.json', 'data/stations_start.json']);
  assert.deepEqual(Array.from(scope.state.fm, s => s.name), ['A', 'B']);
  assert.equal(scope.state.streamChecks['https://b.test/'].audio, true);
});

test('a missing listener catalog falls back to the full one', async () => {
  const scope = app();
  let full = 0;
  scope.fetchJSON = async () => { throw new Error('404'); };
  scope.ensureFullCatalog = async () => { full += 1; };
  await scope.bootCatalog();
  assert.equal(full, 1);
});

test('a failed country file can be retried', async () => {
  const scope = app();
  let calls = 0;
  scope.fetchJSON = async () => { calls += 1; if (calls === 1) throw new Error('offline'); return { stations: [{ name: 'A', url: 'https://a.test/', cc: 'SA' }] }; };
  await assert.rejects(scope.loadShard('SA'));
  assert.equal(await scope.loadShard('SA'), 1);
  assert.equal(await scope.loadShard('../secret'), 0);
  assert.equal(calls, 2);
});

test('the full catalog keeps official marks and backup mounts already loaded', async () => {
  const scope = app();
  scope.renderCatalog = rows => { scope.state.fm = rows; };
  scope.state.fm = scope.catalogStations([{ name: 'A', url: 'https://a.test/', cc: 'SA', official: true, fallbacks: ['https://a2.test/'] }]);
  await scope.finishStations([{ name: 'A', url: 'https://a.test/', cc: 'SA' }, { name: 'B', url: 'https://b.test/', cc: 'SA' }]);
  assert.equal(scope.state.fm.length, 2);
  assert.equal(scope.state.fm[0].official, true);
  assert.deepEqual(Array.from(scope.state.fm[0].fallbacks), ['https://a2.test/']);
});

test('each filter loads only what it needs, and data saver skips the full catalog', () => {
  const run = (filters, saver) => {
    const scope = app(), log = [];
    scope.state.dataSaver = saver === true;
    scope.state.fmFilters = { q: '', country: '', language: '', tag: '', chip: '', ...filters };
    scope.loadCountry = cc => log.push(cc);
    scope.loadShards = names => log.push(names.length === 1 ? names[0] : 'arab');
    scope.ensureFullCatalog = () => log.push('full');
    scope.quickLiveSearch = () => log.push('live');
    scope.loadForFilters();
    return log;
  };
  assert.deepEqual(run({ country: 'SA' }), ['SA']);
  assert.deepEqual(run({ chip: 'quran' }), ['religion']);
  assert.deepEqual(run({ chip: 'arabic' }), ['arab']);
  assert.deepEqual(run({ q: 'nile' }), ['live', 'full']);
  assert.deepEqual(run({ q: 'nile' }, true), ['live']);
  assert.deepEqual(run({ chip: 'fav' }), []);
});

test('a country view groups stations with recent evidence before official failures', () => {
  const scope = app();
  const rows = scope.catalogStations([{ name: 'Private', url: 'https://p.test/', cc: 'SA' }, { name: 'State', url: 'https://s.test/', cc: 'SA', official: true }]);
  const stamp=new Date().toISOString();
  scope.state.streamChecks = { 'https://p.test/': { alive: true,checkedAt:stamp }, 'https://s.test/': { alive: false,checkedAt:stamp } };
  const sorted = scope.fmAliveSort(rows);
  assert.deepEqual(Array.from(sorted, s => s.name), ['Private', 'State']);
  const html = scope.groupedCards(sorted, sorted, true);
  assert.ok(html.indexOf('محطات لها دليل حديث') < html.indexOf('Private'));
  assert.ok(html.indexOf('Private') < html.indexOf('State'));
});

/* ---- player ---- */
function player() {
  const listeners = {}, timers = [];
  const element = () => ({ hidden: false, textContent: '', classList: { toggle() {}, add() {}, remove() {}, contains: () => false },
    setAttribute() {}, removeAttribute() {}, getAttribute: () => null, addEventListener() {}, focus() {}, style: {} });
  const nodes = {};
  const audio = { ...element(), paused: true, ended: false, currentTime: 5, src: '', plays: 0,
    addEventListener: (name, fn) => { (listeners[name] = listeners[name] || []).push(fn); },
    canPlayType: () => '', load() {}, pause() { if (!this.paused) { this.paused = true; this.pausePending = true; } },
    play() { this.paused = false; this.plays += 1; return Promise.resolve(); } };
  const scope = {
    console, URL, Date, Math, Promise, RA_MODULES: {}, STREAM_PROXY: '', clearInterval() {}, setInterval() { return 1; },
    setTimeout: (fn, ms) => { timers.push({ fn, ms, live: true }); return timers.length; },
    clearTimeout: id => { if (timers[id - 1]) timers[id - 1].live = false; },
    requestAnimationFrame: () => 1, cancelAnimationFrame() {}, localStorage: { getItem: () => null, setItem() {} },
    navigator: { onLine: true }, document: { addEventListener() {}, querySelectorAll: () => [] },
    $: id => id === 'audio' ? audio : (nodes[id] = nodes[id] || Object.assign(element(), { hidden: /modal/.test(id) })),
    t: key => key, esc: x => x, ic: x => x, toast() {}, applyI18n() {}, raMergeStr() {}, isHlsUrl: () => false, flagOf: () => '', regionName: () => '',
    updateDocTitle() {}, renderQuickBar() {}, stationArtwork: () => '', visitorCounterRequest: async () => {}, coarsePlaybackError: () => 'x', isDataSaver: () => false,
    state: { playbackSources: ['https://a.test/', 'https://b.test/'], playbackIndex: 0, playbackGeneration: 1, playbackStation: { url: 'https://a.test/', fallbacks: [] }, favs: {}, fm: [], playerVolume: 100 }
  };
  scope.window = scope;scope.addEventListener = (name, fn) => { listeners['window:' + name] = [fn]; };
  vm.createContext(scope);
  vm.runInContext(fs.readFileSync('js/modules/player.mjs', 'utf8').replace('export function boot()', 'function boot()'), scope);
  scope.boot();
  const emit = name => (listeners[name] || []).forEach(fn => fn.call(audio));
  const fire = ms => { const timer = timers.find(x => x.live && x.ms === ms); assert.ok(timer, 'timer ' + ms); timer.live = false; timer.fn(); };
  return { scope, audio, emit, fire, timers, status: () => nodes['player-status'].textContent };
}

test('our own pause between sources cannot cancel the dead-source watchdog', () => {
  const p = player();
  p.scope.startCurrentPlayback(1);p.emit('playing');
  p.scope.state.playbackGeneration = 2;
  p.scope.startCurrentPlayback(2);
  assert.equal(p.audio.pausePending, true);
  p.emit('pause');
  assert.ok(p.timers.some(x => x.live && x.ms === 9000), 'the watchdog must survive the late pause event');
});

test('a silent live stream reconnects on the same source, then moves to a backup', () => {
  const p = player();
  p.scope.startCurrentPlayback(1);p.emit('playing');p.emit('waiting');
  p.fire(10000);
  assert.equal(p.status(), 'player_status_reconnecting');
  for (const delay of [2000, 5000, 12000]) {
    p.fire(delay);
    assert.equal(p.audio.src, 'https://a.test/');
    p.scope.failCurrentPlayback(1, 'network', 'https://a.test/');
  }
  assert.equal(p.audio.src, 'https://b.test/');
});

test('audio that keeps advancing is never interrupted, and a listener pause stops recovery', () => {
  const p = player();
  p.scope.startCurrentPlayback(1);p.emit('playing');p.emit('stalled');
  p.audio.currentTime = 15;
  const plays = p.audio.plays;
  p.fire(10000);
  assert.equal(p.audio.plays, plays);
  p.emit('waiting');p.audio.pause();p.emit('pause');
  assert.equal(p.status(), 'player_status_paused');
  assert.ok(!p.timers.some(x => x.live && x.ms === 10000));
});

/* ---- SDR easy mode ---- */
const easySource = fs.readFileSync('js/modules/sdr-easy.mjs', 'utf8').replace('export function boot()', 'function boot()');
function easy() { const scope = vm.createContext({ console, Math, Object }); vm.runInContext(easySource, scope); return scope; }

test('easy mode picks a receiver that covers the frequency, has a seat and is near the signal', () => {
  const { easyRank, easyActivity } = easy();
  const row = (url, gps, extra) => ({ url, gpsCoords: gps, users: 0, maxUsers: 4, snr: 20, bandRange: [0, 30000], ...extra });
  const rows = [row('far', [-33, 151]), row('full', [35, 33], { users: 4 }), row('narrow', [35, 33], { bandRange: [3000, 30000] }), row('near', [34.7, 33])];
  const area = easyActivity('egypt', 12).area;
  assert.deepEqual(Array.from(easyRank(rows, 864, area, () => false, []), r => r.url), ['near', 'far']);
  assert.equal(easyRank(rows, 864, area, () => false, ['near'])[0].url, 'far');
});

test('a named Cairo station never opens on a receiver that hears something else', () => {
  const { easyRank, easyActivity } = easy();
  const row = (url, gps) => ({ url, gpsCoords: gps, users: 0, maxUsers: 4, snr: 20, bandRange: [0, 30000] });
  const egypt = easyActivity('egypt', 12);
  const rows = [row('cyprus', [34.76, 32.53]), row('hungary', [47.75, 18.7]), row('unknown', null)];
  assert.deepEqual(Array.from(easyRank(rows, 864, egypt.area, () => false, [], egypt.reach), r => r.url), ['cyprus']);
  assert.equal(easyRank(rows, 864, egypt.area, () => false, ['cyprus'], egypt.reach).length, 0);
  const sdrSource = fs.readFileSync('js/modules/sdr.mjs', 'utf8');
  assert.match(sdrSource, /if \(preferred === false\) return null;/);
  assert.deepEqual(Array.from(egypt.items, x => x.f), [864, 819, 774, 711], 'player.mjs refers to these by index');
});

test('Maspero cards play the official web stream or offer medium wave, and never a Dailymotion manifest', () => {
  const player = fs.readFileSync('js/modules/player.mjs', 'utf8');
  const scope = vm.createContext({ String });
  vm.runInContext(player.match(/function dmVideoUrl[\s\S]*?\n}/)[0] + player.match(/var DM_AUDIO[\s\S]*?function dmVideoId.*/)[0], scope);
  assert.equal(vm.runInContext("DM_AUDIO[dmVideoId('https://www.dailymotion.com/video/x84wyku')]", scope), 'https://stream.radiojar.com/8s5u5tpdtwzuv');
  assert.equal(vm.runInContext("DM_MEDIUM_WAVE[dmVideoId('https://www.dailymotion.com/video/x8n6dt3')]", scope), 1);
  assert.equal(vm.runInContext("DM_MEDIUM_WAVE[dmVideoId('https://www.dailymotion.com/video/x8n6dpk')]", scope), undefined);
  assert.doesNotMatch(player, /dmcdn|player\/metadata/);
});

test('an empty catalog that is still loading never says there are no matching stations', () => {
  const app = fs.readFileSync('js/app.js', 'utf8');
  assert.match(app, /if \(!state\.fm\.length && !state\.catalogFailed\) \{[\s\S]{0,220}renderSkeleton\(\)/);
  const html = fs.readFileSync('index.html', 'utf8');
  for (const file of ['stations_start', 'countries_index']) assert.ok(html.includes('rel="preload" href="data/' + file + '.json" as="fetch" crossorigin'));
});

test('every easy activity is tunable and ham follows day and night', () => {
  const { easyActivity } = easy();
  for (const id of ['egypt', 'mw', 'ham', 'air', 'time']) for (const hour of [2, 12]) {
    for (const item of easyActivity(id, hour).items) {
      assert.ok(item.f >= 10 && item.f <= 30000 && ['am', 'usb', 'lsb'].includes(item.m) && item.ar && item.en);
    }
  }
  assert.equal(easyActivity('ham', 12).items[0].m, 'usb');
  assert.equal(easyActivity('ham', 23).items[0].m, 'lsb');
});

test('the on-air list keeps broadcasts on the schedule now, Arabic first', () => {
  const { easyOnAir } = easy();
  const rows = [{ f: 9000, e: '1000', n: 'G | World Radio | E | ME' }, { f: 12000, e: '1000', n: 'ALG | Ifrikya FM | A | NAf' },
    { f: 9500, e: '1000', n: 'ALG | Ifrikya FM | A | NAf' }, { f: 7000, e: '1000', n: 'J | Far Radio | E | SAm' }, { f: 8000, e: '1000', n: 'G | Off Radio | E | ME', off: true }];
  assert.deepEqual(Array.from(easyOnAir(rows, x => !x.off, 9), x => x.en), ['Ifrikya FM', 'World Radio']);
});

test('easy mode keeps every advanced control in the page', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  for (const id of ['sdr-mode-pro', 'sdr-pro', 'kiwi-easy-more', 'kiwi-freq', 'kiwi-mode', 'kiwi-bandwidth', 'kiwi-agc', 'kiwi-scan', 'kiwi-memory-save', 'kiwi-waterfall', 'grid-direct', 'owrx-freq']) {
    assert.equal(html.split('id="' + id + '"').length, 2, id);
  }
});
