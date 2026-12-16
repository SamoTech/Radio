#!/usr/bin/env node
'use strict';
/* Why does a receiver refuse? Compares a direct handshake with the same
 * receiver's public status page, on the listed port and on 8073. */
const http = require('node:http');
const fs = require('node:fs');
function ask(url, upgrade) {
  return new Promise(resolve => {
    const headers = upgrade ? { Connection: 'Upgrade', Upgrade: 'websocket', 'Sec-WebSocket-Version': '13', 'Sec-WebSocket-Key': 'cmFkaW8tYXRsYXMtcHJvYg==' } : {};
    const request = http.get(url, { headers });
    const done = value => { request.destroy(); resolve(value); };
    request.setTimeout(9000, () => done('timeout'));
    request.on('upgrade', (response, socket) => { socket.destroy(); done('101'); });
    request.on('response', response => done(response.statusCode + (response.headers.location ? ' -> ' + response.headers.location : '')));
    request.on('error', error => resolve(error.code || error.message));
  });
}
async function main() {
  const rows = JSON.parse(fs.readFileSync('data/kiwisdr.json', 'utf8')).receivers;
  const pick = [...rows.filter(r => /cyp\.twrmon|iz6byy|82\.48\.32|82\.85\.225|93\.43\.217|62\.197\.223|ha2na|hg5acz/.test(r.url)), ...rows.filter(r => /proxy\.kiwisdr\.com/.test(r.url)).slice(0, 8)];
  for (const row of pick) {
    const base = new URL(row.url), alt = new URL(row.url); alt.port = '8073';
    const result = { url: base.origin };
    for (const [key, origin] of [['listed', base.origin], ['p8073', alt.origin]]) {
      if (key === 'p8073' && alt.origin === base.origin) continue;
      result[key] = { status: await ask(origin + '/status'), socket: await ask(origin + '/' + Date.now() + '/SND', true) };
    }
    console.log('REACH ' + JSON.stringify(result));
  }
}
main();
