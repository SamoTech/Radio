/* =====================================================================
   Radio Atlas — easy mode for the SDR tab.
   The listener picks what to hear. This module picks the receiver, the
   frequency and the mode, then shows a small player. Every advanced
   control stays in the page, one tap away, and shares the same session.
   ===================================================================== */

var STR_EASY = {
  ar: {
    easy_mode: 'سهل', pro_mode: 'متقدم', easy_mode_aria: 'طريقة استخدام الراديو',
    easy_title: 'عايز تسمع إيه؟',
    easy_intro: 'دي أجهزة راديو حقيقية حوالين العالم. اختار، وإحنا نختار أنسب جهاز ونضبط التردد.',
    easy_egypt: 'إذاعات مصر', easy_egypt_sub: 'موجة متوسطة من جهاز في قبرص',
    easy_mw: 'إذاعات الشرق الأوسط', easy_mw_sub: 'لفّ على محطات AM القوية',
    easy_sw: 'موجات قصيرة الآن', easy_sw_sub: 'محطات دولية على الهواء حسب الجدول',
    easy_ham: 'هواة الراديو', easy_ham_sub: 'مكالمات حية بين الهواة',
    easy_air: 'طقس الطيران', easy_air_sub: 'نشرة شانون للطيارات فوق الأطلنطي',
    easy_time: 'إشارة الوقت', easy_time_sub: 'دقات الساعة الذرية الأمريكية',
    easy_now: 'على الهواء الآن', easy_now_hint: 'من جدول EIBI. الجدول بيقول إنها بتبث، والسماع بيعتمد على الوقت والمسافة.',
    easy_now_empty: 'مفيش محطات عربي أو إنجليزي في الجدول دلوقتي.', easy_until: 'لحد {t}', easy_listen: 'اسمع',
    easy_loading: 'بنجهّز قائمة الأجهزة…', easy_none: 'مفيش جهاز متاح للتردد ده دلوقتي. جرّب اختيار تاني.',
    easy_none_near: 'الجهاز القريب من مصر مشغول أو مقفول دلوقتي، والأجهزة البعيدة بتلقط محطات تانية. جرّب بعد شوية.',
    easy_prev: 'اللي قبلها', easy_next: 'اللي بعدها', easy_better: 'جرّب جهاز تاني', easy_more: 'تحكم متقدم', easy_less: 'عرض بسيط',
    easy_from: 'الجهاز: {name}', easy_wait: 'بنوصّل بالجهاز…', easy_strong: 'إشارة قوية', easy_medium: 'إشارة متوسطة', easy_weak: 'إشارة ضعيفة، جرّب جهاز تاني',
    easy_resume: 'كمّل آخر جهاز سمعته'
  },
  en: {
    easy_mode: 'Easy', pro_mode: 'Advanced', easy_mode_aria: 'How to use the radio',
    easy_title: 'What do you want to hear?',
    easy_intro: 'These are real radio receivers around the world. Pick something and we choose the receiver and tune it.',
    easy_egypt: 'Egyptian stations', easy_egypt_sub: 'Medium wave from a receiver in Cyprus',
    easy_mw: 'Middle East stations', easy_mw_sub: 'Step through strong AM stations',
    easy_sw: 'Shortwave now', easy_sw_sub: 'International stations on the schedule',
    easy_ham: 'Ham radio', easy_ham_sub: 'Live conversations between amateurs',
    easy_air: 'Aviation weather', easy_air_sub: 'Shannon bulletin for Atlantic flights',
    easy_time: 'Time signal', easy_time_sub: 'Ticks of the US atomic clock',
    easy_now: 'On air now', easy_now_hint: 'From the EIBI schedule. Scheduled means on air; hearing it depends on time and distance.',
    easy_now_empty: 'No Arabic or English stations on the schedule right now.', easy_until: 'until {t}', easy_listen: 'Listen',
    easy_loading: 'Preparing the receiver list…', easy_none: 'No receiver covers this frequency right now. Try another choice.',
    easy_none_near: 'The receiver near Egypt is busy or off right now, and distant ones pick up other stations. Try again later.',
    easy_prev: 'Previous', easy_next: 'Next', easy_better: 'Try another receiver', easy_more: 'Advanced controls', easy_less: 'Simple view',
    easy_from: 'Receiver: {name}', easy_wait: 'Connecting to the receiver…', easy_strong: 'Strong signal', easy_medium: 'Fair signal', easy_weak: 'Weak signal, try another receiver',
    easy_resume: 'Continue with your last receiver'
  }
};

