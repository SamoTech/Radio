#!/usr/bin/env node
'use strict';
/* Acceptance for the deployed Kiwi bridge, one or two seats at most:
 * 1. audio through the bridge keeps running past the 45 s pending lease;
 * 2. the waterfall socket opens and draws;
 * 3. visitors who leave mid-connect free their seat after 45 s. */
const fs = require('node:fs'), https = require('node:https');
const SITE = process.env.RADIO_QA_BASE || 'https://samotech.github.io/Radio/';
const BRIDGE = 'https://radio-atlas-kiwi-bridge.ossam-hashim.workers.dev/kiwi/ws?receiver=';
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

function knock(receiver, leaveAfter) {
  return new Promise(resolve => {
    const started = Date.now(), done = (status, reason) => resolve({ status, reason, ms: Date.now() - started });
    const request = https.request(BRIDGE + encodeURIComponent(receiver.replace(/\/?$/, '/')), { agent: false, headers: { Origin: 'https://samotech.github.io',
      Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'cmFkaW8tYXRsYXMtcHJvYg==' } });
    if (leaveAfter) setTimeout(() => { request.destroy(); done('left', ''); }, leaveAfter);
    request.on('upgrade', (response, socket) => { socket.on('error', () => {}); socket.end(Buffer.from([0x88, 0x80, 0, 0, 0, 0])); setTimeout(() => socket.destroy(), 1500); done(101, 'open'); });
    request.on('response', response => { let body = ''; response.on('data', c => { body += c; }); response.on('end', () => done(response.statusCode, body.slice(0, 80))); });
    request.on('error', error => done('error', error.message)); request.end();
  });
}

async function main() {
  const { chromium } = require('playwright');
  const report = { audio: [], slow: null, seats: null };
  const rows = (await (await fetch(SITE + 'data/kiwisdr.json')).json()).receivers.filter(r => r.url.startsWith('http://') && r.ext_api > 0 && r.online && r.users < r.max_users - 1);
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const page = await (await browser.newContext({ locale: 'ar-EG', serviceWorkers: 'block', viewport: { width: 1280, height: 900 } })).newPage();
  const sockets = []; page.on('websocket', ws => { const s = { url: ws.url().replace(/lease=[^&]*/, 'lease=…'), frames: 0, open: true }; sockets.push(s); ws.on('framereceived', () => { s.frames++; }); ws.on('close', () => { s.open = false; }); });
  await page.goto(SITE, { waitUntil: 'domcontentloaded' });
  await page.locator('#mobile-nav-sdr, [data-tab="sdr"]').first().evaluate(b => b.click());
  await page.waitForFunction(() => window.RA_MODULES?.sdr && state.receivers.length > 100, null, { timeout: 30000 });
  const known = /ha2na|hg5acz|f4kiy|iz6byy|770net/, order = [...rows.filter(r => known.test(r.url)), ...rows.filter(r => !known.test(r.url) && !/proxy\.kiwisdr/.test(r.url)).sort((a, b) => (b.snr || 0) - (a.snr || 0))].slice(0, 12);
  const look = () => page.evaluate(() => { const d = RA_MODULES.sdr.kiwiDiagnostics(); return { receiver: d.receiver, frames: d.frames, samples: d.nonZeroSamples, failure: d.failureCode, close: d.closeCode, note: document.querySelector('[id^="kiwi-wf"][id*="status"], #kiwi-wf-note')?.textContent || '' }; });
  for (const target of order) {
    sockets.length = 0;
    await page.evaluate(x => { RA_MODULES.sdr.warmAudio(); RA_MODULES.sdr.openKiwiAudio(x.url, x.name); }, target);
    let first; for (let i = 0; i < 12 && !(first?.frames > 10); i++) { await wait(1000); first = await look(); }
    const same = first.receiver.replace(/\/$/, '') === target.url.replace(/\/$/, '');
    if (!same || !(first.frames > 10)) { await page.evaluate(() => RA_MODULES.sdr.closeKiwiAudio()); report.audio.push({ url: target.url, opened: false, failure: first.failure }); await wait(6000); continue; }
    const marks = [first]; for (let i = 0; i < 4; i++) { await wait(20000); marks.push(await look()); }
    await page.screenshot({ path: 'artifacts/listener-live-qa-bridge.png' });
    report.audio.push({ url: target.url, opened: true, frames: marks.map(m => m.frames), samples: marks.at(-1).samples, close: marks.at(-1).close, note: marks.at(-1).note, sockets: sockets.map(s => ({ ...s })) });
    await page.evaluate(() => RA_MODULES.sdr.closeKiwiAudio()); await wait(4000);
    report.audio.at(-1).closedAfter = sockets.every(s => !s.open); break;
  }
  await browser.close(); console.log('BRIDGE_AUDIO ' + JSON.stringify(report.audio));
  await wait(62000); // fresh rate window
  // A receiver that hangs while connecting makes "left mid-connect" certain.
  const tried = []; let slow;
  for (const r of rows.filter(r => !known.test(r.url)).slice(-60).filter((_, i) => i % 5 === 0)) { const k = await knock(r.url); tried.push([r.url, k.status, k.ms]); if (k.status === 502 && k.ms > 6000) { slow = r; break; } }
  report.slow = slow?.url || null; console.log('BRIDGE_SLOW ' + JSON.stringify(tried));
  if (slow) {
    await wait(62000);
    const steps = [];
    for (let i = 0; i < 2; i++) steps.push(await knock(slow.url, 2500));
    const ready = order.find(r => known.test(r.url)) || order[0];
    const left = Date.now();
    for (const at of [1000, 20000, 50000, 60000]) { await wait(Math.max(0, left + at - Date.now())); const k = await knock(ready.url); steps.push({ after: at / 1000, ...k }); }
    report.seats = steps; console.log('BRIDGE_SEATS ' + JSON.stringify(steps));
  }
  const ok = report.audio.find(a => a.opened);
  if (!ok || !(ok.frames.at(-1) > ok.frames.at(-2))) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
