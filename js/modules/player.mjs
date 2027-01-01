/* =====================================================================
   Radio Atlas — player module (audio playback, HLS, sleep timer, alarm, EQ)
   Split out of js/app.js in P1-2; loaded lazily via loadModule('player').
   Reuses the globals of js/app.js (classic script). ES modules run in strict
   mode: every assignment below targets a declared or inherited binding.
   ===================================================================== */


var STR_PLAYER = {
  ar: {
    player_controls: 'التحكم',
    open_ext2: 'فتح البث خارجيًا',
    player_collapse_aria: 'تصغير المشغل',
    player_retry_aria: 'إعادة تشغيل المحطة',
    player_play_aria: 'تشغيل',
    player_pause_aria: 'إيقاف مؤقت',
    player_status_connecting: 'جارٍ الاتصال…',
    player_status_reconnecting: '↻ الصوت وقف، بنرجّعه…',
    player_status_trying: 'جرّبنا مصدر بديل… ({i}/{n})',
    player_status_live: '● يبث الآن',
    player_status_paused: 'متوقف مؤقتًا',
    player_status_dead: 'المحطة غير متاحة',
    vol_aria: 'مستوى الصوت',
    mute_aria: 'كتم الصوت',
    close_aria: 'إغلاق المشغل',
    alarm_time_aria: 'وقت المنبه',
    prev_aria: 'المحطة السابقة',
    next_aria: 'المحطة التالية',
    alt_title: 'محطات شغالة تشبهها:',
    dm_notice_title: 'بث إذاعات ماسبيرو',
    dm_notice_body: 'قناة ماسبيرو الرسمية على Dailymotion بتسمح بتشغيل بث الإذاعات من موقعها بس، فمش بنقدر نشغّلها داخل التطبيق. افتحها على Dailymotion في نافذة جديدة وهتبث معاك فورًا',
    dm_am: 'جرّب تسمعها هنا من راديو AM',
    player_dead_site: 'اسمعها من موقع الإذاعة ↗',
    dm_notice_btn: 'افتح البث على Dailymotion ↗',
    sleep_aria: 'مؤقت النوم',
    sleep_set: 'البث هيقف بعد {n} دقيقة',
    sleep_done: 'خلص المؤقت — اتوقف البث',
    sleep_clear: 'اتلغى مؤقت النوم',
    alarm_aria: 'منبه الراديو',
    alarm_title: 'منبه الراديو',
    alarm_hint: 'المنبه يشغّل آخر محطة استمعت لها — الصفحة لازم تفضل مفتوحة.',
    alarm_station: 'المحطة: {name}',
    alarm_save: 'ضبط المنبه',
    alarm_clear: 'إلغاء المنبه',
    alarm_set: 'المنبه اتحط على {time} — {name}',
    alarm_cleared: 'اتلغى المنبه',
    alarm_fired: 'دقّ المنبه — شغّلنا {name}',
    alarm_no_station: 'شغّل أي محطة الأول عشان المنبه يعرف يشغّلها.'
  },
  en: {
    player_controls: 'Controls',
    open_ext2: 'Open stream externally',
    player_collapse_aria: 'Minimize player',
    player_retry_aria: 'Retry station',
    player_play_aria: 'Play',
    player_pause_aria: 'Pause',
    player_status_connecting: 'Connecting…',
    player_status_reconnecting: '↻ Audio dropped, reconnecting…',
    player_status_trying: 'Trying another source… ({i}/{n})',
    player_status_live: '● On air',
    player_status_paused: 'Paused',
    player_status_dead: 'Station unavailable',
    vol_aria: 'Volume level',
    mute_aria: 'Mute',
    close_aria: 'Close the player',
    alarm_time_aria: 'Alarm time',
    prev_aria: 'Previous station',
    next_aria: 'Next station',
    alt_title: 'Working stations like it:',
    dm_notice_title: 'Maspero radios broadcast',
    dm_notice_body: 'Maspero\\u2019s official Dailymotion channel only allows playback on its own website, so the stream cannot run inside the app. Open it on Dailymotion in a new tab and it will play right away',
    dm_am: 'Try it here on AM radio',
    player_dead_site: 'Listen on the station website ↗',
    dm_notice_btn: 'Open stream on Dailymotion ↗',
    sleep_aria: 'Sleep timer',
    sleep_set: 'Playback stops in {n} min',
    sleep_done: 'Timer finished — playback stopped',
    sleep_clear: 'Sleep timer cleared',
    alarm_aria: 'Radio alarm',
    alarm_title: 'Radio alarm',
    alarm_hint: 'The alarm plays your last station — keep this page open.',
    alarm_station: 'Station: {name}',
    alarm_save: 'Set alarm',
    alarm_clear: 'Clear alarm',
    alarm_set: 'Alarm set for {time} — {name}',
    alarm_cleared: 'Alarm cleared',
    alarm_fired: 'Alarm rang — playing {name}',
    alarm_no_station: 'Play any station first so the alarm has one to play.'
  }
};



/* ================= players ================= */

function setMedia(name) {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.metadata = new window.MediaMetadata({
      title: name || 'Radio Atlas',
      artist: 'Radio Atlas — راديو أطلس',
      album: 'Radio Atlas'
    });
  } catch (e) {}
  wireMediaSessionActions();
}

var hls = null;

/* Win #6: a dead source must never look stuck indefinitely — each attempt
   gets a 9s watchdog, so 5 sources worst-case resolve in ~45s. */
var SOURCE_TIMEOUT_MS = 9000;
var sourceWatchdog = null;

