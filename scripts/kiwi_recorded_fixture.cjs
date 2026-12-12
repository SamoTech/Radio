'use strict';const assert=require('node:assert/strict');

// Recorded WebSockets never contact these receivers. Their identity and API
// permission come from the catalog, but occupancy must be fixed fixture data.
// The recorded sessions were relay-mediated: http receivers streamed through
// the Kiwi audio bridge (832 of ~834 catalog rows are http), and the QA
// asserts that topology for every session. The live Kiwi catalog refreshes
// every few hours, so the originally recorded receiver can drop out of it
// through no fault of the fixtures; in that case we fall back to any other
// ext_api-permitted http receiver (the replayed frames are machine evidence
// of the audio graph, not of that particular receiver), preferring it again
// once it returns.
function recordedReceiverChoices(catalog,recordingReceiver) {
  assert.ok(Array.isArray(catalog),'recorded receiver catalog must be an array');
  const liveRows=catalog.filter(row=>row&&typeof row.url==='string'&&row.url.indexOf('http://')===0
    &&Number.isFinite(Number(row.ext_api))&&Number(row.ext_api)>0);
  assert.ok(liveRows.length>=2,'recorded receiver catalog must keep two ext_api-permitted http receivers');
  const originOf=u=>{try{return new URL(u).origin;}catch(_){return null;}};
  const recordedOrigin=originOf(recordingReceiver);
  const cypRow=liveRows.find(row=>{try{return new URL(row.url).hostname==='cyp.twrmon.net';}catch(_){return false;}});
  const primary=liveRows.find(row=>recordedOrigin&&originOf(row.url)===recordedOrigin)||liveRows[0];
  const secondary=(cypRow&&originOf(cypRow.url)!==originOf(primary.url))
    ?cypRow
    :liveRows.find(row=>originOf(row.url)!==originOf(primary.url));
  assert.ok(secondary,'recorded navigation needs two distinct catalog receivers');
  for(const row of [primary,secondary]) {
    assert.ok(Number.isFinite(Number(row.ext_api))&&Number(row.ext_api)>0,'recorded receiver must retain catalog ext_api permission');
  }
  return [primary,secondary].map(row=>({...row,online:true,users:0,max_users:2}));
}

module.exports={recordedReceiverChoices};
