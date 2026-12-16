#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const { setTimeout: wait } = require('node:timers/promises');

const BASE = process.env.RADIO_QA_BASE || 'https://samotech.github.io/Radio/';
const OUTPUT = 'artifacts/fm-live-qa';
const FIXED = [
  ['Nogoum FM', /Nogoum FM/i],
  ['BBC World Service', /^BBC World Service$/i],
  ['France Inter', /^France Inter$/i],
  ['Deutschlandfunk', /^Deutschlandfunk$/i],
  ['Monte Carlo Doualiya', /Monte Carlo Doualiya/i],
  ['Radio Mars', /Radio Mars/i],
  ['Al Jazeera Audio', /Al Jazeera Audio/i],
];

function eligible(row) {
  return /^[A-Z]{2}$/.test(row.cc) && row.cc !== 'IL'
    && row.name && row.url.startsWith('https://') && !row.url.includes('dailymotion.com');
}

function rotatedStations(rows, excluded, day, limit = 6) {
  const pool = rows.filter(row => eligible(row) && !excluded.has(row.url));
  const countries = new Set();
  const hosts = new Set();
  const picked = [];
  const start = (day * 97) % Math.max(1, pool.length);
  for (let i = 0; i < pool.length && picked.length < limit; i++) {
    const row = pool[(start + i) % pool.length];
    const host = new URL(row.url).hostname;
    if (countries.has(row.cc) || hosts.has(host)) continue;
    countries.add(row.cc);
    hosts.add(host);
    picked.push(row);
  }
  return picked;
}

function mediaSnapshot(audio) {
  const current = state.playbackSources[state.playbackIndex];
  return {
    url: state.playbackStation?.url,
    source: current,
    time: audio.currentTime,
    readyState: audio.readyState,
    paused: audio.paused,
    decodedBytes: audio.webkitAudioDecodedByteCount ?? null,
    error: audio.error?.code ?? null,
    exhausted: state.playbackSources.length > 0 && state.playbackIndex >= state.playbackSources.length,
  };
}

async function probe(page, row, kind) {
  const result = { kind, name: row.name, country: row.cc, primary: row.url };
  const failedRequests = new Set();
  const onFailure = request => {
    if (request.resourceType() === 'media') failedRequests.add(request.failure()?.errorText);
  };
  let blocked = 0;
  const blockPrimary = route => {
    blocked++;
    return route.abort('failed');
  };
  const primaryMatcher = url => url.href === row.url;
  page.on('requestfailed', onFailure);
  const audio = page.locator('#audio');
  try {
    if (kind === 'fallback') await page.route(primaryMatcher, blockPrimary);
    await page.locator('#qfm').fill(row.name);
    const button = page.locator('#grid-fm .station-card[data-station-url='
      + JSON.stringify(row.url) + '] button.play').first();
    result.stage = 'station_card';
    await button.waitFor({ state: 'visible', timeout: 5000 });
    // Record the actual click in the page, excluding locator actionability and search.
    await button.evaluate(el => {
      el.addEventListener('click', () => { window.fmQaClick = performance.now(); }, { once: true });
    });
    result.stage = 'audio_start';
    await button.click({ timeout: 5000 });
    const handle = await page.waitForFunction(url => {
      const el = document.querySelector('#audio');
      if (state.playbackStation?.url !== url) return false;
      if (state.playbackIndex >= state.playbackSources.length) return { exhausted: true };
      if (el.paused || el.readyState < 2) return false;
      return { time: el.currentTime, elapsedMs: Math.round(performance.now() - window.fmQaClick),
        source: state.playbackSources[state.playbackIndex] };
    }, row.url, { timeout: 32000 });
    const first = await handle.jsonValue();
    await handle.dispose();
    if (first.exhausted) throw new Error('All playback sources failed');
    result.firstPlaybackMs = first.elapsedMs;
    result.stage = 'audio_progress';
    await wait(850);
    const current = await audio.evaluate(mediaSnapshot);
    Object.assign(result, {
      source: current.source, advancedSeconds: Number((current.time - first.time).toFixed(3)),
      decodedAudioBytes: current.decodedBytes, usedFallback: current.source !== row.url,
      blockedPrimaryRequests: blocked, mediaError: current.error,
    });
    if (current.url !== row.url || current.source !== first.source || current.paused
        || current.readyState < 2 || current.error || current.time - first.time < 0.2) {
      throw new Error('Playback did not keep advancing on the selected source');
    }
    if (kind === 'fallback' && (!blocked || !row.fallbacks.includes(current.source))) {
      throw new Error('The player did not switch from the blocked primary to its listed backup');
    }
    result.status = 'PASS';
  } catch (error) {
    result.status = 'FAIL';
    result.error = String(error.message).split('\n')[0].slice(0, 220);
    result.player = await audio.evaluate(mediaSnapshot).catch(() => null);
  } finally {
    page.off('requestfailed', onFailure);
    result.requestFailures = [...failedRequests].filter(Boolean);
    await audio.evaluate(el => el.pause()).catch(() => {});
    if (kind === 'fallback') await page.unroute(primaryMatcher, blockPrimary);
  }
  console.log('FM_RESULT ' + JSON.stringify(result));
  return result;
}