function clearSourceWatchdog() { if (sourceWatchdog) { clearTimeout(sourceWatchdog); sourceWatchdog = null; } }
function setPlayerStatusTrying() {
  var msg = t('player_status_trying').replace('{i}', String(state.playbackIndex + 1)).replace('{n}', String(state.playbackSources.length));
  var el = $('player-status');
  if (el) el.textContent = msg;
  var stage = $('player-stage-status');
  if (stage) stage.textContent = msg;
}
function onSourceWatchdog(generation, index, url) {
  if (generation !== state.playbackGeneration || state.playbackIndex !== index || state.isAudioPlaying) return;
  failCurrentPlayback(generation, 'source timeout after 9s', url);
}
function armSourceWatchdog(generation, index, url) {
  clearSourceWatchdog();
  sourceWatchdog = setTimeout(function () { onSourceWatchdog(generation, index, url); }, SOURCE_TIMEOUT_MS);
}


/* A live station that goes silent is reconnected on the same source first
   (2s, 5s, 12s), then handed to its backup mounts. A pause by the listener or a
   newer station always cancels the pending attempt. */
var STALL_MS = 10000;
var RECONNECT_DELAYS_MS = [2000, 5000, 12000];
var stallTimer = null, reconnectTimer = null, reconnectTries = 0, liveSince = 0;
function clearStallRecovery() {
  clearTimeout(stallTimer);clearTimeout(reconnectTimer);
  stallTimer = reconnectTimer = null;
}
function reconnectLive(reason) {
  if (reconnectTimer || !liveSince || !state.playbackSources.length) return;
  clearTimeout(stallTimer);stallTimer = null;
  var generation = state.playbackGeneration, url = state.playbackSources[state.playbackIndex];
  if (reconnectTries >= RECONNECT_DELAYS_MS.length) {
    liveSince = 0;
    failCurrentPlayback(generation, reason, url);
    return;
  }
  var delay = navigator.onLine === false ? 30000 : RECONNECT_DELAYS_MS[reconnectTries];
  setPlayerStatus('reconnecting');
  reconnectTimer = setTimeout(function () {
    reconnectTimer = null;
    if (generation !== state.playbackGeneration || receiverPanelActive()) return;
    reconnectTries += 1;
    startCurrentPlayback(generation, true);
  }, delay);
}
var ownPause = false;
function haltAudio(audio) {
  if (!audio.paused) ownPause = true;
  audio.pause();
}
function watchStall() {
  if (stallTimer || reconnectTimer || !liveSince) return;
  var at = $('audio').currentTime;
  stallTimer = setTimeout(function () {
    stallTimer = null;
    var audio = $('audio');
    if (!audio.paused && audio.currentTime === at) reconnectLive('live stream stalled');
  }, STALL_MS);
}

function destroyHls() {
  if (hls) { try { hls.destroy(); } catch (e) {} hls = null; }
}


