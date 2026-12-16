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
  const sockets = []; page.on('websocket', ws => { const s = { texts: [], url: ws.url().replace(/lease=[^&]*/, 'lease=…'), frames: 0, open: true }; sockets.push(s); ws.on('framereceived', f => { s.frames++; if (s.texts.length < 40) { const x = Buffer.from(f.payload).toString('latin1'); if (x.startsWith('MSG ')) s.texts.push(x.slice(4, 60)); } }); ws.on('close', () => { s.open = false; }); });
  await page.goto(SITE, { waitUntil: 'domcontentloaded' });
  await page.locator('#mobile-nav-sdr, [data-tab="sdr"]').first().evaluate(b => b.click());
  await page.waitForFunction(() => window.RA_MODULES?.sdr && state.receivers.length > 100, null, { timeout: 30000 });
  const known = /ha2na|hg5acz|f4kiy|iz6byy|770net/, order = [...rows.filter(r => known.test(r.url)), ...rows.filter(r => !known.test(r.url) && !/proxy\.kiwisdr/.test(r.url)).sort((a, b) => (b.snr || 0) - (a.snr || 0))].slice(0, 12);
  // Who closed, when and why: each receiver with and without the waterfall.
  const codes = [];
  await page.exposeFunction('raClosed', (url, code, reason, seconds) => { codes.push({ kind: url.includes('/kiwi/wf') ? 'wf' : 'snd', code, reason, seconds }); });
  await page.evaluate(() => { const Real = window.WebSocket; window.__noWf = false;
    window.WebSocket = class extends Real { constructor(url, p) { super(url, p); const t = Date.now(); this.addEventListener('close', e => window.raClosed(String(url), e.code, e.reason, Math.round((Date.now() - t) / 1000))); }
      send(x) { if (window.__noWf && x === 'SET wf_lease') return; super.send(x); } }; });
  const listenOnce = async (target, noWf) => {
    sockets.length = 0; codes.length = 0;
    await page.evaluate(({ x, noWf }) => { window.__noWf = noWf; RA_MODULES.sdr.warmAudio(); RA_MODULES.sdr.openKiwiAudio(x.url, x.name); }, { x: target, noWf });
    const row = { url: target.url, waterfall: !noWf, frames: 0 }; const mine = () => sockets.filter(s => s.url.includes(encodeURIComponent(target.url)));
    for (let s = 0; s < 110; s++) { await wait(1000); const snd = mine().find(x => x.url.includes('/kiwi/ws')); if (s > 11 && !(snd?.frames > 10)) break; if (snd && !snd.open) break; }
    row.snd = mine().filter(x => x.url.includes('/kiwi/ws')).map(x => [x.frames, x.open]); row.wf = mine().filter(x => x.url.includes('/kiwi/wf')).map(x => [x.frames, x.open]);
    row.wfSaid = mine().filter(x => x.url.includes('/kiwi/wf')).flatMap(x => x.texts).filter(x => !/^load_/.test(x)); row.status = await page.locator('#kiwi-waterfall-status').textContent(); row.closedByPeer = codes.slice(); row.held75s = !!row.snd[0]?.[1] && row.snd[0][0] > 1500;
    await page.evaluate(() => RA_MODULES.sdr.closeKiwiAudio()); await wait(9000); return row;
  };
  const pick = rx => rows.find(r => rx.test(r.url));
  for (const [rx, noWf] of [[/ha2na/, false], [/n4ldr/, false], [/il38\.ddns/, false], [/ha2na/, false]]) {
    const target = pick(rx); if (!target) continue;
    const row = await listenOnce(target, noWf); report.audio.push({ ...row, opened: row.snd[0]?.[0] > 10 }); console.log('BRIDGE_AUDIO ' + JSON.stringify(row));
  }
  await browser.close();
  if (!report.audio.some(a => a.held75s)) process.exitCode = 1;
  if (!process.env.SKIP_SEATS) await wait(62000); // fresh rate window
  // A receiver that hangs while connecting makes "left mid-connect" certain.
  if (process.env.SKIP_SEATS) return;
  const tried = []; let slow;
  for (const r of rows.filter(r => !/proxy\.kiwisdr/.test(r.url) && !/ha2na|il38|n4ldr/.test(r.url)).sort((a, b) => /f4kiy|hg5acz/.test(b.url) - /f4kiy|hg5acz/.test(a.url)).slice(0, 18)) { const k = await knock(r.url); tried.push([r.url, k.status, k.ms]); if (k.status === 502 && k.ms > 4000) { slow = r; break; } }
  report.slow = slow?.url || null; console.log('BRIDGE_SLOW ' + JSON.stringify(tried));
  if (slow) {
    await wait(62000);
    const steps = [];
    for (let i = 0; i < 2; i++) steps.push(await knock(slow.url, 2500));
    const ready = pick(/n4ldr/) || pick(/il38\.ddns/) || order[0];
    const left = Date.now();
    for (const at of [1000, 20000, 50000, 60000]) { await wait(Math.max(0, left + at - Date.now())); const k = await knock(ready.url); steps.push({ after: at / 1000, ...k }); }
    report.seats = steps; console.log('BRIDGE_SEATS ' + JSON.stringify(steps));
  }
  if (!report.audio.some(a => a.held75s)) process.exitCode = 1;
}
main().catch(error => { console.error(error); process.exitCode = 1; });
