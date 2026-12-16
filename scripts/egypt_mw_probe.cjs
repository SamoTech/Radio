#!/usr/bin/env node
'use strict';
/* Which receivers really hear Egyptian medium wave?
 * Signal strength cannot name a station, so 864 kHz is compared with the
 * official Quran Radio web stream: the loudness pattern of both recordings is
 * correlated over a range of delays. Only loudness figures are kept, no audio.
 * Read-only: one public receiver at a time, closed after use. */
const fs = require('node:fs');
const BASE = process.env.RADIO_QA_BASE || 'https://samotech.github.io/Radio/';
const REFERENCE = 'https://stream.radiojar.com/8s5u5tpdtwzuv';
const OUTPUT = 'artifacts/egypt-mw-probe';
const DIALS = [819, 774, 711, 621, 558, 831, 720];
const RATE = 20, SDR_SECONDS = 45, REFERENCE_SECONDS = 130, MAX_KM = 2700, MAX_OPEN = 9;
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/* Best normalised correlation of `part` inside `whole`, plus the runner-up
 * away from that delay, so a chance match is visible as a small margin. */
function bestMatch(part, whole, rate) {
  const scores = [], n = part.length;
  const mean = part.reduce((a, b) => a + b, 0) / n, p = part.map(v => v - mean), pp = Math.sqrt(p.reduce((a, b) => a + b * b, 0));
  for (let lag = 0; lag + n <= whole.length; lag++) {
    let sum = 0; for (let i = 0; i < n; i++) sum += whole[lag + i];
    const m = sum / n; let xy = 0, yy = 0;
    for (let i = 0; i < n; i++) { const y = whole[lag + i] - m; xy += p[i] * y; yy += y * y; }
    scores.push(pp && yy ? xy / (pp * Math.sqrt(yy)) : 0);
  }
  if (!scores.length) return null;
  let at = 0; scores.forEach((s, i) => { if (s > scores[at]) at = i; });
  let next = -1; scores.forEach((s, i) => { if (Math.abs(i - at) > rate * 2 && s > next) next = s; });
  return { score: +scores[at].toFixed(3), runnerUp: +next.toFixed(3), delaySeconds: at / rate };
}

async function recordReference(seconds) {
  const control = new AbortController(), chunks = [];
  const timer = setTimeout(() => control.abort(), seconds * 1000);
  try {
    const response = await fetch(REFERENCE, { signal: control.signal, headers: { 'User-Agent': 'Mozilla/5.0 RadioAtlasQA' } });
    for await (const chunk of response.body) chunks.push(Buffer.from(chunk));
  } catch (error) { if (error.name !== 'AbortError') console.log('REFERENCE ' + error.message); }
  clearTimeout(timer);
  return Buffer.concat(chunks).toString('base64');
}

/* Copies the loudness of whatever the page sends to the speakers. */
function tapSpeakers() {
  const connect = AudioNode.prototype.connect; window.__level = [];
  AudioNode.prototype.connect = function (target, ...rest) {
    if ((target instanceof AudioDestinationNode || target instanceof MediaStreamAudioDestinationNode) && !this.__tap) {
      const context = this.context, tap = context.createAnalyser(); tap.fftSize = 2048; this.__tap = tap;
      connect.call(this, tap);
      const data = new Float32Array(2048);
      setInterval(() => { if (context.state !== 'running') return; tap.getFloatTimeDomainData(data);
        let s = 0; for (const v of data) s += v * v; window.__level.push([performance.now(), Math.sqrt(s / data.length)]); }, 25);
    }
    return connect.call(this, target, ...rest);
  };
}

/* A browser hides why a socket was refused. Ask our own bridge directly, the
 * way tests/kiwi-bridge-live does, and keep its status and reason. */
function bridgeAnswer(receiver) {
  return new Promise(resolve => {
    const url = 'https://radio-atlas-kiwi-bridge.ossam-hashim.workers.dev/kiwi/ws?receiver=' + encodeURIComponent(receiver);
    const request = require('node:https').request(url, { headers: { Origin: 'https://samotech.github.io', Connection: 'Upgrade', Upgrade: 'websocket',
      'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': Buffer.from('radio-atlas-probe').toString('base64').slice(0, 22) + '==' } });
    const done = value => { request.destroy(); resolve(value); };
    request.setTimeout(15000, () => done('timeout'));
    request.on('upgrade', (response, socket) => { socket.destroy(); done('101 open'); });
    request.on('response', response => { let body = ''; response.on('data', c => { body += c; }); response.on('end', () => done(response.statusCode + ' ' + (response.headers['x-radio-atlas-error'] || '') + ' ' + body.slice(0, 160))); });
    request.on('error', error => resolve(error.message)); request.end();
  });
}