function loadHlsLib(cb) {
  if (window.Hls) { cb(true); return; }
  if (loadHlsLib.loading) { loadHlsLib.queue.push(cb); return; }
  loadHlsLib.loading = true;
  loadHlsLib.queue = [cb];
  var urls = [
    'https://cdn.jsdelivr.net/npm/hls.js@1.6.10/dist/hls.min.js',
    'https://unpkg.com/hls.js@1.6.10/dist/hls.min.js'
  ];
  var index = 0;
  function finish(ok) {
    var queue = loadHlsLib.queue || [];
    loadHlsLib.queue = [];
    loadHlsLib.loading = false;
    queue.forEach(function (fn) { fn(ok); });
  }
  function next() {
    if (window.Hls) { finish(true); return; }
    if (index >= urls.length) { finish(false); return; }
    var script = document.createElement('script');
    script.src = urls[index++];
    script.onload = function () { finish(!!window.Hls); };
    script.onerror = function () { script.remove(); next(); };
    document.head.appendChild(script);
  }
  next();
}
function receiverPanelActive() {
  return ['kiwi-modal','owrx-modal','sdr-modal'].some(function (id) {
    var panel = $(id);return panel && !panel.hidden;
  });
}
function failCurrentPlayback(generation, reason, sourceUrl) {
  if (typeof receiverPanelActive === 'function' && receiverPanelActive()) return;
  // A rejected play() promise from an earlier attempt must not stop the
  // working fallback after playbackIndex has already advanced.
  if (generation !== state.playbackGeneration || state.playbackAttemptFailed ||
      (sourceUrl && state.playbackSources[state.playbackIndex] !== sourceUrl)) return;
  if (liveSince && reconnectTries < RECONNECT_DELAYS_MS.length) { reconnectLive(reason); return; }
  state.playbackAttemptFailed = true;
  reconnectTries = 0;
  liveSince = 0;
  destroyHls();
  var audio = $('audio');
  haltAudio(audio);
  audio.removeAttribute('src');
  state.playbackIndex += 1;
  if (state.playbackIndex < state.playbackSources.length) {
    startCurrentPlayback(generation);
    return;
  }
  var official = $('player-official');
  reportPlaybackError(generation, reason)
  clearSourceWatchdog();
  if (official && state.playbackStation && state.playbackStation.website) official.hidden = false;
  // Every source failed — point the open-direct link back at the station's
  // real URL: when the failure is a CORS or geo block the stream often plays
  // fine opened directly in a new tab.
  var ext = $('player-ext');
  if (ext && state.playbackStation && state.playbackStation.url) {
    ext.href = state.playbackStation.url;
    ext.hidden = false;
  }
  setPlayerStatus('dead');
  renderPlayerAlternatives();
  toast(t('toast_broken'));
  console.warn('Radio playback failed:', reason || 'all sources exhausted');
}
function createEasyBroadcastLoader(station) {
  var BaseLoader = window.Hls.DefaultConfig.loader;
  return class EasyBroadcastTokenLoader extends BaseLoader {
    load(context, config, callbacks) {
      var path = '';
      try { path = new URL(context.url).pathname; } catch (e) {}
      if (!/\.m3u8$/i.test(path) || !station || !station.tokenEndpoint) {
        return BaseLoader.prototype.load.call(this, context, config, callbacks);
      }
      var self = this;
      resolvePlaybackUrl(context.url, station).then(function (signedUrl) {
        context.url = signedUrl;
        BaseLoader.prototype.load.call(self, context, config, callbacks);
      }).catch(function (error) {
        callbacks.onError({ code: 0, text: error && error.message ? error.message : 'Stream token request failed' }, context, null);
      });
    }
  };
}
function attachHls(url, generation, station) {
  var audio = $('audio');
  if (!window.Hls || !window.Hls.isSupported()) return false;
  destroyHls();
  audio.removeAttribute('src');
  var config = {
    autoStartLoad: true,
    enableWorker: true,
    lowLatencyMode: false,
    backBufferLength: 30,
    maxBufferLength: 30
  };
  if (isDataSaver()) {
    config.startLevel = 0;
    config.maxAutoLevelBitrate = 96000;
  }
  if (station && station.tokenEndpoint && station.tokenType === 'easy_b') {
    config.pLoader = createEasyBroadcastLoader(station);
  }
  hls = new window.Hls(config);
  var networkRetries = 0;
  var mediaRetries = 0;
  hls.on(window.Hls.Events.ERROR, function (evt, data) {
    if (!data || !data.fatal || generation !== state.playbackGeneration || (typeof receiverPanelActive === 'function' && receiverPanelActive())) return;
    if (data.type === window.Hls.ErrorTypes.NETWORK_ERROR && networkRetries < 1) {
      networkRetries += 1;
      try { hls.startLoad(); return; } catch (e) {}
    }
    if (data.type === window.Hls.ErrorTypes.MEDIA_ERROR && mediaRetries < 1) {
      mediaRetries += 1;
      try { hls.recoverMediaError(); return; } catch (e) {}
    }
    failCurrentPlayback(generation, data.details || data.type || 'fatal HLS error', url);
  });
  hls.loadSource(url);
  hls.attachMedia(audio);
  return true;
}
function startCurrentPlayback(generation, reconnecting) {
  if (generation !== state.playbackGeneration || (typeof receiverPanelActive === 'function' && receiverPanelActive())) return;
  var baseUrl = state.playbackSources[state.playbackIndex];
  if (!baseUrl) { failCurrentPlayback(generation, 'No source URL'); return; }
  state.playbackAttemptFailed = false;
  var audio = $('audio');
  destroyHls();
  haltAudio(audio);
  audio.removeAttribute('src');
  var ext = $('player-ext');
  // The open-direct link must always point at the station's real URL, never
  // at our relay tier.
  if (ext) {
    var proxyBase = STREAM_PROXY ? STREAM_PROXY.replace(/\/+$/, '') : '';
    if (!proxyBase || baseUrl.indexOf(proxyBase) !== 0) ext.href = baseUrl;
    else if (state.playbackStation && state.playbackStation.url) ext.href = state.playbackStation.url;
    ext.hidden = false;
  }
  var official = $('player-official');
  if (official) {
    official.hidden = !(state.playbackStation && state.playbackStation.website);
    if (!official.hidden) official.href = state.playbackStation.website;
  }
  var station = state.playbackStation;
  var requiresTokenLoader = station && station.tokenEndpoint && station.tokenType === 'easy_b';
  if (!reconnecting) liveSince = 0;
  if (reconnecting) setPlayerStatus('reconnecting');
  else if (state.playbackIndex > 0) setPlayerStatusTrying();
  armSourceWatchdog(generation, state.playbackIndex, baseUrl);
  var needsHlsJs = isHlsUrl(baseUrl) && (requiresTokenLoader || !audio.canPlayType('application/vnd.apple.mpegurl'));
  if (needsHlsJs) {
    loadHlsLib(function (loaded) {
      if (generation !== state.playbackGeneration || (typeof receiverPanelActive === 'function' && receiverPanelActive()) ||
          state.playbackSources[state.playbackIndex] !== baseUrl) return;
      if (!loaded || !attachHls(baseUrl, generation, station)) {
        failCurrentPlayback(generation, 'HLS.js unavailable or MediaSource unsupported', baseUrl);
        return;
      }
      audio.play().catch(function (error) {
        if (error && error.name === 'NotAllowedError') {
          toast(t('toast_tap_play'));
        } else {
          failCurrentPlayback(generation, error && error.message, baseUrl);
        }
      });
    });
  } else if (requiresTokenLoader) {
    failCurrentPlayback(generation, 'Token-protected HLS requires HLS.js', baseUrl);
  } else {
    audio.src = baseUrl;
    audio.load();
    audio.play().catch(function (error) {
      if (error && error.name === 'NotAllowedError') {
        toast(t('toast_tap_play'));
      } else {
        failCurrentPlayback(generation, error && error.message, baseUrl);
      }
    });
  }
}
/* ================= professional player controls ================= */

function applyVolume() {
  var a = $('audio');
  try { a.muted = state.playerMuted; a.volume = state.playerVolume / 100; } catch (e) {}
  var btn = $('vol-mute');
  if (btn) btn.innerHTML = ic(state.playerMuted || state.playerVolume === 0 ? 'mute' : 'sound');
}

function saveVolume() {
  try { localStorage.setItem('ra-vol', JSON.stringify({ v: state.playerVolume, m: state.playerMuted })); } catch (e) {}
}

function loadVolume() {
  try {
    var saved = JSON.parse(localStorage.getItem('ra-vol') || 'null');
    if (saved && typeof saved.v === 'number') {
      state.playerVolume = Math.max(0, Math.min(100, Math.round(saved.v)));
      state.playerMuted = !!saved.m;
    }
  } catch (e) {}
  var slider = $('vol-slider');
  if (slider) slider.value = String(state.playerVolume);
  applyVolume();
}

function toggleMute() {
  state.playerMuted = !state.playerMuted;
  saveVolume();
  applyVolume();
}

