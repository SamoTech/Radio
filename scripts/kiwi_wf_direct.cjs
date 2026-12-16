#!/usr/bin/env node
'use strict';
/* Direct check on one original KiwiSDR: does it draw when maxdb and mindb come
 * in one command, and does the audio then outlive the 50 s cut-off? */
const wait = ms => new Promise(r => setTimeout(r, ms));
async function run(base, joined) {
  const ts = Date.now(), out = { base, joined, snd: 0, wf: 0, closed: [] }, began = Date.now();
  const open = (path, kind, commands) => { const ws = new WebSocket(base.replace('http', 'ws') + '/' + ts + path); ws.binaryType = 'arraybuffer'; let ready = false;
    ws.onopen = () => { ws.send('SET auth t=kiwi p='); if (kind === 'wf') commands.forEach(c => ws.send(c)); };
    ws.onmessage = e => { const b = Buffer.from(e.data), head = b.toString('latin1', 0, 3); if (head === 'SND') out.snd++; if (head === 'W/F') out.wf++;
      const rate = head === 'MSG' && /audio_rate=(\d+)/.exec(b.toString('latin1')); if (kind === 'snd' && rate && !ready) { ready = true; ['SET AR OK in=' + rate[1] + ' out=44100', 'SET compression=0', ...commands].forEach(c => ws.send(c)); } };
    ws.onerror = () => {}; ws.onclose = e => out.closed.push([kind, Math.round((Date.now() - began) / 1000), e.code]); return ws; };
  const snd = open('/SND', 'snd', ['SET squelch=0 param=0.00', 'SET ident_user=Radio%20Atlas', 'SET agc=1 hang=0 thresh=-100 slope=6 decay=1000 manGain=50', 'SET mod=am low_cut=-4900 high_cut=4900 freq=9420.000']);
  await wait(2500);
  const wf = open('/W/F', 'wf', ['SET ident_user=Radio%20Atlas', 'SET zoom=0 start=0', ...(joined ? ['SET maxdb=-10 mindb=-110'] : ['SET maxdb=-10', 'SET mindb=-110']), 'SET wf_speed=2', 'SET wf_comp=0']);
  const alive = setInterval(() => { for (const s of [snd, wf]) if (s.readyState === 1) s.send('SET keepalive'); }, 5000);
  await wait(75000); clearInterval(alive); out.alive = [snd.readyState === 1, wf.readyState === 1]; const early = out.closed.slice(); snd.close(); wf.close(); out.closed = early;
  console.log('BRIDGE_DIRECT ' + JSON.stringify(out)); await wait(8000);
}
(async () => { for (const base of ['http://kiwisdr.ha2na.com:8073', 'http://n4ldr.ddns.net:8074']) for (const joined of [false, true]) await run(base, joined); process.exit(0); })();
