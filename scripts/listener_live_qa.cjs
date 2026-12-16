#!/usr/bin/env node
'use strict';
/* Listener acceptance on the deployed site: official Egyptian stations, and the
 * easy SDR mode on real receivers. Signal figures are RF level only and never
 * identify a station. Read-only: one receiver at a time, closed after use. */
const fs = require('node:fs');
const BASE = process.env.RADIO_QA_BASE || 'https://samotech.github.io/Radio/';
const OUTPUT = 'artifacts/listener-live-qa';
// Egyptian channels, then empty 9 kHz neighbours for a noise reference.
const DIALS = [864, 819, 774, 711, 621, 558, 831, 720];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function listen(page, url, name) {
  await page.evaluate(({ url, name }) => play(url, name), { url, name });
  for (let second = 0; second < 32; second++) {
    await wait(1000);
    const now = await page.evaluate(() => { const a = document.querySelector('#audio');
      return { time: a.currentTime, paused: a.paused, status: document.querySelector('#player-status').textContent,
        source: state.playbackSources[state.playbackIndex] || '' }; });
    if (!now.paused && now.time > 1.5) return { status: 'PASS', seconds: second + 1, source: now.source };
    if (now.status.startsWith('✖')) return { status: 'FAIL', seconds: second + 1 };
  }
  return { status: 'FAIL', seconds: 32 };
}

async function sdr(page, id) {
  const row = { activity: id };
  await page.evaluate(() => document.querySelector('#sdr-mode-easy').click());
  await page.locator('[data-easy="' + id + '"]').click();
  const started = Date.now();
  while (Date.now() - started < 75000) {
    await wait(1000);
    Object.assign(row, await page.evaluate(() => { const d = RA_MODULES.sdr.kiwiDiagnostics();
      return { receiver: d.receiver, frames: d.frames, nonZero: d.nonZeroSamples, dbm: d.signalDbm, failure: d.failureCode,
        name: document.querySelector('#kiwi-easy-name').textContent, signal: document.querySelector('#kiwi-easy-signal-text').textContent }; }));
    if (row.frames > 20 && row.nonZero > 0) { row.status = 'PASS'; row.seconds = Math.round((Date.now() - started) / 1000); return row; }
  }
  row.status = 'FAIL';
  return row;
}

async function main() {
  const { chromium } = require('playwright');
  fs.mkdirSync(OUTPUT, { recursive: true });
  const report = { run: new Date().toISOString(), site: BASE, stations: [], sdr: [], dials: [], errors: [] };
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const context = await browser.newContext({ locale: 'ar-EG', timezoneId: 'Africa/Cairo', viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
    const page = await context.newPage();
    page.on('pageerror', error => report.errors.push(error.message));
    for (const host of ['googletagmanager.com', 'abacus.jasoncameron.dev']) await page.route('**/' + host + '/**', route => route.abort());
    const started = Date.now();
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.locator('#grid-fm .station-group').first().waitFor({ timeout: 30000 });
    report.firstStationsMs = Date.now() - started;
    report.downloaded = await page.evaluate(() => performance.getEntriesByType('resource').filter(r => r.name.includes('/data/'))
      .map(r => [r.name.split('/data/')[1], r.transferSize]));
    await page.screenshot({ path: OUTPUT + '/home.png' });
    await page.evaluate(() => loadCountry('EG'));
    const rows = await page.evaluate(() => state.fm.filter(s => s.cc === 'EG' && isOfficialStation(s) && !isDmEmbed(s.url) || /nogoum fm 100|nile fm|9090 fm/i.test(s.name))
      .map(s => ({ name: s.name, url: s.url })));
    for (const row of rows.slice(0, 8)) {
      const outcome = { ...row, ...(await listen(page, row.url, row.name)) };
      report.stations.push(outcome);console.log('STATION ' + JSON.stringify(outcome));
    }
    await page.evaluate(() => document.querySelector('#audio').pause());
    await page.locator('#mobile-nav-sdr').click();
    await page.waitForFunction(() => window.RA_MODULES?.['sdr-easy'] && state.receivers.length > 100 && state.eibi.length, null, { timeout: 30000 });
    for (const id of ['egypt', 'ham', 'time']) {
      const row = await sdr(page, id);
      report.sdr.push(row);console.log('SDR ' + JSON.stringify(row));
      await page.screenshot({ path: OUTPUT + '/sdr-' + id + '.png' });
      if (id === 'egypt' && row.status === 'PASS') for (const khz of DIALS) {
        const levels = [];
        await page.evaluate(f => RA_MODULES.sdr.tuneKiwi(f, 'am', '9'), khz);
        await wait(2500);
        for (let i = 0; i < 16; i++) { await wait(250); levels.push(await page.evaluate(() => RA_MODULES.sdr.kiwiDiagnostics().signalDbm)); }
        levels.sort((a, b) => a - b);
        report.dials.push({ khz, medianDbm: levels[8], min: levels[0], max: levels[15] });
        console.log('DIAL ' + JSON.stringify(report.dials.at(-1)));
      }
      await page.evaluate(() => document.querySelector('#kiwi-modal-close').click());
      await wait(3000);
    }
  } catch (error) { report.errors.push(String(error.message).slice(0, 400)); }
  finally { await browser.close(); fs.writeFileSync(OUTPUT + '/report.json', JSON.stringify(report, null, 2)); }
  console.log('LISTENER_SUMMARY ' + JSON.stringify({ firstStationsMs: report.firstStationsMs, downloaded: report.downloaded, errors: report.errors,
    stations: report.stations.filter(s => s.status === 'PASS').length + '/' + report.stations.length, sdr: report.sdr.filter(s => s.status === 'PASS').length + '/' + report.sdr.length }));
  // Third-party outages are evidence, not a code failure; page errors are.
  if (report.errors.length || !report.sdr.some(s => s.status === 'PASS')) process.exitCode = 1;
}
main();