function syncActiveStationCards(){
  var url=state.isAudioPlaying&&state.playbackStation&&state.playbackStation.url;
  document.querySelectorAll('.station-card').forEach(function(card){
    card.classList.toggle('is-playing',!!url&&card.getAttribute('data-station-url')===url);
  });
}
function setPlayerStatus(kind) {
  var el = $('player-status');
  if (!el) return;
  var key = { connecting: 'player_status_connecting', reconnecting: 'player_status_reconnecting', live: 'player_status_live', paused: 'player_status_paused', dead: 'player_status_dead' }[kind] || 'player_status_connecting';
  el.textContent = t(key);
  el.classList.toggle('dead', kind === 'dead');
  var stage=$('player-stage-status');
  if(stage){stage.textContent=t(key);stage.classList.toggle('dead',kind==='dead');}
  var retry=$('player-retry');if(retry)retry.hidden=kind!=='dead';
  /* A station that left its open stream still plays on its own page. */
  var site=$('player-dead-site'),page=kind==='dead'&&state.playbackStation&&state.playbackStation.website;
  if(site){site.hidden=!page;if(page)site.href=page;}
  state.isAudioPlaying=kind==='live';
  if(kind==='dead'&&state.playbackStation&&typeof clearStationPlaybackProof==='function')clearStationPlaybackProof(state.playbackStation.url);
  syncActiveStationCards();
  if(typeof refreshStationProofCards==='function')refreshStationProofCards();
}

function renderPlayerMeta() {
  var el = $('player-meta');
  if (!el) return;
  var s = state.playbackStation || {};
  var bits = [];
  if (s.cc) bits.push((flagOf(s.cc) || '') + ' ' + esc(regionName(s.cc, s.cc)));
  if (s.bitrate) bits.push(String(s.bitrate) + ' kbps');
  if (s.codec) bits.push(esc(String(s.codec).toUpperCase()));
  if (s.official) bits.push(state.lang === 'ar' ? 'رسمي' : 'Official');
  if (!bits.length) { el.hidden = true; el.textContent = ''; return; }
  el.textContent = bits.join(' · ');
  el.hidden = false;
}


function renderExpandedPlayerIdentity() {
  var s=state.playbackStation||{};
  var artwork=$('player-artwork');
  if(artwork)artwork.innerHTML=stationArtwork(s,'player');
  var title=$('player-expanded-name');
  if(title)title.textContent=state.currentName||s.name||'';
  var bits=[];
  if(s.cc)bits.push((flagOf(s.cc)||'')+' '+regionName(s.cc,s.cc));
  if(s.tags)bits.push(String(s.tags).split(',').slice(0,2).join(' · '));
  if(s.language)bits.push(String(s.language).split(',').slice(0,2).join(' · '));
  var meta=$('player-expanded-meta');if(meta)meta.textContent=bits.join(' · ');
  syncPlayerFavorite();
}
function syncPlayerFavorite() {
  var btn=$('player-favorite');
  if(!btn)return;
  var s=state.playbackStation||{};
  var isFav=!!(s.url&&state.favs[s.url]);
  btn.innerHTML=ic('heart');
  btn.setAttribute('aria-pressed',String(isFav));
  btn.disabled=!s.url;
}
function playStepStation(dir) {
  var list = (state.playerQueue && state.playerQueue.length) ? state.playerQueue : currentFMList().filter(function (s) { return !!safeHttpsUrl(s.url); });
  if (!list.length) { toast(t('random_none')); return; }
  var cur = state.playbackStation && state.playbackStation.url;
  var idx = -1;
  for (var i = 0; i < list.length; i++) { if (list[i].url === cur) { idx = i; break; } }
  var next = idx < 0 ? (dir > 0 ? 0 : list.length - 1) : (idx + dir + list.length) % list.length;
  var st = list[next];
  play(st.url, st.name);
}



function dmVideoUrl(url) {
  var m = String(url || '').match(/dailymotion\.com\/(?:embed\/video\/|video\/|player(?:\/[a-z0-9]+)?\.html\?video=)([a-z0-9]+)/i);
  return m ? 'https://www.dailymotion.com/video/' + m[1] : String(url || '');
}

function playEgyptMediumWave(index) {
  loadModule('sdr-easy').then(function (easy) { easy.playEgypt(index); }).catch(moduleLoadFailed);
}

function dmNoticeHtml(link) {
  var esc = function (s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  };
  return '<!DOCTYPE html><html dir="rtl" lang="'
    + (state.lang === 'en' ? 'en' : 'ar')
    + '"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
    + '<style>body{margin:0;font-family:Alexandria,Segoe UI,Tahoma,system-ui,sans-serif;background:#0b4450;color:#f3e9c9;'
    + 'display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center}'
    + '.box{max-width:430px;padding:26px 18px}h2{margin:0 0 12px;font-size:1.3rem;font-weight:700}'
    + 'p{margin:0 0 20px;line-height:1.9;color:#c9dcd6;font-size:.95rem}'
    + 'a.btn{display:inline-block;background:#f3e9c9;color:#062e36;border-radius:10px;padding:12px 26px;'
    + 'text-decoration:none;font-weight:700;font-size:1rem}</style></head><body><div class="box">'
    + '<h2>' + esc(t('dm_notice_title')) + '</h2>'
    + '<p>' + esc(t('dm_notice_body')) + '</p>'
    + '<a class="btn" href="' + esc(link) + '" target="_blank" rel="noopener">' + esc(t('dm_notice_btn')) + '</a>'
    + '</div></body></html>';
}

/* Maspero pages with another legitimate way to hear them inside the app:
   the Quran station's own web stream, or its Cairo medium wave channel. */
var DM_AUDIO = { x84wyku: 'https://stream.radiojar.com/8s5u5tpdtwzuv' };
var DM_MEDIUM_WAVE = { x8n6dt3: 1, x8n6drt: 2, x8n6dzo: 3 }; // index in the easy "egypt" list
function dmVideoId(url) { return dmVideoUrl(url).split('/').pop(); }

