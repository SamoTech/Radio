const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const source = readFileSync(require('node:path').join(__dirname, '../js/analytics.js'), 'utf8');
const id = 'G-Q0JDCHJVJL';
const key = 'oh.hub.analytics.v1';
const legacy = 'radio-atlas-analytics-v1';
const advertising = ['ad_storage', 'ad_user_data', 'ad_personalization'];

function boot(saved = {}, storageUnavailable = false, opts = {}) {
  const controls = [];
  const scripts = [];
  const listeners = {};
  const notifications = [];
  const preferences = new Map(Object.entries(saved));
  const window = { addEventListener(type, fn) { listeners[type] = fn; } };
  const document = {
    referrer: 'referrer' in opts ? opts.referrer : 'https://www.example.test/?secret=hidden#also-hidden',
    addEventListener() {},
    documentElement: { lang: 'en' },
    createElement(type) {
      const node = { append() {}, setAttribute() {}, addEventListener(_, fn) { this.click = fn; } };
      if (type === 'button') controls.push(node);
      return node;
    },
    querySelector() { return { append() {} }; },
    head: { append(script) { scripts.push(script); } }
  };
  runInNewContext(source, {
    window, document, URL, URLSearchParams,
    location: {
      origin: 'https://ossama-hashim.cv',
      pathname: '/tools/radio/',
      search: 'search' in opts ? opts.search : '?private=secret',
      hash: '#hidden'
    },
    localStorage: {
      getItem(name) { if (storageUnavailable) throw Error('blocked'); return preferences.get(name) ?? null; },
      setItem(name, value) { if (storageUnavailable) throw Error('blocked'); preferences.set(name, value); }
    },
    dispatchEvent(event) { notifications.push(event.type); },
    CustomEvent: class { constructor(type) { this.type = type; } },
    MutationObserver: class { observe() {} }
  });
  return { window, controls, scripts, preferences, notifications,
    commands: () => Array.from(window.dataLayer, row => Array.from(row)),
    storage(value) { listeners.storage({ key, newValue: value }); }
  };
}

function latestConsent(h) {
  return h.commands().filter(row => row[0] === 'consent').at(-1)[2].analytics_storage;
}

function assertSinglePrivacySafeTag(h) {
  const commands = h.commands();
  assert.equal(commands[0][0], 'consent');
  assert.equal(commands[0][1], 'default');
  assert.equal(commands[0][2].analytics_storage, 'denied');
  for (const field of advertising) assert.equal(commands[0][2][field], 'denied');
  for (const row of commands.filter(c => c[0] === 'consent')) {
    for (const field of advertising) assert.notEqual(row[2][field], 'granted');
  }
  const configurations = commands.filter(row => row[0] === 'config');
  assert.equal(configurations.length, 1);
  const config = configurations[0];
  assert.equal(config[1], id);
  assert.equal(config[2].cookie_prefix, 'oh');
  assert.equal(config[2].cookie_domain, 'none');
  assert.equal(config[2].cookie_path, '/');
  assert.equal(config[2].send_page_view, true);
  assert.equal(config[2].allow_google_signals, false);
  assert.equal(config[2].allow_ad_personalization_signals, false);
  assert.equal(config[2].page_location, 'https://ossama-hashim.cv/tools/radio/');
  assert.equal(config[2].page_referrer, 'https://www.example.test/');
  assert.equal(commands.find(row => row[0] === 'set' && row[1] === 'ads_data_redaction')[2], true);
  assert.equal(commands.find(row => row[0] === 'set' && row[1] === 'url_passthrough')[2], false);
  assert.equal(h.scripts.length, 1);
  assert.equal(h.scripts[0].src, 'https://www.googletagmanager.com/gtag/js?id=' + id);
}

test('Advanced mode loads one tag for cookieless measurement while analytics and ads storage are denied', () => {
  const h = boot();
  assertSinglePrivacySafeTag(h);
  assert.equal(latestConsent(h), 'denied');
  assert.equal(h.commands().filter(row => row[0] === 'consent' && row[1] === 'update').length, 0);
  h.controls[1].click();
  assert.equal(h.preferences.get(key), 'no');
  assert.equal(h.preferences.get(legacy), 'no');
  assert.equal(latestConsent(h), 'denied');
  assertSinglePrivacySafeTag(h);
});