/* Receiver areas: [latitude, longitude] of where the signal is best heard. */
var AREA = { levant: [34.9, 33.2], ireland: [53, -8], usa: [39, -100], europe: [49, 9] };
/* Measured 16 Dec 2026: receivers in Hungary, Sardinia and Qatar play other
   stations on Cairo's channels, so a named station never opens that far away.
   When Cyprus is offline or ip-limited, a secondary Eastern Med radius (1700 km)
   allows verified Greek/Aegean receivers (e.g. sv8rv, sv3dvo) while still excluding
   Hungary (~1860 km). */
var EGYPT_REACH_KM = 800;
var EGYPT_FALLBACK_REACH_KM = 1700;
var EASY_MODE_KEY = 'ra-sdr-mode';

/* Activities hold a list so Previous/Next always means "another station". */
function easyActivity(id, utcHour) {
  var day = utcHour >= 6 && utcHour < 17;
  if (id === 'egypt') return { area: AREA.levant, reach: EGYPT_REACH_KM, fallbackReach: EGYPT_FALLBACK_REACH_KM, step: '9', items: [
    { f: 864, m: 'am', ar: 'القرآن الكريم', en: 'Quran Radio' }, { f: 819, m: 'am', ar: 'البرنامج العام', en: 'General Programme' },
    { f: 774, m: 'am', ar: 'الشرق الأوسط', en: 'Middle East Radio' }, { f: 711, m: 'am', ar: 'الشباب والرياضة', en: 'Youth and Sport' }] };
  if (id === 'mw') return { area: AREA.levant, step: '9', items: [567, 603, 639, 702, 756, 846, 900, 963, 1089, 1233, 1377, 1467].map(function (f) {
    return { f: f, m: 'am', ar: 'موجة متوسطة', en: 'Medium wave' }; }) };
  if (id === 'ham') return { area: AREA.europe, step: '1', items: (day ? [[14200, 'usb'], [14250, 'usb'], [18130, 'usb'], [21250, 'usb']] : [[7100, 'lsb'], [7150, 'lsb'], [3700, 'lsb'], [3760, 'lsb']]).map(function (x) {
    return { f: x[0], m: x[1], ar: 'هواة الراديو', en: 'Ham radio' }; }) };
  if (id === 'air') return { area: AREA.ireland, step: '1', items: (day ? [8957, 13264, 5505] : [5505, 3413, 8957]).map(function (f) {
    return { f: f, m: 'usb', ar: 'طقس الطيران، شانون', en: 'Shannon aviation weather' }; }) };
  if (id === 'time') return { area: AREA.usa, step: '1', items: [10000, 15000, 5000].map(function (f) {
    return { f: f, m: 'am', ar: 'إشارة الوقت WWV', en: 'WWV time signal' }; }) };
  return null;
}