function openDmNotice(url, name) {
  var link = dmVideoUrl(safeHttpsUrl(url));
  if (!/^https:\/\//.test(link)) { toast(t('toast_broken')); return; }
  // The notice shares receiver dialog controls, including a cold first open.
  if (!RA_MODULES.sdr) {
    loadModule('sdr').then(function () { openDmNotice(url,name); });
    return;
  }
  RA_MODULES.sdr.closeSDR();
  RA_MODULES.sdr.closeKiwiAudio();
  ['sdr-toolbar','sdr-provider','sdr-status','sdr-frame-fallback','sdr-fullscreen'].forEach(function (id) { if ($(id)) $(id).hidden = true; });
  var dial = DM_MEDIUM_WAVE[dmVideoId(link)];
  $('dm-am').hidden = !dial;
  $('dm-am').onclick = function () {
    RA_MODULES.sdr.warmAudio();
    RA_MODULES.sdr.closeSDR();
    playEgyptMediumWave(dial);
  };
  $('sdr-modal-name').textContent = name || '';
  $('sdr-open-ext').href = link;
  previousSDRFocus = document.activeElement;
  $('sdr-frame').hidden = false;
  $('sdr-frame').removeAttribute('src');
  try { $('sdr-frame').srcdoc = dmNoticeHtml(link); } catch (e) { $('sdr-frame').src = link; }
  $('sdr-modal').hidden = false;
  $('sdr-modal-close').focus();
}

function play(url, name) {
  url = safeHttpsUrl(url);
  if (!url) { toast(t('toast_broken')); return; }
  if (typeof RA_MODULES !== 'undefined' && RA_MODULES.sdr && typeof RA_MODULES.sdr.stopReceivers === 'function') RA_MODULES.sdr.stopReceivers();
  state.playbackRequestedInSession = true;
  if (isDmEmbed(url) && DM_AUDIO[dmVideoId(url)]) url = DM_AUDIO[dmVideoId(url)];
  if (isDmEmbed(url)) {
    openDmNotice(url, name);
    pushHistory(url, name);
    try { history.replaceState(null, '', '#play=' + encodeURIComponent(url)); } catch (e) {}
    return;
  }
  var station = stationByUrl(url);
  if (!station) {
    for (var i = 0; i < state.fmLiveRows.length; i++) {
      if (state.fmLiveRows[i].url === url) { station = state.fmLiveRows[i]; break; }
    }
  }
  state.playbackStation = station || { name: name || '', url: url };
  var saverStation = pickSaverStation(state.playbackStation, url);
  // Preserve the original station identity while retrying its OWN verified
  // or curated alternative mounts; never mix stations by similar names.
  // Bound to four direct HTTPS sources and one optional last-resort relay.
  // Token-gated easybroadcast must never go through the relay.
  var isEasyB = station && station.tokenEndpoint && station.tokenType === 'easy_b';
  var relayUrl = isEasyB ? '' : proxyStreamUrl(url);
  state.playbackSources = buildPlaybackSourceList(
    saverStation ? saverStation.url : url,
    state.playbackStation.fallbacks,
    saverStation ? url : '',
    relayUrl
  );
  clearStallRecovery();
  reconnectTries = 0;
  liveSince = 0;
  state.playbackIndex = 0;
  state.playbackGeneration += 1;
  var generation = state.playbackGeneration;
  state.currentName = name || (station && station.name) || '';
  var altBox = $('player-alt');
  if (altBox) { altBox.hidden = true; altBox.innerHTML = ''; }
  $('player').hidden = false;
  $('player-name').textContent = state.currentName;
  renderPlayerMeta();
  renderExpandedPlayerIdentity();
  setPlayerStatus('connecting');
  updateDocTitle();
  renderQuickBar();
  applyVolume();
  startCurrentPlayback(generation);
  pushHistory(url, state.currentName);
  countStationPlay(url);
  try { localStorage.setItem('ra-last', JSON.stringify({ url: url, name: state.currentName })); } catch (e) {}
  setMedia(state.currentName);
  try { history.replaceState(null, '', '#play=' + encodeURIComponent(url)); } catch (e) {}
}




/* ================= sleep timer ================= */

var SLEEP_STEPS = [15, 30, 60];
var sleepIdx = -1;
var sleepEndsAt = 0;
var sleepTick = null;

function renderSleepBtn() {
  var btn = $('sleep-btn');
  if (!btn) return;
  if (!sleepEndsAt) { btn.innerHTML = ic('timer'); btn.classList.remove('active'); return; }
  var left = Math.max(0, sleepEndsAt - Date.now());
  var m = Math.floor(left / 60000);
  var s = Math.floor((left % 60000) / 1000);
  btn.textContent = m + ':' + (s < 10 ? '0' : '') + s;
  btn.classList.add('active');
}

function stopSleepTimer(silent) {
  sleepIdx = -1;
  sleepEndsAt = 0;
  if (sleepTick) { clearInterval(sleepTick); sleepTick = null; }
  renderSleepBtn();
  if (!silent) toast(t('sleep_clear'));
}

function sleepCheck() {
  if (!sleepEndsAt) { stopSleepTimer(true); return; }
  if (Date.now() >= sleepEndsAt) {
    try { $('audio').pause(); } catch (e) {}
    stopSleepTimer(true);
    toast(t('sleep_done'));
    return;
  }
  renderSleepBtn();
}

function startSleepTimer(minutes) {
  sleepEndsAt = Date.now() + minutes * 60000;
  renderSleepBtn();
  if (sleepTick) clearInterval(sleepTick);
  sleepTick = setInterval(sleepCheck, 1000);
  toast(t('sleep_set').replace('{n}', minutes));
}

function toggleSleepTimer() {
  sleepIdx += 1;
  if (sleepIdx >= SLEEP_STEPS.length) { stopSleepTimer(false); return; }
  startSleepTimer(SLEEP_STEPS[sleepIdx]);
}

/* ================= radio alarm ================= */

var alarmTick = null;
var alarmLastFired = '';

function alarmState() {
  try { return JSON.parse(localStorage.getItem('ra-alarm') || 'null'); } catch (e) { return null; }
}

function renderAlarmBtn() {
  var btn = $('alarm-btn');
  if (!btn) return;
  var a = alarmState();
  btn.classList.toggle('active', !!a);
  btn.title = a ? t('alarm_aria') + ' — ' + a.time : t('alarm_aria');
}

function openAlarmModal() {
  var m = $('alarm-modal');
  if (!m) return;
  var a = alarmState();
  var last = null;
  try { last = JSON.parse(localStorage.getItem('ra-last') || 'null'); } catch (e) {}
  $('alarm-station').textContent = t('alarm_station').replace('{name}', (a && a.name) || (last && last.name) || t('alarm_no_station'));
  $('alarm-time').value = (a && a.time) || '06:00';
  m.hidden = false;
  $('alarm-time').focus();
}

function closeAlarmModal() {
  var m = $('alarm-modal');
  if (m) m.hidden = true;
}

function saveAlarm() {
  var time = $('alarm-time').value || '';
  var last = null;
  try { last = JSON.parse(localStorage.getItem('ra-last') || 'null'); } catch (e) {}
  if (!/^\d{2}:\d{2}$/.test(time) || !last || !safeHttpsUrl(last.url)) { toast(t('alarm_no_station')); return; }
  try { localStorage.setItem('ra-alarm', JSON.stringify({ time: time, url: last.url, name: last.name || '' })); } catch (e) {}
  closeAlarmModal();
  renderAlarmBtn();
  toast(t('alarm_set').replace('{time}', time).replace('{name}', last.name || ''));
}

function clearAlarm() {
  try { localStorage.removeItem('ra-alarm'); } catch (e) {}
  closeAlarmModal();
  renderAlarmBtn();
  toast(t('alarm_cleared'));
}

function checkAlarm() {
  var a = alarmState();
  if (!a || !a.time) return;
  var now = new Date();
  var p = function (n) { return (n < 10 ? '0' : '') + n; };
  var hhmm = p(now.getHours()) + ':' + p(now.getMinutes());
  if (hhmm !== a.time || alarmLastFired === now.toDateString()) return;
  alarmLastFired = now.toDateString();
  if (!safeHttpsUrl(a.url)) return;
  toast(t('alarm_fired').replace('{name}', a.name || ''));
  play(a.url, a.name || '');
}



/* ================= player EQ animation (decorative) ================= */

var visRaf = null;
var visBars = null;

function visFrame() {
  var cv = $('player-vis');
  if (!cv || !cv.getContext) { visRaf = null; return; }
  var ctx = cv.getContext('2d');
  var w = cv.width, h = cv.height;
  if (!visBars) {
    visBars = [];
    for (var i = 0; i < 14; i++) visBars.push(Math.random());
  }
  ctx.clearRect(0, 0, w, h);
  var grad = ctx.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0, 'rgba(243,233,201,.35)');
  grad.addColorStop(1, '#f3e9c9');
  ctx.fillStyle = grad;
  var bw = w / visBars.length;
  for (var b = 0; b < visBars.length; b++) {
    visBars[b] += (Math.random() - 0.5) * 0.4;
    if (visBars[b] > 1) visBars[b] = 1;
    if (visBars[b] < 0.08) visBars[b] = 0.08 + Math.random() * 0.25;
    var bh = visBars[b] * (h - 2);
    ctx.fillRect(b * bw + 1, h - bh, Math.max(2, bw - 2), bh);
  }
  visRaf = requestAnimationFrame(visFrame);
}

