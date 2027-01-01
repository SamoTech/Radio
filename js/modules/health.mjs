/* Dated observations and per-session playback proof. No new network or audio checks. */
var STR_HEALTH = {
  "ar": {
    "chip_confirmed": "يعمل ومؤكد في جلستك",
    "chip_played": "اشتغل في جلستك",
    "chip_old": "فحص سابق",
    "chip_unknown": "غير مؤكد",
    "group_confirmed": "المحطات المؤكدة في جلستك",
    "group_evidence": "محطات لها دليل حديث",
    "group_unverified": "محطات أخرى تحتاج تجربة"
  },
  "en": {
    "chip_confirmed": "Playing — confirmed in your session",
    "chip_played": "Played in your session",
    "chip_old": "previous check",
    "chip_unknown": "unconfirmed",
    "group_confirmed": "Confirmed in your session",
    "group_evidence": "Stations with recent evidence",
    "group_unverified": "Other stations to try"
  }
};
var STATION_STATUS = {
  a:{alive:true,audio:true}, r:{alive:true}, m:{alive:false,maybe_alive:true}, d:{alive:false}, x:{alive:false,external:true}
};
var HEALTH_FRESH_MS = 48 * 60 * 60 * 1000;
function healthTime(value) { var n=Date.parse(value||''); return Number.isFinite(n)?n:0; }
function healthFresh(check, now) {
  if(!check) return false;
  var at=healthTime(check.checkedAt), clock=now===undefined?Date.now():now;
  return at>0 && at<=clock && clock-at<=HEALTH_FRESH_MS;
}
function probeHealth(row, checkedAt) {
  if (!row || typeof row!=='object') return null;
  var code=row.code, key=row.alive===true&&Number.isInteger(code)&&code>=200&&code<300?'r':
    (row.alive===false&&(code===404||code===410))?'d':'m';
  return Object.assign({},STATION_STATUS[key],{checkedAt:checkedAt||''});
}
function rememberHealth(url, next) {
  if (!safeHttpUrl(url)||!next) return;
  var prev=state.streamChecks[url];
  if(prev&&healthTime(prev.checkedAt)>healthTime(next.checkedAt))return;
  if(prev&&healthTime(prev.checkedAt)===healthTime(next.checkedAt)&&prev.audio&&!next.audio)return;
  state.streamChecks[url]=Object.assign({},next,{audioAt:next.audioAt||(prev&&prev.audioAt)||''});
}
function rememberStatuses(rows) {
  rows.forEach(function (s) {
    if (STATION_STATUS[s.st]) rememberHealth(s.url,Object.assign({},STATION_STATUS[s.st],
      {checkedAt:s.st_at||'',audioAt:s.st_audio_at||''}));
  });
}
function stationSessionProof(url) {
  return state.sessionPlaybackProof&&state.sessionPlaybackProof[url];
}
function stationProofKey(s) {
  var proof=stationSessionProof(s.url);
  return proof
    ? (state.isAudioPlaying&&state.playbackStation&&state.playbackStation.url===s.url&&proof.generation===state.playbackGeneration&&proof.index===state.playbackIndex?'chip_confirmed':'chip_played') : '';
}
function stationHealthPresentation(check, now) {
  if (!check) return {key:'chip_unknown',css:'maybe',at:''};
  if (check.external) return {key:'chip_external',css:'',at:''};
  if(!healthFresh(check,now))return {key:check.checkedAt||check.audioAt?'chip_old':'chip_unknown',css:'maybe',at:check.checkedAt||check.audioAt||''};
  return {key:check.audio?'chip_audio':check.alive?'chip_alive':check.maybe_alive?'chip_maybe':'chip_dead',
    css:check.audio||check.alive?'reported':check.maybe_alive?'maybe':'dead',at:check.checkedAt||''};
}
// Proof is based on ordinary user-initiated media-element progression; no additional
// requests, recordings, microphone capture, telemetry, or cross-session persistence.
function playbackProgressProof(previous, sample) {
  if (!sample||sample.paused||sample.seeking||sample.readyState<2||!Number.isFinite(sample.mediaTime)||!sample.url) return null;
  if (!previous||previous.generation!==sample.generation||previous.index!==sample.index||
      previous.url!==sample.url||sample.mediaTime<previous.mediaTime||
      sample.mediaTime-previous.mediaTime>(sample.now-previous.now)/1000+2) return Object.assign({},sample,{confirmed:false});
  return Object.assign({},previous,{confirmed:sample.mediaTime-previous.mediaTime>=3 && sample.now-previous.now>=2500});
}
function markStationPlaybackProof(url, alternate, generation, index) {
  if(!url)return false;
  var previous=stationSessionProof(url);
  if(previous&&previous.generation===generation&&previous.index===index)return false;
  state.sessionPlaybackProof[url]={at:Date.now(),alternate:!!alternate,generation:generation,index:index};
  return true;
}
function clearStationPlaybackProof(url) {
  if(state.sessionPlaybackProof&&url)delete state.sessionPlaybackProof[url];
}
function refreshStationProofCards() {
  document.querySelectorAll('.station-card').forEach(function(card){
    var url=card.getAttribute('data-station-url'), key=stationProofKey({url:url});
    var current=card.querySelector('.session-proof');
    if(!key){if(current)current.remove();return;}
    if(!current){
      var box=card.querySelector('.station-card-status');
      if(!box){box=document.createElement('div');box.className='station-card-status';card.querySelector('.station-card-title').append(box);}
      current=document.createElement('span');current.className='chip ok session-proof';box.prepend(current);
    }
    current.textContent=t(key);
    current.title=state.lang==='ar'?'تقدم وقت تشغيل الوسائط في هذا المتصفح، وليس ضمان استمرار البث':'Media playback progressed in this browser; availability may change';
  });
}
function egAliveRank(s) {
  if(stationSessionProof(s.url))return 0;
  var c=state.streamChecks&&state.streamChecks[s.url];
  if(c&&healthFresh(c)){
    if(c.audio&&c.alive)return 1;
    if(c.alive)return 2;
    if(c.maybe_alive||c.external)return 5;
    return 6;
  }
  // Old positive evidence is historical, ordered after all recent positives.
  if(c&&c.alive)return 3;
  if(!c)return 4;
  if(c.external||c.maybe_alive)return 5;
  return 6;
}
function fmAliveSort(list) {
  return list.slice().sort(function(a,b){
    return egAliveRank(a)-egAliveRank(b)||(isOfficialStation(a)?0:1)-(isOfficialStation(b)?0:1);
  });
}

/* Evidence groups outrank broadcaster classification; official is a tie-breaker. */
function groupedCards(shown, all, grouped) {
  if (!grouped) return shown.map(cardFm).join('');
  var head = function (key, n) { return '<h3 class="station-group">' + esc(t(key)) + ' <span>' + fmtNum(n) + '</span></h3>'; };
  function band(s){var rank=egAliveRank(s);return rank===0?0:rank<=2?1:2;}
  var keys=['group_confirmed','group_evidence','group_unverified'];
  return keys.map(function(key,i){
    var rows=shown.filter(function(s){return band(s)===i;});
    return rows.length?head(key,all.filter(function(s){return band(s)===i;}).length)+rows.map(cardFm).join(''):'';
  }).join('');
}

var API = { rememberStatuses, rememberHealth, probeHealth, stationProofKey, stationHealthPresentation,
  playbackProgressProof, markStationPlaybackProof, clearStationPlaybackProof, refreshStationProofCards,
  egAliveRank, fmAliveSort, groupedCards };
export function boot() {
  RA_MODULES.health = API;
  raMergeStr(STR_HEALTH);
  return API;
}