async function main() {
  const { chromium } = require('playwright');
  fs.mkdirSync(OUTPUT, { recursive: true });
  const report = { run: new Date().toISOString(), receivers: [] };
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  try {
    const context = await browser.newContext({ locale: 'ar-EG', serviceWorkers: 'block' });
    await context.addInitScript(tapSpeakers);
    const page = await context.newPage();
    for (const host of ['googletagmanager.com', 'abacus.jasoncameron.dev']) await page.route('**/' + host + '/**', route => route.abort());
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.locator('#mobile-nav-sdr, [data-tab="sdr"]').first().evaluate(b => b.click());
    await page.waitForFunction(() => window.RA_MODULES?.['sdr-easy'] && state.receivers.length > 100, null, { timeout: 30000 });
    const near = await page.evaluate(maxKm => {
      const r = Math.PI / 180, km = g => { const h = Math.sin((g[0] - 30.04) * r / 2) ** 2 + Math.cos(30.04 * r) * Math.cos(g[0] * r) * Math.sin((g[1] - 31.24) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
      return RA_MODULES.sdr.kiwiChoices().filter(x => Array.isArray(x.gpsCoords) && km(x.gpsCoords) < maxKm)
        .map(x => ({ url: x.url, name: x.name, km: Math.round(km(x.gpsCoords)) })).sort((a, b) => a.km - b.km);
    }, MAX_KM);
    for (const target of near.slice(0, 26)) {
      if (report.receivers.filter(r => r.open).length >= MAX_OPEN) break;
      const row = { ...target }; report.receivers.push(row);
      await page.evaluate(x => { RA_MODULES.sdr.warmAudio(); RA_MODULES.sdr.tuneKiwi(864, 'am', '9'); RA_MODULES.sdr.openKiwiAudio(x.url, x.name); }, target);
      for (let i = 0; i < 25; i++) {
        await wait(1000);
        const now = await page.evaluate(() => { const d = RA_MODULES.sdr.kiwiDiagnostics(); return { receiver: d.receiver, frames: d.frames, samples: d.nonZeroSamples, failure: d.failureCode }; });
        if (now.receiver.replace(/\/$/, '') !== target.url.replace(/\/$/, '')) { row.failure = row.failure || 'replaced'; break; }
        if (now.failure) row.failure = now.failure;
        if (now.frames > 10 && now.samples > 0) { row.open = true; break; }
      }
      if (row.open) {
        const reference = recordReference(REFERENCE_SECONDS);
        await wait(1500); await page.evaluate(() => { window.__level = []; });
        await wait(SDR_SECONDS * 1000);
        const heard = await page.evaluate(() => window.__level);
        row.dbm = { 864: await page.evaluate(() => Math.round(RA_MODULES.sdr.kiwiDiagnostics().signalDbm)) };
        for (const khz of DIALS) {
          await page.evaluate(f => RA_MODULES.sdr.tuneKiwi(f, 'am', '9'), khz); await wait(2500);
          const values = []; for (let i = 0; i < 12; i++) { await wait(200); values.push(await page.evaluate(() => RA_MODULES.sdr.kiwiDiagnostics().signalDbm)); }
          row.dbm[khz] = Math.round(values.sort((a, b) => a - b)[6]);
        }
        const official = await page.evaluate(async ({ data, rate }) => {
          const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0)), c = new OfflineAudioContext(1, 8, 22050);
          const pcm = (await c.decodeAudioData(bytes.buffer)).getChannelData(0), size = Math.round(22050 / rate), out = [];
          for (let i = 0; i + size <= pcm.length; i += size) { let s = 0; for (let j = 0; j < size; j++) s += pcm[i + j] ** 2; out.push(Math.log10(Math.sqrt(s / size) + 1e-3)); }
          return out;
        }, { data: await reference, rate: RATE }).catch(error => { row.reference = error.message.slice(0, 120); return []; });
        const start = heard.length ? heard[0][0] : 0, bins = [];
        heard.forEach(([time, level]) => { const i = Math.floor((time - start) * RATE / 1000); (bins[i] = bins[i] || []).push(level); });
        let last = -3; const pattern = Array.from(bins, b => (last = b ? Math.log10(b.reduce((x, y) => x + y, 0) / b.length + 1e-3) : last));
        row.heardSeconds = pattern.length / RATE; row.officialSeconds = official.length / RATE;
        row.quranMatch = bestMatch(pattern, official, RATE);
      }
      if (!row.open) { await page.evaluate(() => RA_MODULES.sdr.closeKiwiAudio()); await wait(1500); row.bridge = await bridgeAnswer(target.url); }
      console.log('PROBE ' + JSON.stringify(row));
      await page.evaluate(() => RA_MODULES.sdr.closeKiwiAudio()); await wait(1500);
    }
  } finally { await browser.close(); fs.writeFileSync(OUTPUT + '/report.json', JSON.stringify(report, null, 2)); }
  if (!report.receivers.some(r => r.open)) process.exitCode = 1;
}
module.exports = { bestMatch };
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