function visStop() {
  if (visRaf) { cancelAnimationFrame(visRaf); visRaf = null; }
  var cv = $('player-vis');
  if (cv && cv.getContext) {
    try { cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); } catch (e) {}
  }
}



var playbackErrorReportedGen = -1;


function reportPlaybackError(generation, reason) {
  /* Fire-and-forget like the play counter: +1 on err-total and the coarse
     failure kind key. One report per playback generation so automatic
     retries through alternative sources do not inflate the counts. */
  if (generation === playbackErrorReportedGen) return;
  playbackErrorReportedGen = generation;
  if (window.radioAtlasTrack) window.radioAtlasTrack('station_play_error');
  visitorCounterRequest('hit', {}, 'err-total').catch(function () {});
  visitorCounterRequest('hit', {}, 'err-' + coarsePlaybackError(reason)).catch(function () {});
}

function countStationPlay(url) {
  // Fire-and-forget: +1 on this station's Abacus play key.
  var key = playCountKey(url);
  if (!key) return;
  state.playHeat = state.playHeat || {};
  state.playHeat[key] = (Number(state.playHeat[key]) || 0) + 1;
  renderTrending();
  visitorCounterRequest('hit', {}, key)
    .catch(function (error) { console.warn('Radio Atlas play counter:', error); });
}



var mediaSessionActionsBound = false;
function wireMediaSessionActions() {
  if (mediaSessionActionsBound || !('mediaSession' in navigator) || !navigator.mediaSession.setActionHandler) return;
  var audio = $('audio');
  var actions = {
    play: function () { try { audio.play(); } catch (e) {} },
    pause: function () { audio.pause(); },
    previoustrack: function () { playStepStation(-1); },
    nexttrack: function () { playStepStation(1); }
  };
  for (var key in actions) {
    try { navigator.mediaSession.setActionHandler(key, actions[key]); } catch (e) {}
  }
  mediaSessionActionsBound = true;
}
function setMediaPlaybackState(kind) {
  if (!('mediaSession' in navigator)) return;
  try { navigator.mediaSession.playbackState = kind; } catch (e) {}
}


