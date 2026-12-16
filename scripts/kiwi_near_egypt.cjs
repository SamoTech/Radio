#!/usr/bin/env node
'use strict';
/* Direct (no bridge) check of the receivers closest to Egypt: is 864 kHz there
 * really the Quran Radio web stream, and how strong are the other channels?
 * One listener seat at a time, well spaced, closed after use. */
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const REFERENCE = 'https://stream.radiojar.com/8s5u5tpdtwzuv', RATE = 20, MAX_KM = Number(process.env.MAX_KM || 2050);
const CAPTURE = Number(process.env.CAPTURE_MS || 45000), ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const DIALS = [819, 774, 711, 621, 558, 1008, 855];
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const km = g => { const r = Math.PI / 180, h = Math.sin((g[0] - 30.04) * r / 2) ** 2 + Math.cos(30.04 * r) * Math.cos(g[0] * r) * Math.sin((g[1] - 31.24) * r / 2) ** 2; return Math.round(12742 * Math.asin(Math.sqrt(h))); };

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

async function reference(seconds) {
  const control = new AbortController(), chunks = []; setTimeout(() => control.abort(), seconds * 1000);
  try { const r = await fetch(REFERENCE, { signal: control.signal, headers: { 'User-Agent': 'Mozilla/5.0 RadioAtlasQA' } }); for await (const c of r.body) chunks.push(Buffer.from(c)); } catch (error) { if (error.name !== 'AbortError') console.log('REFERENCE ' + error.message); }
  fs.writeFileSync('/tmp/reference.mp3', Buffer.concat(chunks));
  const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', '/tmp/reference.mp3', '-f', 's16le', '-ac', '1', '-ar', '8000', '-'], { maxBuffer: 1 << 28 });
  return levels(new Int16Array(pcm.buffer, pcm.byteOffset, pcm.length >> 1), 8000);
}
function levels(samples, rate) {
  const size = Math.round(rate / RATE), out = [];
  for (let i = 0; i + size <= samples.length; i += size) { let s = 0; for (let j = 0; j < size; j++) s += (samples[i + j] / 32768) ** 2; out.push(Math.log10(Math.sqrt(s / size) + 1e-3)); }
  return out;
}
function listen(url) {
  return new Promise(resolve => {
    const row = { messages: [] }, pcm = []; let dbm = [], rate = 12000, done = false, capture = false;
    const ws = new WebSocket(url.replace(/^http/, 'ws').replace(/\/$/, '') + '/' + Date.now() + '/SND'); ws.binaryType = 'arraybuffer';
    const finish = why => { if (done) return; done = true; clearInterval(alive); row.end = why; row.pcm = pcm; row.rate = rate; try { ws.close(); } catch {} resolve(row); };
    const send = text => { if (ws.readyState === 1) ws.send(text); };
    const tune = khz => send('SET mod=am low_cut=-4900 high_cut=4900 freq=' + khz + '.000');
    const alive = setInterval(() => send('SET keepalive'), 5000), open = setTimeout(() => finish('no audio'), 25000);
    ws.onopen = () => send('SET auth t=kiwi p=');
    ws.onerror = event => finish('socket ' + (event.message || 'error'));
    ws.onclose = event => finish('closed ' + event.code);
    ws.onmessage = async event => {
      const bytes = new Uint8Array(typeof event.data === 'string' ? Buffer.from(event.data) : event.data), kind = String.fromCharCode(...bytes.slice(0, 3));
      if (kind === 'MSG') {
        const text = Buffer.from(bytes).toString('latin1').slice(4); if (/badp|too_busy|down|redirect|inactivity|ip_limit/.test(text)) row.messages.push(text.slice(0, 120));
        const r = /audio_rate=(\d+)/.exec(text);
        if (r) { rate = Number(r[1]); send('SET AR OK in=' + rate + ' out=44100'); send('SET squelch=0 max=0'); send('SET genattn=0'); send('SET gen=0 mix=-1'); tune(864); send('SET agc=1 hang=0 thresh=-100 slope=6 decay=1000 manGain=50'); send('SET compression=0'); send('SET ident_user=RadioAtlasQA'); }
        return;
      }
      if (kind !== 'SND' || bytes.length < 12) return;
      dbm.push((bytes[8] << 8 | bytes[9]) / 10 - 127);
      if (capture && !(bytes[3] & 0x10)) { const view = new DataView(bytes.buffer, bytes.byteOffset + 10), little = !!(bytes[3] & 0x80); for (let i = 0; i + 1 < view.byteLength; i += 2) pcm.push(view.getInt16(i, little)); }
      if (row.open) return; row.open = true; clearTimeout(open);
      await wait(2000); capture = true; dbm = []; await wait(CAPTURE); capture = false;
      const mid = () => Math.round(dbm.sort((a, b) => a - b)[dbm.length >> 1]); row.dbm = { 864: mid() };
      for (const khz of DIALS) { tune(khz); await wait(1500); dbm = []; await wait(2500); row.dbm[khz] = dbm.length ? mid() : null; }
      finish('done');
    };
  });
}
async function main() {
  const rows = JSON.parse(fs.readFileSync('data/kiwisdr.json', 'utf8')).receivers.filter(r => Array.isArray(r.gps) && km(r.gps) <= MAX_KM).map(r => ({ url: r.url, name: r.name.slice(0, 60), km: km(r.gps) })).sort((a, b) => a.km - b.km);
  for (const row of rows.filter(r => !ONLY.length || ONLY.some(part => r.url.includes(part)))) {
    const official = reference(CAPTURE / 1000 + 80), heard = await listen(row.url), pattern = levels(Int16Array.from(heard.pcm), heard.rate);
    const out = { ...row, open: !!heard.open, end: heard.end, notes: heard.messages, dbm: heard.dbm };
    if (heard.open && pattern.length > 400) out.quran = bestMatch(pattern, await official, RATE);
    console.log('NEAR ' + JSON.stringify(out)); await wait(3000);
  }
}
module.exports = { bestMatch };
if (require.main === module) main().then(() => process.exit(0));
