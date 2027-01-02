/* GA Consent Mode (advanced): tag loads immediately with analytics_storage
   denied (cookieless aggregate pings); granting consent enables cookies.
   Measures into the shared Hub property. */
(function () {
  'use strict';
  const id = 'G-Q0JDCHJVJL';
  const key = 'oh.hub.analytics.v1';
  const legacyKey = 'radio-atlas-analytics-v1';
  let allowed = false;
  let loaded = false;
  try {
    const sharedChoice = localStorage.getItem(key);
    // An explicit Hub refusal must override any older Radio-only approval.
    allowed = sharedChoice === 'yes' || (sharedChoice === null && localStorage.getItem(legacyKey) === 'yes');
  } catch {}

  function gtag() {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(arguments);
  }

  const ALLOWED_QUERY_PARAMS = new Set([
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
    'gclid', 'fbclid', 'msclkid'
  ]);

  function sanitizeLocation() {
    const base = location.origin + location.pathname;
    if (!location.search) return base;
    try {
      const incoming = new URLSearchParams(location.search);
      const kept = new URLSearchParams();
      for (const [k, v] of incoming.entries()) {
        const lower = k.toLowerCase();
        if (ALLOWED_QUERY_PARAMS.has(lower)) kept.append(lower, v);
      }
      const qs = kept.toString();
      return qs ? base + '?' + qs : base;
    } catch {
      return base;
    }
  }

  function sanitizeReferrer() {
    if (!document.referrer) return '';
    try {
      const url = new URL(document.referrer);
      if (url.protocol === 'http:' || url.protocol === 'https:') {
        return url.origin + '/';
      }
    } catch {}
    return '';
  }

  function start() {
    if (loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    if (!window.gtag) window.gtag = gtag;
    if (!window.__ohConsentDefault) {
      window.__ohConsentDefault = 1;
      gtag('consent', 'default', {ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied',functionality_storage:'granted',security_storage:'granted',wait_for_update:500});
      gtag('set', 'ads_data_redaction', true);
      // Do not propagate measurement identifiers through navigational query strings.
      gtag('set', 'url_passthrough', false);
      if (allowed) gtag('consent', 'update', { analytics_storage: 'granted' });
    }
    gtag('js', new Date());
    gtag('config', id, {
      // Match the shared Hub cookie namespace without expanding host scope.
      cookie_prefix: 'oh',
      cookie_domain: 'none',
      cookie_path: '/',
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: sanitizeLocation(),
      page_referrer: sanitizeReferrer(),
      send_page_view: true
    });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + id;
    document.head.append(script);
  }

  const events = new Set([
    'station_play', 'station_play_error',
    'pwa_install', 'language_change',
    'country_filter', 'language_filter', 'genre_filter'
  ]);
  window.radioAtlasTrack = function (name) {
    if (events.has(name)) gtag('event', name);
  };

  const filters = {
    'fm-country': 'country_filter',
    'fm-language': 'language_filter',
    'fm-tag': 'genre_filter'
  };
  document.addEventListener('change', function (event) {
    const name = filters[event.target.id];
    if (name) window.radioAtlasTrack(name);
  });
  document.addEventListener('click', function (event) {
    if (event.target.closest('#lang-btn')) window.radioAtlasTrack('language_change');
  });
  window.addEventListener('appinstalled', function () {
    window.radioAtlasTrack('pwa_install');
  });

  const settings = document.createElement('details');
  const label = document.createElement('summary');
  const status = document.createElement('p');
  const accept = document.createElement('button');
  const decline = document.createElement('button');
  accept.type = decline.type = 'button';
  status.setAttribute('aria-live', 'polite');
  settings.append(label, status, accept, ' ', decline);
  (document.querySelector('footer') || document.body).append(settings);

  function render() {
    const english = document.documentElement.lang === 'en';
    label.textContent = english ? 'Analytics choices' : 'اختيارات إحصاءات الزيارات';
    accept.textContent = english ? 'Allow analytics' : 'السماح بالإحصاءات';
    decline.textContent = english ? 'Decline analytics' : 'رفض الإحصاءات';
    status.textContent = english
      ? (allowed ? 'Analytics cookies are on.' : 'Analytics cookies are off; only anonymous aggregate visits are counted without cookies.')
      : (allowed ? 'ملفات ارتباط الإحصاءات مفعّلة.' : 'ملفات ارتباط الإحصاءات متوقفة؛ بتتحسب زيارات مجمعة مجهولة من غير ملفات ارتباط.');
  }

  function apply(choice) {
    allowed = choice;
    start();
    gtag('consent', 'update', { analytics_storage: allowed ? 'granted' : 'denied' });
    render();
  }

  function choose(choice) {
    try { localStorage.setItem(key, choice ? 'yes' : 'no'); localStorage.setItem(legacyKey, choice ? 'yes' : 'no'); } catch {}
    dispatchEvent(new CustomEvent('oh-consent'));
    apply(choice);
  }

  accept.addEventListener('click', function () { choose(true); });
  decline.addEventListener('click', function () { choose(false); });
  window.addEventListener('storage', function (event) {
    if (event.key === key || event.key === null) apply(event.newValue === 'yes');
  });
  new MutationObserver(render).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['lang']
  });
  render();
  start();
})();