test('allow, repeat, withdraw and cross-tab choice update consent without a duplicate tag or advert grant', () => {
  const h = boot();
  h.controls[0].click();
  h.controls[0].click();
  assert.equal(h.preferences.get(key), 'yes');
  assert.equal(latestConsent(h), 'granted');
  assertSinglePrivacySafeTag(h);
  h.controls[1].click();
  assert.equal(h.preferences.get(key), 'no');
  assert.equal(h.preferences.get(legacy), 'no');
  assert.equal(latestConsent(h), 'denied');
  assert.deepEqual(h.notifications, ['oh-consent', 'oh-consent', 'oh-consent']);
  h.storage('yes');
  assert.equal(latestConsent(h), 'granted');
  h.storage('no');
  assert.equal(latestConsent(h), 'denied');
  assertSinglePrivacySafeTag(h);
});

test('only allowlisted events are queued and denial is still in force during cookieless measurement', () => {
  const h = boot();
  h.window.radioAtlasTrack('station_play');
  h.window.radioAtlasTrack('unknown_event');
  assert.deepEqual(h.commands().filter(row => row[0] === 'event'), [['event', 'station_play']]);
  assert.equal(latestConsent(h), 'denied');
  h.controls[0].click();
  h.window.radioAtlasTrack('station_play');
  h.controls[1].click();
  h.window.radioAtlasTrack('station_play');
  assert.equal(h.commands().filter(row => row[0] === 'event').length, 3);
  assert.equal(latestConsent(h), 'denied');
  assertSinglePrivacySafeTag(h);
});

for (const [name, saved, expected] of [
  ['saved shared consent', { [key]: 'yes' }, 'granted'],
  ['saved shared refusal', { [key]: 'no' }, 'denied'],
  ['legacy consent migration', { [legacy]: 'yes' }, 'granted'],
  ['explicit shared refusal beats old consent', { [key]: 'no', [legacy]: 'yes' }, 'denied'],
  ['explicit shared consent beats old refusal', { [key]: 'yes', [legacy]: 'no' }, 'granted']
]) {
  test(name + ': deny by default and restore only the valid choice before measurement', () => {
    const h = boot(saved);
    assertSinglePrivacySafeTag(h);
    assert.equal(latestConsent(h), expected);
    const commands = h.commands();
    const configIndex = commands.findIndex(row => row[0] === 'config');
    const grantIndex = commands.findIndex(row => row[0] === 'consent' && row[1] === 'update' && row[2].analytics_storage === 'granted');
    if (expected === 'granted') assert.ok(grantIndex > 0 && grantIndex < configIndex);
    else assert.equal(grantIndex, -1);
  });
}

test('storage unavailable remains denied, one tag, no obsolete property', () => {
  const h = boot({}, true);
  assert.equal(latestConsent(h), 'denied');
  assertSinglePrivacySafeTag(h);
  assert.doesNotMatch(source, /G-1NG4ZXNVGD/);
});

test('page_location preserves allowed UTM and click-ID params while stripping unrelated params and hash', () => {
  const search = '?utm_source=google&private=secret&utm_medium=cpc&token=xyz&utm_campaign=launch&utm_term=radio&utm_content=hero&gclid=g1&fbclid=f2&msclkid=m3&email=user@example.com';
  const h = boot({}, false, { search });
  const config = h.commands().find(row => row[0] === 'config')[2];
  assert.equal(
    config.page_location,
    'https://ossama-hashim.cv/tools/radio/?utm_source=google&utm_medium=cpc&utm_campaign=launch&utm_term=radio&utm_content=hero&gclid=g1&fbclid=f2&msclkid=m3'
  );
});

test('page_location strips all non-attribution params cleanly without trailing question mark', () => {
  const h = boot({}, false, { search: '?token=secret&play=https://stream.test/live' });
  const config = h.commands().find(row => row[0] === 'config')[2];
  assert.equal(config.page_location, 'https://ossama-hashim.cv/tools/radio/');
});

test('page_referrer sends origin only for http/https referrers and empty string otherwise', () => {
  for (const [referrer, expected] of [
    ['https://www.google.com/search?q=cairo+radio#top', 'https://www.google.com/'],
    ['http://ref.example.org:8080/deep/path?secret=1', 'http://ref.example.org:8080/'],
    ['', ''],
    ['javascript:alert(1)', ''],
    ['about:blank', ''],
    ['not-a-valid-url', '']
  ]) {
    const h = boot({}, false, { referrer });
    const config = h.commands().find(row => row[0] === 'config')[2];
    assert.equal(config.page_referrer, expected, `referrer=${referrer}`);
  }
});