function easyKm(a, b) {
  var r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
  var h = Math.pow(Math.sin(dLat / 2), 2) + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.pow(Math.sin(dLon / 2), 2);
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
/* Order receivers for one frequency: must cover it and have a free seat, then
   near the signal, quiet location, proven audio. Pure, so it can be tested. */
function easyRank(rows, freq, area, proven, skip, reach) {
  return rows.filter(function (r) {
    return skip.indexOf(r.url) === -1 && r.maxUsers > r.users &&
      (!Array.isArray(r.bandRange) || (freq >= r.bandRange[0] && freq <= r.bandRange[1])) &&
      (!reach || (Array.isArray(r.gpsCoords) && easyKm(area, r.gpsCoords) <= reach));
  }).map(function (r) {
    var km = Array.isArray(r.gpsCoords) ? easyKm(area, r.gpsCoords) : 6000;
    return { row: r, cost: km / 400 + (r.lastSeen ? 20 : 0) - Math.min(50, Number(r.snr) || 0) / 10 - (proven(r.url) ? 6 : 0) - Math.min(3, r.maxUsers - r.users) / 3 };
  }).sort(function (a, b) { return a.cost - b.cost; }).map(function (x) { return x.row; });
}
/* Schedule rows read "country | station | language | target". */
function easyOnAir(rows, onAir, limit) {
  var seen = Object.create(null), out = [];
  rows.forEach(function (x) {
    var part = String(x.n || '').split('|').map(function (v) { return v.trim(); });
    if (part.length < 4 || (part[2] !== 'A' && part[2] !== 'E') || part[0] === 'ISR' || x.f < 3900 || x.f > 26100) return;
    // Targets within reach of European and Middle Eastern receivers.
    if (!/^(ME|NME|EEu|WEu|CEu|SEu|NEu|Eu|[NWECS]?Af|As|WAs|CAs|SAs|IRN|TUR)$/i.test(part[3])) return;
    if (/volmet|fax|rtty|coast|radio data|navtex|meteo/i.test(part[1]) || onAir(x) !== true) return;
    var key = part[1].toLowerCase();
    if (seen[key]) return;
    seen[key] = true;
    out.push({ f: x.f, m: 'am', ar: part[1], en: part[1], lang: part[2], end: x.e });
  });
  return out.sort(function (a, b) { return (a.lang === 'A' ? 0 : 1) - (b.lang === 'A' ? 0 : 1) || a.f - b.f; }).slice(0, limit);
}

var current = null; // { activity, index, tried }
function sdr() { return RA_MODULES.sdr; }
function label(item) { return state.lang === 'en' ? item.en : item.ar; }
function scheduleNow() { return easyOnAir(state.eibi || [], sdr().kiwiOnAirNow, 14); }

function setMode(mode) {
  var easy = mode !== 'pro';
  $('sdr-easy').hidden = !easy;
  $('sdr-pro').hidden = easy;
  $('kiwi-modal').classList.toggle('kiwi-simple', easy);
  $('kiwi-easy-more').textContent = t(easy ? 'easy_more' : 'easy_less');
  ['easy', 'pro'].forEach(function (id) { $('sdr-mode-' + id).setAttribute('aria-pressed', String((id === 'easy') === easy)); });
  try { localStorage.setItem(EASY_MODE_KEY, easy ? 'easy' : 'pro'); } catch (e) {}
}
function renderSchedule() {
  var box = $('easy-now-list');
  if (!box) return;
  var rows = scheduleNow();
  box.innerHTML = rows.map(function (x, i) {
    return '<button class="easy-row" type="button" data-easy-now="' + i + '"><span class="easy-row-play pl" aria-hidden="true"></span><strong>' + esc(x.en) + '</strong><small dir="ltr">' +
      esc(String(x.f)) + ' kHz · ' + esc(x.lang === 'A' ? languageLabel('arabic') : languageLabel('english')) + '</small></button>';
  }).join('') || '<p class="hint">' + esc(t(state.eibi && state.eibi.length ? 'easy_now_empty' : 'easy_loading')) + '</p>';
  var last = $('sdr-resume');
  $('easy-resume').hidden = !last || last.hidden;
}
function easyPickOwrx(area, skip, reach) {
  var list = typeof state !== 'undefined' && state.webSdrs && Array.isArray(state.webSdrs.openwebrx) ? state.webSdrs.openwebrx : [];
  return list.filter(function (r) {
    if (!r || !r.url || !/^https:/i.test(r.url) || skip.indexOf(r.url) !== -1) return false;
    var lat = Number(r.lat), lon = Number(r.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return false;
    return !reach || easyKm(area, [lat, lon]) <= reach;
  }).sort(function (a, b) {
    return easyKm(area, [Number(a.lat), Number(a.lon)]) - easyKm(area, [Number(b.lat), Number(b.lon)]);
  })[0] || null;
}
function tune(fresh) {
  var item = current.activity.items[current.index];
  if (fresh) current.tried = [];
  var open = sdr().kiwiCurrentUrl();
  // Changing station on a connected receiver keeps the connection.
  if (!fresh && current.keep && open) {
    sdr().tuneKiwi(item.f, item.m, current.activity.step);
    paint();
    return;
  }
  var choices = sdr().kiwiChoices();
  var ranked = easyRank(choices, item.f, current.activity.area, sdr().kiwiProven, current.tried, current.activity.reach);
  if (!ranked.length && current.activity.fallbackReach) {
    ranked = easyRank(choices, item.f, current.activity.area, sdr().kiwiProven, current.tried, current.activity.fallbackReach);
  }
  if (!ranked.length && current.activity.fallbackReach && typeof sdr().openOpenWebRx === 'function') {
    var owrx = easyPickOwrx(current.activity.area, current.tried, current.activity.fallbackReach);
    if (owrx) {
      current.tried.push(owrx.url);
      current.keep = false;
      sdr().openOpenWebRx(owrx.url, owrx.name);
      return;
    }
  }
  if (!ranked.length) { toast(t(!state.receivers.length ? 'easy_loading' : current.activity.reach ? 'easy_none_near' : 'easy_none')); return; }
  current.tried.push(ranked[0].url);
  current.keep = true;
  sdr().tuneKiwi(item.f, item.m, current.activity.step);
  sdr().openKiwiAudio(ranked[0].url, ranked[0].name);
  paint();
}
function start(activity, index) {
  if (!activity || !activity.items.length) { toast(t('easy_now_empty')); return; }
  current = { activity: activity, index: index || 0, tried: [], keep: false };
  setMode('easy');
  tune(true);
}
function move(step) {
  if (!current) { sdr().stepKiwi(step); return; }
  var n = current.activity.items.length;
  current.index = (current.index + step + n) % n;
  tune(false);
}
function another() {
  if (!current) { sdr().navigateKiwi(1); return; }
  current.keep = false;
  tune(false);
}
/* The activity's own frequencies, drawn to scale under the needle. */
function paintScale(freq) {
  var box = $('kiwi-easy-scale');
  if (!box || !box.setAttribute) return;
  var marks = (current ? current.activity.items.map(function (x) { return x.f; }) : [freq]).filter(function (f, i, all) { return all.indexOf(f) === i; }).sort(function (a, b) { return a - b; });
  var low = Math.min(freq, marks[0]), high = Math.max(freq, marks[marks.length - 1]), pad = Math.max((high - low) * 0.12, 20);
  var at = function (f) { return ((f - low + pad) / (high - low + pad * 2) * 100).toFixed(2) + '%'; };
  var key = marks.join() + low + high;
  if (box.getAttribute('data-key') !== key) {
    box.setAttribute('data-key', key);
    box.innerHTML = marks.map(function (f) { return '<b style="left:' + at(f) + '">' + f + '</b>'; }).join('') + '<i></i>';
  }
  box.lastChild.style.left = at(freq);
}
function paint() {
  if ($('kiwi-modal').hidden) return;
  var info = sdr().kiwiDiagnostics(), freq = Number($('kiwi-freq').value);
  var item = current && current.activity.items[current.index];
  if (item && item.f !== freq) item = null; // tuned by hand in the advanced view
  paintScale(freq);
  $('kiwi-easy-name').textContent = item ? label(item) : freq + ' kHz';
  $('kiwi-easy-freq').textContent = freq + ' kHz · ' + String($('kiwi-mode').value).toUpperCase();
  var select = $('kiwi-receiver'), chosen = select.options[select.selectedIndex];
  $('kiwi-easy-from').textContent = t('easy_from').replace('{name}', chosen ? chosen.text.slice(0, 70) : '—');
  var dbm = info.signalDbm, audioRunning = info.contextState === 'running';
  var live = info.frames > 0 && typeof dbm === 'number' && audioRunning;
  var level = !live ? 0 : dbm > -78 ? 3 : dbm > -98 ? 2 : 1;
  $('kiwi-easy-signal').setAttribute('data-level', String(level));
  $('kiwi-easy-signal-text').textContent = live
    ? t(['', 'easy_weak', 'easy_medium', 'easy_strong'][level])
    : (info.frames > 0 && !audioRunning)
      ? t('kiwi_tap_audio')
      : info.failureCode === 'ip_limit'
        ? t('kiwi_ip_limit')
        : (item && current.activity.reach && info.failureCode ? t('easy_none_near') : $('kiwi-status').textContent || t('easy_wait'));
}

/* Called from a Maspero card, possibly before the receiver list has loaded. */
function playEgypt(index) {
  if (sdr() && typeof sdr().warmAudio === 'function') sdr().warmAudio();
  var tries = 0;
  (function ready() {
    if (state.receivers.length) { start(easyActivity('egypt',new Date().getUTCHours()),index); return; }
    if (!tries) toast(t('easy_loading'));
    if (++tries < 50) setTimeout(ready,200);
    else toast(t('easy_none_near'));
  })();
}

var API = { renderEasy: function () { renderSchedule(); paint(); }, startEasy: start, playEgypt: playEgypt };
var booted = false;
export function boot() {
  if (booted) return API;
  booted = true;
  RA_MODULES['sdr-easy'] = API;
  raMergeStr(STR_EASY);
  applyI18n();
  var saved = '';
  try { saved = localStorage.getItem(EASY_MODE_KEY) || ''; } catch (e) {}
  setMode(saved === 'pro' ? 'pro' : 'easy');
  renderSchedule();
  $('sdr-mode-easy').addEventListener('click', function () { setMode('easy'); });
  $('sdr-mode-pro').addEventListener('click', function () { setMode('pro'); });
  $('easy-activities').addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-easy]');
    if (!b) return;
    sdr().warmAudio();
    var id = b.getAttribute('data-easy');
    start(id === 'sw' ? { area: AREA.europe, step: '5', items: scheduleNow() } : easyActivity(id, new Date().getUTCHours()));
  });
  $('easy-now-list').addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-easy-now]');
    if (!b) return;
    sdr().warmAudio();
    start({ area: AREA.europe, step: '5', items: scheduleNow() }, Number(b.getAttribute('data-easy-now')));
  });
  $('easy-resume').addEventListener('click', function () { sdr().warmAudio(); current = null; $('sdr-resume').click(); });
  $('kiwi-easy-prev').addEventListener('click', function () { sdr().warmAudio(); move(-1); });
  $('kiwi-easy-next').addEventListener('click', function () { sdr().warmAudio(); move(1); });
  $('kiwi-easy-better').addEventListener('click', function () { sdr().warmAudio(); another(); });
  $('kiwi-easy-more').addEventListener('click', function () { setMode($('kiwi-modal').classList.contains('kiwi-simple') ? 'pro' : 'easy'); });
  sdr().preferFallback(function (failedUrl) {
    if (!current || !$('kiwi-modal').classList.contains('kiwi-simple')) return null;
    current.tried.push(failedUrl);
    var choices = sdr().kiwiChoices(), freq = Number($('kiwi-freq').value);
    var row = easyRank(choices, freq, current.activity.area, sdr().kiwiProven, current.tried, current.activity.reach)[0];
    if (!row && current.activity.fallbackReach) {
      row = easyRank(choices, freq, current.activity.area, sdr().kiwiProven, current.tried, current.activity.fallbackReach)[0];
    }
    if (!row && current.activity.fallbackReach && typeof sdr().openOpenWebRx === 'function') {
      var owrx = easyPickOwrx(current.activity.area, current.tried, current.activity.fallbackReach);
      if (owrx) {
        current.tried.push(owrx.url);
        sdr().openOpenWebRx(owrx.url, owrx.name);
        return false;
      }
    }
    if (!row && current.activity.reach) { toast(t('easy_none_near')); return false; }
    return row || null;
  });
  setInterval(paint, 500);
  setInterval(renderSchedule, 60000);
  return API;
}