function aliveAlternativeStations(limit) {
  var cur = state.playbackStation || {};
  var out = [];
  var seen = {};
  var list = state.fm || [];
  var cc = cur.cc || '';
  var myTags = String(cur.tags || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
  for (var pass = 0; pass < 2 && out.length < limit; pass++) {
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!s || seen[s.url] || s.url === cur.url) continue;
      if (!safeHttpsUrl(s.url) || !/^https:/i.test(s.url)) continue;
      var c = state.streamChecks ? state.streamChecks[s.url] : null;
      if (!c || !c.alive) continue;
      if (pass === 0) {
        if (!cc || s.cc !== cc) continue;
      } else {
        var stTags = String(s.tags || '').split(',').map(function (x) { return x.trim(); }).filter(Boolean);
        var overlap = myTags.some(function (tg) { return stTags.indexOf(tg) !== -1; });
        if (!myTags.length || !overlap) continue;
      }
      seen[s.url] = 1;
      out.push(s);
      if (out.length >= limit) break;
    }
  }
  return out;
}
function renderPlayerAlternatives() {
  var box = $('player-alt');
  if (!box) return;
  var alts = aliveAlternativeStations(3);
  if (!alts.length) { box.hidden = true; box.innerHTML = ''; return; }
  var html = '<span class="alt-label">' + esc(t('alt_title')) + '</span>';
  for (var i = 0; i < alts.length; i++) {
    html += '<button class="chip alt-chip" type="button" data-alt-url="' + esc(alts[i].url) + '" data-alt-name="' + esc(alts[i].name || '') + '">' + esc(alts[i].name || '') + '</button>';
  }
  box.innerHTML = html;
  box.hidden = false;
}