async function main() {
  const { chromium } = require('playwright');
  const report = { startedAt: new Date().toISOString(), site: BASE, results: [] };
  fs.mkdirSync(OUTPUT, { recursive: true });
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({
      locale: 'ar-EG', viewport: { width: 390, height: 844 }, serviceWorkers: 'block',
    });
    const page = await context.newPage();
    await page.route('**/googletagmanager.com/**', route => route.abort());
    await page.route('**/abacus.jasoncameron.dev/**', route => route.abort());
    const response = await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 30000 });
    if (!response?.ok()) throw new Error('Radio Atlas did not return HTTP success');
    await page.waitForFunction(() => window.state?.fm?.length > 100, null, { timeout: 90000 });
    // Since v111 the first visit loads one country; this check needs every row.
    await page.evaluate(() => ensureFullCatalog());
    await page.waitForFunction(() => state.fmFull, null, { timeout: 90000 });
    await page.locator('#mobile-nav-explore').click({ timeout: 15000 });
    const rows = await page.evaluate(() => state.fm.map(({ name, url, cc, official, fallbacks }) =>
      ({ name, url, cc, official, fallbacks })));
    report.catalogCount = rows.length;
    const fixed = [];
    for (const [name, pattern] of FIXED) {
      const matches = rows.filter(row => eligible(row) && pattern.test(row.name));
      const row = matches.find(entry => entry.official) || matches[0];
      if (row) fixed.push(row);
      else report.results.push({ kind: 'fixed', name, status: 'FAIL', stage: 'missing_catalog_entry' });
    }
    for (const row of fixed) report.results.push(await probe(page, row, 'fixed'));
    const day = Math.floor(Date.parse(report.startedAt) / 86400000);
    const rotation = rotatedStations(rows, new Set(fixed.map(row => row.url)), day);
    for (const row of rotation) report.results.push(await probe(page, row, 'rotating'));
    const dlf = fixed.find(row => row.name === 'Deutschlandfunk' && row.fallbacks.length);
    if (dlf) report.results.push(await probe(page, dlf, 'fallback'));
    else report.results.push({ kind: 'fallback', name: 'Deutschlandfunk', status: 'FAIL',
      stage: 'missing_catalog_fallback' });
  } catch (error) {
    report.error = error.message;
  } finally {
    await browser.close();
    fs.writeFileSync(OUTPUT + '/report.json', JSON.stringify(report, null, 2) + '\n');
  }
  const failures = report.results.filter(row => row.status !== 'PASS');
  console.log('FM_SUMMARY ' + JSON.stringify({
    catalogCount: report.catalogCount, checks: report.results.length, failures: failures.length,
    requiredFailures: failures.filter(row => row.kind !== 'rotating').length, error: report.error,
  }));
  if (report.error || failures.some(row => row.kind !== 'rotating')) process.exitCode = 1;
}

module.exports = { rotatedStations };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