var API = { play: play, setMedia: setMedia, loadHlsLib: loadHlsLib, attachHls: attachHls, closeAlarmModal: closeAlarmModal, syncPlayerFavorite: syncPlayerFavorite, stopSleepTimer: stopSleepTimer };
var booted = false;
export function boot() {
  if (booted) return API;
  booted = true;
  RA_MODULES.player = API;
  raMergeStr(STR_PLAYER);
  applyI18n();

  var audio = $('audio');
  var toggle = $('player-toggle');
  var expand = $('player-expand');
  var controls = $('player-controls');
  function syncToggle() {
    var key = audio.paused ? 'player_play_aria' : 'player_pause_aria';
    toggle.innerHTML = ic(audio.paused ? 'play' : 'pause');
    toggle.setAttribute('data-i18n-aria', key);
    toggle.setAttribute('aria-label', t(key));
  }
  toggle.addEventListener('click', function () {
    if (reconnectTimer && audio.paused) { clearStallRecovery();startCurrentPlayback(state.playbackGeneration, true); }
    else if (audio.paused) audio.play().catch(syncToggle);
    else audio.pause();
  });
  ['play', 'pause', 'ended', 'emptied'].forEach(function (event) {
    audio.addEventListener(event, syncToggle);
  });
  function setPlayerExpanded(open) {
    controls.hidden=!open;
    $('player').classList.toggle('player-expanded',open);
    expand.setAttribute('aria-expanded',String(open));
    if(open){
      var mobile=window.matchMedia&&window.matchMedia('(max-width:720px)').matches;
      $('player').setAttribute('role',mobile?'dialog':'region');
      if(mobile)$('player').setAttribute('aria-modal','true');
      else $('player').removeAttribute('aria-modal');
      $('player').setAttribute('aria-label',state.currentName||t('player_controls'));
      renderExpandedPlayerIdentity();
      (mobile?$('player-collapse'):$('player-prev')).focus();
      if(!audio.paused&&!visRaf)visRaf=requestAnimationFrame(visFrame);
    }else{
      $('player').setAttribute('role','region');
      $('player').removeAttribute('aria-modal');
      expand.focus();
      visStop();
    }
  }
  expand.addEventListener('click',function(){setPlayerExpanded(controls.hidden);});
  $('player-collapse').addEventListener('click',function(){setPlayerExpanded(false);});
  $('player-favorite').addEventListener('click',function(){
    var station=state.playbackStation;
    if(station&&station.url)toggleFav(station);
    syncPlayerFavorite();
  });
  $('player-share').addEventListener('click',function(){
    var station=state.playbackStation;
    if(station&&station.url)shareStation(station.url,state.currentName||station.name);
  });
  $('player-retry').addEventListener('click',function(){
    var station=state.playbackStation;
    if(station&&station.url)play(station.url,state.currentName||station.name);
  });
  $('player-close').addEventListener('click', function () {
    clearSourceWatchdog();
    clearStallRecovery();
    liveSince = 0;
    state.playbackGeneration += 1;
    state.playbackSources = [];
    state.playbackStation = null;
    var a = $('audio');
    a.pause();
    a.removeAttribute('src');
    destroyHls();
    visStop();
    var ext = $('player-ext');
    var official = $('player-official');
    if (ext) ext.hidden = true;
    if (official) official.hidden = true;
    var altBox = $('player-alt');
    if (altBox) { altBox.hidden = true; altBox.innerHTML = ''; }
    $('player').hidden = true;
    controls.hidden = true;
    $('player').classList.remove('player-expanded');
    $('player').removeAttribute('aria-modal');
    expand.setAttribute('aria-expanded', 'false');
    setMediaPlaybackState('none');
    updateDocTitle();
    renderQuickBar();
  });
  $('vol-mute').addEventListener('click', toggleMute);
  $('vol-slider').addEventListener('input', function () {
    state.playerVolume = Math.max(0, Math.min(100, Number(this.value) || 0));
    if (state.playerVolume > 0) state.playerMuted = false;
    saveVolume();
    applyVolume();
  });
  $('player-prev').addEventListener('click', function () { playStepStation(-1); });
  $('player-next').addEventListener('click', function () { playStepStation(1); });
  var playerAltBox = $('player-alt');
  if (playerAltBox) playerAltBox.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('button.alt-chip') : null;
    if (!b) return;
    play(b.getAttribute('data-alt-url'), b.getAttribute('data-alt-name'));
  });
  loadVolume();


  var measuredGeneration = -1;
  var sessionProgress = null;
  $('audio').addEventListener('playing', function () {
    sessionProgress=null;
    clearSourceWatchdog();
    clearStallRecovery();
    liveSince = Date.now();
    if (measuredGeneration !== state.playbackGeneration) {
      measuredGeneration = state.playbackGeneration;
      if (window.radioAtlasTrack) window.radioAtlasTrack('station_play');
    }
    setPlayerStatus('live');
    setMediaPlaybackState('playing');
    if (!visRaf && !controls.hidden && !$('player-vis').hidden) visRaf = requestAnimationFrame(visFrame);
  });
  $('audio').addEventListener('pause', function () {
    sessionProgress=null;
    // The event of our own pause between sources arrives after the next attempt
    // has started. Treating it as the listener's used to cancel the 9s watchdog,
    // which left a dead station on "connecting" for good.
    if (ownPause) { ownPause = false; return; }
    if (this.ended) return;
    // A late pause must not relabel a station whose sources all failed.
    if (state.playbackAttemptFailed && state.playbackIndex >= state.playbackSources.length) return;
    clearSourceWatchdog();
    clearStallRecovery();
    liveSince = 0;
    setPlayerStatus('paused');
    setMediaPlaybackState('paused');
    visStop();
  });
  $('audio').addEventListener('waiting', function () { sessionProgress=null; if (!reconnectTimer) setPlayerStatus('connecting'); watchStall(); });
  // "stalled" also fires while buffered audio is still playing, so it only arms
  // the silence check and never replaces the live status by itself.
  $('audio').addEventListener('stalled', watchStall);
  $('audio').addEventListener('ended', function () { reconnectLive('live stream ended'); });
  $('audio').addEventListener('seeking', function () { sessionProgress=null; });
  $('audio').addEventListener('timeupdate', function () {
    if (typeof playbackProgressProof==='function'&&typeof markStationPlaybackProof==='function') {
      var station=state.playbackStation;
      sessionProgress=playbackProgressProof(sessionProgress,{
        generation:state.playbackGeneration,index:state.playbackIndex,url:station&&station.url,
        mediaTime:this.currentTime,now:Date.now(),paused:this.paused||!state.isAudioPlaying,
        seeking:this.seeking,readyState:this.readyState
      });
      if(sessionProgress&&sessionProgress.confirmed&&markStationPlaybackProof(sessionProgress.url,
          state.playbackSources[state.playbackIndex]!==sessionProgress.url,sessionProgress.generation,sessionProgress.index)){
        if(typeof renderFM==='function')renderFM();
        if(typeof renderEG==='function')renderEG();
        if(typeof renderAR==='function')renderAR();
        if(typeof renderRel==='function')renderRel();
        if(typeof renderFav==='function')renderFav();
        if(typeof refreshStationProofCards==='function')refreshStationProofCards();
      }
    }
    if (liveSince && reconnectTries && Date.now() - liveSince > 30000) reconnectTries = 0;
  });
  window.addEventListener('online', function () {
    if (!reconnectTimer) return;
    clearTimeout(reconnectTimer);reconnectTimer = null;
    startCurrentPlayback(state.playbackGeneration, true);
  });
  $('audio').addEventListener('error', function () {
    if (hls || !state.playbackSources.length) return;
    var source = $('audio').currentSrc;
    if (source && source === state.playbackSources[state.playbackIndex]) {
      failCurrentPlayback(state.playbackGeneration, 'HTML audio element error', source);
    }
  });
  $('audio').addEventListener('play', function () {
    ownPause = false; // load() may drop the queued pause event
    // Native controls, keyboard and Media Session can resume the existing source.
    if (!this.paused && typeof RA_MODULES !== 'undefined' && RA_MODULES.sdr && typeof RA_MODULES.sdr.stopReceivers === 'function') RA_MODULES.sdr.stopReceivers();
    state.playbackRequestedInSession = true;
    if (hls && !hls.__raStarted) {
      hls.__raStarted = true;
      try { hls.startLoad(); } catch (e) {}
    }
  });


  document.addEventListener('keydown',function(e){
    if($('player').classList.contains('player-expanded')&&window.matchMedia&&window.matchMedia('(max-width:720px)').matches){
      if(e.key==='Escape'){e.preventDefault();setPlayerExpanded(false);return;}
      if(e.key==='Tab'){
        var focusable=Array.from(controls.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),audio[controls]')).filter(function(el){return !el.hidden&&el.getClientRects().length;});
        if(focusable.length){
          if(e.shiftKey&&document.activeElement===focusable[0]){e.preventDefault();focusable[focusable.length-1].focus();}
          else if(!e.shiftKey&&document.activeElement===focusable[focusable.length-1]){e.preventDefault();focusable[0].focus();}
        }
      }
    }
    if (e.key === 'Escape') {
      if (!$('sdr-modal').hidden) closeSDR();
      if (!$('kiwi-modal').hidden) closeKiwiAudio();
      if (!$('palette-modal').hidden) paletteClose();
      if (!$('alarm-modal').hidden) closeAlarmModal();
    }
    var ptag = ((e.target && e.target.tagName) || '').toLowerCase();
    if (ptag === 'input' || ptag === 'select' || ptag === 'textarea') return;
    if ($('player').hidden) return;
    if (e.key === ' ' && ptag !== 'button') {
      e.preventDefault();
      try {
        var au = $('audio');
        if (au.paused) au.play().catch(function () {}); else au.pause();
      } catch (err) {}
      return;
    }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      state.playerVolume = Math.max(0, Math.min(100, state.playerVolume + (e.key === 'ArrowUp' ? 5 : -5)));
      if (state.playerVolume > 0) state.playerMuted = false;
      var sl = $('vol-slider');
      if (sl) sl.value = String(state.playerVolume);
      saveVolume();
      applyVolume();
      return;
    }
    if (e.key === 'ArrowLeft') { playStepStation(-1); return; }
    if (e.key === 'ArrowRight') { playStepStation(1); return; }
    if (e.key === 'm' || e.key === 'M') toggleMute();
  });


  $('sleep-btn').addEventListener('click', toggleSleepTimer);
  $('alarm-btn').addEventListener('click', openAlarmModal);
  $('alarm-save').addEventListener('click', saveAlarm);
  $('alarm-clear').addEventListener('click', clearAlarm);
  $('alarm-close').addEventListener('click', closeAlarmModal);


  renderAlarmBtn();
  if(state.playbackStation)renderExpandedPlayerIdentity();
  alarmTick = setInterval(checkAlarm, 15000);


  return API;
}
