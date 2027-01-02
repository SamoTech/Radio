#!/usr/bin/env python3
"""Radio Atlas — data updater.

Sources:
- KiwiSDR public directory via the AetherSDR CDN mirror
  (https://cdn.aethersdr.com/kiwi.json — CORS-open hourly mirror of
  kiwisdr.com/public, schema 1). PRIMARY: the legacy rx.kiwisdr.com/json
  origin has been intermittently down during KiwiSDR server changes.
- rx.kiwisdr.com/json/ — legacy origin endpoint, kept as fallback.
- The repo's own published snapshot (raw.githubusercontent.com + GitHub
  Pages data/kiwisdr.json) — the archived daily snapshot inside the
  repository acts as a THIRD mirror (R-03): when both upstreams are down
  the crawler re-serves it with honest timestamps instead of inventing
  freshness, so the SDR tab survives an extended AetherSDR outage.
- Radio-Browser: FULL catalog of all non-broken stations, fetched with
  offset pagination and server failover (de1 -> de2 -> nl1 -> at1 -> fi1), stored with
  trimmed fields so the whole directory ships as one client-side
  searchable snapshot.
- Community world playlists (junguler/m3u-radio-music-playlists on GitHub):
  extra worldwide HTTPS streams from community-checked aggregate playlists,
  merged after the curated lists with URL dedupe (they carry no country
  metadata; Israeli entries are excluded by name markers).
- Own website scraper: broadcaster portals and curated station sites are
  fetched and scanned for direct HTTPS stream URLs (audio manifests,
  icecast status-json.xsl mounts), verified live, saved to
  data/discovered_streams.json; named seeds join the catalog merge.
  Fetches run through the strategy-tier engine (ported from the Deals
  Radar scraper): our bot identity first, then realistic browser profiles
  (desktop Chrome -> Android Chrome -> Googlebot), then the curl_cffi
  Chrome-TLS tier when installed — every tier failure falls through to
  the next instead of failing the fetch, and every answer records which
  client profile produced it (fetch_strategy / "strategy") so blocked
  seeds and false-dead streams are diagnosable from the data.
- Dailymotion live radios (maspero/ERTU simulcasts, channel NMA): each
  radio is cataloged as its official Dailymotion video page — NMA
  restricts embedding to maspero.eg domains only (their player API
  answers "NMA has limited its access to Dailymotion" for any other
  embedder), so in-app embeds are impossible and the app opens the
  video page instead; their signed HLS manifests are bound to the
  requesting IP and expire within hours, so raw m3u8 URLs can never be
  shared with visitors; the player metadata endpoint serves as a soft
  liveness gate only.
- IPRD community playlists: the Arab countries feed the curated Arab tier and
  every other country in the directory (discovered dynamically from the IPRD
  summary index) is merged as a global community tier.
- eyalev/verified-radio-streams: audio-verified https-only global snapshot
  (independent Radio Browser rebuild — also covers Radio-Browser outages).
- Icecast YP (dir.xiph.org/yp.xml): the public Icecast directory, https listen
  URLs only; the YP carries no country field, so Israeli entries are excluded
  by name and host markers (same policy as the community playlists).
- NOAA SWPC: planetary Kp index + 10.7cm solar flux -> band conditions.
- EIBI (eibispace.de): shortwave broadcast schedule, filtered to the
  broadcasts that are on air at crawl time.
- WSPR spots via the public wspr.live ClickHouse endpoint (db1.wspr.live)
  — observed HF propagation: per-band spot counts over the last 2 hours
  plus the longest heard paths.
- WebSDR + OpenWebRX receiver directories from receiverbook.de (map pages
  embed the full receiver list as a JSON variable), with the
  morria/multi-sdr receiver catalog as fallback.
- SatNOGS online ground stations (network.satnogs.org API). Israeli
  stations are excluded by name markers only: the API has no country
  field and a lat/lng bounding box would wrongly drop nearby Palestinian
  stations in the same region.
- Receiver world map: Natural Earth land outlines (world-atlas land-110m
  TopoJSON, public domain) via jsdelivr; GPS coordinates are now kept for
  KiwiSDR and WebSDR/OpenWebRX entries instead of being reduced to a flag.

Failures never wipe the last good snapshot. Station catalogs refresh daily;
KiwiSDR receivers, space weather, and shortwave schedules refresh every 6 hours.
"""

import csv
import gzip
import io
import html
import json
import os
import re
import sys
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import zipfile
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from catalog_shape import is_official, shape_catalog  # noqa: E402

KIWI_MIRROR_URL = "https://cdn.aethersdr.com/kiwi.json"
KIWI_LEGACY_URLS = ["http://rx.kiwisdr.com/json/", "https://rx.kiwisdr.com/json/"]
# P2-6 / R-03: the third KiwiSDR mirror is the archived snapshot published
# from this very repository (raw + GitHub Pages) — self-hosted, so it only
# dies with the repo itself. Served with honest (archived) timestamps.
KIWI_ARCHIVE_URLS = [
    "https://raw.githubusercontent.com/SamoTech/Radio/main/data/kiwisdr.json",
    "https://samotech.github.io/Radio/data/kiwisdr.json",
]
RB_APIS = [
    "https://de1.api.radio-browser.info/json/stations/search",
    "https://de2.api.radio-browser.info/json/stations/search",
    "https://nl1.api.radio-browser.info/json/stations/search",
    "https://at1.api.radio-browser.info/json/stations/search",
    "https://fi1.api.radio-browser.info/json/stations/search",
]
RB_BATCH = 1000
RB_MAX = 500_000
SWPC_KP_URLS = [
    "https://services.swpc.noaa.gov/json/planetary_k_index_1m.json",
    "https://services.swpc.noaa.gov/json/noaa-planetary-k-index.json",
]
SWPC_F107_URLS = [
    "https://services.swpc.noaa.gov/json/f107_cm_flux.json",
    "https://services.swpc.noaa.gov/json/f_10_7_cm_flux.json",
]
EIBI_BASE = "http://www.eibispace.de/dx"
EIBI_FALLBACK_URL = f"{EIBI_BASE}/eibi.txt"
EIBI_MAX_ROWS = 3000
IPRD_BASE = "https://raw.githubusercontent.com/iprd-org/iprd/master/streams"
ARAB_IPRD = {
    "MA": ["ma.m3u"],
    "EG": ["eg.m3u"], "SA": ["sa.m3u"], "DZ": ["dz.m3u"], "TN": ["tn.m3u"],
    "LY": ["ly.m3u"], "SD": ["sd.m3u"], "AE": ["ae.m3u"], "QA": ["qa.m3u"],
    "KW": ["kw.m3u"], "BH": ["bh.m3u"], "OM": ["om.m3u"], "JO": ["jo.m3u"],
    "LB": ["lb.m3u"], "PS": ["ps.m3u"], "IQ": ["iq.m3u"], "YE": ["ye.m3u"],
    "MR": ["mr.m3u"], "SO": ["so.m3u"], "SY": ["sy.m3u"],
}
IPRD_MAX = 1500
IPRD_SUMMARY_URL = "https://iprd-org.github.io/iprd/site_data/summary.json"
IPRD_WORLD_MAX = 4000
ARAB_CC = set(ARAB_IPRD) | {"DJ", "KM"}
VERIFIED_STREAMS_URL = (
    "https://raw.githubusercontent.com/eyalev/verified-radio-streams"
    "/main/stations/all.json"
)
VERIFIED_MAX = 6000
ICECAST_YP_URL = "http://dir.xiph.org/yp.xml"
ICECAST_MAX = 1500

COMMUNITY_PLAYLISTS = (
    "https://raw.githubusercontent.com/junguler/m3u-radio-music-playlists/main/---everything-checked-repo.m3u",
)
COMMUNITY_MAX = 5000
# Community playlists carry no country metadata, so Israeli entries are
# excluded by name/URL markers only (same good-faith policy as SatNOGS).
COMMUNITY_IL_MARKERS = (
    "israel",
    "tel aviv",
    "tel-aviv",
    "jerusalem",
    "haifa",
    "\u05d9\u05e9\u05e8\u05d0\u05dc",
)

CHECK_THREADS = 16
CHECK_TIMEOUT = 8
# Daily liveness checks cover the curated stations plus the most popular
# catalog head (the merge order makes the head the most-clicked stations),
# so the FM view can surface working stations first.
CHECK_HEAD_MAX = 1200
# When Radio-Browser is unreachable the fallback merge path still
# refreshes the liveness snapshot for a bounded curated head.
CHECK_FALLBACK_MAX = 300
# P1-1 differential catalog: عدد ملفات الدلتا اليومية المحفوظة في الفرع؛
# زائر رجع خلال هذا العدد من النسخ بينزام كيلوبايتات، وأكتر من كده
# بيرجع للمسار الكامل (طلب واحد — زي زمان بالظبط).
DELTA_KEEP = 3
UA = "RadioAtlas/1.0 (https://github.com/SamoTech/Radio)"

# ---- Fetch strategy tiers ("direct-first" engine philosophy, ported from
# the Deals Radar scraper) ----
# Station-side fetches (website scraping + stream liveness) start with our
# polite bot identity, then rotate through realistic browser clients when a
# tier comes back blocked: desktop Chrome -> Android Chrome -> Googlebot,
# and finally the curl_cffi tier with a real Chrome TLS fingerprint when the
# package is installed (the update-data workflow installs it; local runs and
# the Validate job simply skip the tier). Escalation happens ONLY on failure,
# so every source that works today keeps its exact current behavior; the
# first blocked tier never kills a fetch, and every answer records WHICH
# client profile produced it (honest diagnostics instead of guessing).
BROWSER_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "en,ar;q=0.9",
}
MOBILE_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36"
    ),
    "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
    "Accept-Language": "en,ar;q=0.9",
}
GOOGLEBOT_HEADERS = {
    "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)",
    "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
}
FETCH_STRATEGY_PROFILES = (
    ("browser", BROWSER_HEADERS),
    ("mobile", MOBILE_HEADERS),
    ("googlebot", GOOGLEBOT_HEADERS),
)


def _curl_cffi_get(url, timeout, headers=None):
    """Optional curl_cffi tier: a real Chrome TLS fingerprint, the last resort
    for hosts that fingerprint the TLS handshake. Returns the response object,
    or None when the package is unavailable (local runs, the Validate job) or
    the request fails — never raises, callers fall through cleanly."""
    try:
        from curl_cffi import requests as _cffi_requests  # type: ignore
    except Exception:  # noqa: BLE001
        return None
    try:
        return _cffi_requests.get(
            url, timeout=timeout, impersonate="chrome", headers=dict(headers or {})
        )
    except Exception:  # noqa: BLE001
        return None


def fetch_bytes_strategies(url, timeout=20, base_headers=None):
    """Fetch a URL through the strategy tiers; returns (data, strategy).

    Tier 0 is the caller's base headers (our polite bot identity by default);
    every failed tier falls through to the next profile, with curl_cffi as
    the final attempt. Raises the last error when every tier fails."""
    tiers = [("bot", dict(base_headers or {"User-Agent": UA}))]
    tiers.extend((name, dict(hdrs)) for name, hdrs in FETCH_STRATEGY_PROFILES)
    last_error = None
    for name, headers in tiers:
        try:
            req = urllib.request.Request(
                url, headers={**headers, "Accept-Encoding": "identity"}
            )
            with urllib.request.urlopen(req, timeout=timeout) as r:
                data = r.read()
                if r.headers.get("Content-Encoding", "").lower() == "gzip":
                    data = gzip.decompress(data)
                return data, name
        except Exception as e:  # noqa: BLE001
            last_error = e
            time.sleep(0.5)
    cffi = _curl_cffi_get(url, timeout)
    if cffi is not None:
        return cffi.content, "curl_cffi"
    raise last_error


DATA_DIR = Path(__file__).resolve().parent.parent / "data"
OFFICIAL_PATH = Path(__file__).resolve().parent / "official_stations.json"
ARABIC_PATH = Path(__file__).resolve().parent / "arabic_stations.json"

# URL patterns of streams known to be permanently dead (expired signatures,
# unreachable hosts) — skipped in community playlist merges (IPRD).
DEAD_URL_PATTERNS = (
    "webradio.tda.dz",
    "vo-live-media.cdb.cdn.orange.com/Content",
    "rj-tok=",
    "live.medi1.com",
    "chadafm.ice.infomaniak.ch",
    "jowradio",
    "stream.alkafeel.net",
    "ch1-32.aac",
    "ch2-32.aac",
    "ch3-32.aac",
    "laghouat.ice.infomaniak.ch",
    "bejaia.ice.infomaniak.ch",
    "biskra.ice.infomaniak.ch",
    "adrar.ice.infomaniak.ch",
    "elbahdja.ice.infomaniak.ch",
    "jil-fm.ice.infomaniak.ch",
    "rai.ice.infomaniak.ch",
    "coran.ice.infomaniak.ch",
    "culture.ice.infomaniak.ch",
    "5c7b683162943.streamlock.net",
    "dcunilive93-lh.akamaihd.net",
    "live-hls-audio-aje-ak.getaj.net",
)


# ---------------------------------------------------------------------------
# Static country landing pages (SEO): generated from the stations snapshot
# into countries/, plus sitemap.xml and robots.txt at the repo root. Pages
# are regenerated on every stations refresh and committed by the workflow.
# ---------------------------------------------------------------------------

SITE_URL = "https://samotech.github.io/Radio/"
REPO_ROOT = Path(__file__).resolve().parent.parent
COUNTRY_PAGE_STATIONS = 60

# Countries that get a landing page: the Arab world plus the biggest
# broadcast markets. Countries not in this map simply get no page.
COUNTRY_NAMES_AR = {
    "EG": "مصر", "SA": "السعودية", "AE": "الإمارات", "KW": "الكويت",
    "QA": "قطر", "BH": "البحرين", "OM": "عُمان", "JO": "الأردن",
    "LB": "لبنان", "PS": "فلسطين", "SY": "سوريا", "IQ": "العراق",
    "YE": "اليمن", "SD": "السودان", "LY": "ليبيا", "TN": "تونس",
    "DZ": "الجزائر", "MA": "المغرب", "MR": "موريتانيا", "SO": "الصومال",
    "DJ": "جيبوتي", "KM": "جزر القمر",
    "US": "الولايات المتحدة", "GB": "المملكة المتحدة", "FR": "فرنسا",
    "DE": "ألمانيا", "IT": "إيطاليا", "ES": "إسبانيا", "PT": "البرتغال",
    "NL": "هولندا", "BE": "بلجيكا", "CH": "سويسرا", "AT": "النمسا",
    "SE": "السويد", "NO": "النرويج", "DK": "الدنمارك", "FI": "فنلندا",
    "IE": "أيرلندا", "PL": "بولندا", "CZ": "التشيك", "GR": "اليونان",
    "RU": "روسيا", "TR": "تركيا", "UA": "أوكرانيا", "RO": "رومانيا",
    "RS": "صربيا", "HR": "كرواتيا", "BG": "بلغاريا", "HU": "المجر",
    "CA": "كندا", "MX": "المكسيك", "BR": "البرازيل", "AR": "الأرجنتين",
    "CL": "تشيلي", "CO": "كولومبيا", "PE": "بيرو", "VE": "فنزويلا",
    "IN": "الهند", "PK": "باكستان", "BD": "بنغلاديش", "LK": "سريلانكا",
    "NP": "نيبال", "AF": "أفغانستان", "IR": "إيران", "CN": "الصين",
    "JP": "اليابان", "KR": "كوريا الجنوبية", "ID": "إندونيسيا",
    "MY": "ماليزيا", "TH": "تايلاند", "VN": "فيتنام", "PH": "الفلبين",
    "SG": "سنغافورة", "AU": "أستراليا", "NZ": "نيوزيلندا",
    "HK": "هونغ كونغ", "TW": "تايوان",
    "ZA": "جنوب أفريقيا", "NG": "نيجيريا", "KE": "كينيا", "GH": "غانا",
    "TZ": "تنزانيا", "ET": "إثيوبيا", "SN": "السنغال", "ML": "مالي",
    "NE": "النيجر", "TD": "تشاد", "CM": "الكاميرون",
    "CI": "ساحل العاج", "UG": "أوغندا", "CD": "الكونغو الديمقراطية",
    "AO": "أنغولا", "MZ": "موزمبيق", "ZM": "زامبيا", "ZW": "زيمبابوي",
    "NA": "ناميبيا", "BW": "بوتسوانا", "MG": "مدغشقر",
}


def _cp_escape(value):
    return (
        str(value or "")
        .replace("&", "&amp;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
        .replace('"', "&quot;")
        .replace("'", "&#39;")
    )


def _cp_flag(cc):
    cc = (cc or "").upper()
    if len(cc) != 2 or not cc.isalpha():
        return ""
    return chr(0x1F1E6 + ord(cc[0]) - 65) + chr(0x1F1E6 + ord(cc[1]) - 65)


_CP_STYLE = (
    ":root{--bg:#05252b;--panel:#0a343b;--line:#1f4e55;--text:#f2f4e9;"
    "--muted:#a6c3c1;--accent:#f3e9c9;--accent-text:#05252b}"
    "*{box-sizing:border-box}"
    "body{margin:0;font-family:Alexandria,'Segoe UI',Tahoma,system-ui,sans-serif;"
    "background:var(--bg);color:var(--text);line-height:1.7}"
    "a{color:var(--accent)}"
    ".hero{padding:30px 16px 14px;text-align:center;background:#0b4450;border-bottom:3px solid #ff4a38}"
    "h1{margin:0 0 6px;font-size:1.5rem}"
    "h1 .n{color:var(--accent);font-size:1rem}"
    ".tag{color:var(--muted);margin:.2rem 0 1rem;font-size:.95rem}"
    ".cta{margin:0 0 10px}"
    ".btn{display:inline-block;background:var(--accent);color:var(--accent-text);"
    "border-radius:10px;padding:9px 18px;text-decoration:none;font-weight:700}"
    ".btn.ghost{background:var(--panel);color:var(--text);border:1px solid var(--line)}"
    "main{max-width:860px;margin:0 auto;padding:16px}"
    "ol.stations{margin:0;padding:0 20px}"
    "ol.stations li{padding:10px 4px;border-bottom:1px solid var(--line);"
    "display:flex;gap:10px;flex-wrap:wrap;align-items:baseline}"
    ".nm{flex:1;min-width:200px;font-weight:600}"
    ".mt{color:var(--muted);font-size:.82rem}"
    ".go{font-size:.85rem;font-weight:700;white-space:nowrap}"
    ".more,.upd{color:var(--muted);font-size:.85rem;margin:14px 0}"
    ".countries{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));"
    "gap:10px;padding:0;margin:0;list-style:none}"
    ".countries a{display:block;background:var(--panel);border:1px solid var(--line);"
    "border-radius:10px;padding:10px 14px;text-decoration:none}"
    ".countries .cnt{color:var(--muted);font-size:.8rem}"
    ".hubnav{max-width:860px;margin:0 auto;padding:14px 16px;"
    "text-align:center;border-top:1px solid var(--line)}"
    ".hubnav a{text-decoration:none;font-weight:600}"
    "footer{color:var(--muted);text-align:center;font-size:.8rem;"
    "padding:16px;border-top:1px solid var(--line)}"
)


def _cp_jsonld(payload):
    """Compact JSON-LD with '<' escaped so the payload can never break out
    of (or corrupt) its <script type="application/ld+json"> element."""
    return json.dumps(payload, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def _cp_breadcrumbs(trail):
    """Schema.org BreadcrumbList from [(name, absolute_url), ...]."""
    if not trail:
        return None
    elements = []
    for position, (name, url) in enumerate(trail, 1):
        elements.append({
            "@type": "ListItem",
            "position": position,
            "name": name,
            "item": url,
        })
    return {"@type": "BreadcrumbList", "itemListElement": elements}


def _cp_item_list(stations, limit):
    """Schema.org ItemList mirroring the VISIBLE station list (1-based
    positions, station name + in-app deep link — nothing invented)."""
    elements = []
    for position, station in enumerate(stations[:limit], 1):
        name = str(station.get("name") or "").strip()
        url = str(station.get("url") or "").strip()
        if not name:
            continue
        entry = {"@type": "ListItem", "position": position, "name": name}
        if station_url_key(url).startswith("https://"):
            entry["url"] = SITE_URL + "#play=" + urllib.parse.quote(url, safe="")
        elements.append(entry)
    return {"@type": "ItemList", "itemListElement": elements} if elements else None


def _cp_crumbs_html(trail):
    parts = []
    for name, url in trail:
        parts.append('<a href="' + _cp_escape(url) + '">' + _cp_escape(name) + "</a>")
    return (
        '<nav class="crumbs" aria-label="breadcrumb">'
        + " › ".join(parts) + "</nav>"
    )


def _cp_head(title, description, canonical, lang="ar", alternates=None,
             graph=None, asset_prefix="../", page_type="CollectionPage"):
    collection = {
        "@context": "https://schema.org",
        "@type": page_type,
        "name": title,
        "description": description,
        "url": canonical,
        "inLanguage": lang,
    }
    direction = "rtl" if lang == "ar" else "ltr"
    og_locale = "ar_AR" if lang == "ar" else "en_US"
    alternate_links = ""
    for hreflang, href in (alternates or []):
        alternate_links += (
            '<link rel="alternate" hreflang="' + _cp_escape(hreflang)
            + '" href="' + _cp_escape(href) + '">\n'
        )
    graph_script = ""
    if graph:
        nodes = [node for node in graph if node]
        if nodes:
            graph_script = (
                '<script type="application/ld+json">'
                + _cp_jsonld({"@context": "https://schema.org", "@graph": nodes})
                + "</script>\n"
            )
    return (
        '<!DOCTYPE html>\n<html lang="' + lang + '" dir="' + direction + '">\n<head>\n'
        '<meta charset="UTF-8">\n'
        '<script>(function(){if(location.hostname===\'samotech.github.io\'){var p=location.pathname.replace(/^\\/Radio\\/?/,\'/\');location.replace(\'https://ossama-hashim.cv/tools/radio\'+(p===\'/\'?\'/\':p)+location.search+location.hash);}})();</script>\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        '<meta name="theme-color" content="#062e36">\n'
        '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">\n'
        '<script defer src="' + asset_prefix + 'js/analytics.js"></script>\n'
        "<title>" + _cp_escape(title) + "</title>\n"
        '<meta name="description" content="' + _cp_escape(description) + '">\n'
        '<link rel="canonical" href="' + canonical + '">\n'
        + alternate_links
        + '<meta property="og:title" content="' + _cp_escape(title) + '">\n'
        '<meta property="og:description" content="' + _cp_escape(description) + '">\n'
        '<meta property="og:type" content="website">\n'
        '<meta property="og:url" content="' + canonical + '">\n'
        '<meta property="og:site_name" content="راديو أطلس — Radio Atlas">\n'
        '<meta property="og:locale" content="' + og_locale + '">\n'
        '<meta property="og:image" content="' + SITE_URL + 'icons/icon-512.png">\n'
        '<meta property="og:image:alt" content="شعار راديو أطلس">\n'
        '<meta name="twitter:card" content="summary_large_image">\n'
        '<meta name="twitter:title" content="' + _cp_escape(title) + '">\n'
        '<meta name="twitter:description" content="' + _cp_escape(description) + '">\n'
        '<meta name="twitter:image" content="' + SITE_URL + 'icons/icon-512.png">\n'
        '<meta name="twitter:image:alt" content="شعار راديو أطلس">\n'
        '<script type="application/ld+json">' + _cp_jsonld(collection) + '</script>\n'
        + graph_script
        + '<link rel="icon" type="image/svg+xml" href="' + asset_prefix + 'icons/icon.svg">\n'
        "<style>" + _CP_STYLE + "</style>\n"
        "</head>\n<body>\n"
    )


def _cp_hub_nav():
    """Crawlable cross-links between the country/genre/language hubs.

    Generated pages live one folder below the root, so relative ../ links
    resolve from every hub index and landing page alike.
    """
    return (
        '<nav class="hubnav" aria-label="تصفح راديو أطلس">'
        '<a href="../">📻 الرئيسية</a> · '
        '<a href="../countries/">حسب الدولة</a> · '
        '<a href="../genres/">حسب الفئة</a> · '
        '<a href="../languages/">حسب اللغة</a> · '
        '<a href="../about.html">من نحن</a> · '
        '<a href="../about.html#faq">الأسئلة الشائعة</a></nav>'
    )


# Stream-availability labels (from data/stream_checks.json — the crawler's
# own liveness probes). An HTTPS URL is NOT proof of playability, and a
# probe answer is a snapshot, never a guarantee: every page states this.
_CHECK_LABELS = {
    "alive": ("•", "استجاب الرابط في آخر فحص آلي؛ الصوت غير مؤكد"),
    "maybe": ("؟", "قد تعمل — الفحص لم يؤكدها"),
    "dead": ("✗", "فشلت في آخر فحص — قد تعود"),
    "unknown": ("·", "غير مفحوصة"),
}


def _cp_avail_kind(check):
    if not isinstance(check, dict) or not check:
        return "unknown"
    code = check.get("code")
    if check.get("alive") is True and type(code) is int and 200 <= code < 300:
        return "alive"
    if code in (404, 410) and check.get("alive") is False:
        return "dead"
    return "maybe"


def _cp_station_rank(station, checks):
    kind = _cp_avail_kind(checks.get(station_url_key(station.get("url"))))
    return ({"alive": 0, "unknown": 1, "maybe": 2, "dead": 3}[kind],
            0 if is_official(station) else 1)


def _load_stream_checks(snapshot_path):
    """Best-effort {canonical_url_key: verdict} map from the liveness
    snapshot that lives next to the stations snapshot. Missing or corrupt
    checks never block page generation (every station shows as unknown)."""
    try:
        path = Path(snapshot_path).parent / "stream_checks.json"
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}, ""
    results = payload.get("results")
    if not isinstance(results, dict):
        return {}, ""
    checks = {}
    for url, verdict in results.items():
        if isinstance(verdict, dict):
            key = station_url_key(url)
            if key:
                checks[key] = verdict
    return checks, str(payload.get("updated") or "")


def _cp_station_li(station, check=None):
    name = station.get("name") or "—"
    url = str(station.get("url") or "")
    bits = []
    codec = str(station.get("codec") or "").strip()
    if codec:
        bits.append(codec.upper())
    bitrate = station.get("bitrate") or 0
    if bitrate:
        bits.append(str(bitrate) + " kbps")
    language = str(station.get("language") or "").split(",")[0].strip()
    if language:
        bits.append(language)
    meta = " · ".join(bits)
    play = ""
    if station_url_key(url).startswith("https://"):
        deep = urllib.parse.quote(url, safe="")
        play = (
            ' <a class="go" href="' + SITE_URL + '#play=' + deep
            + '">استمع داخل التطبيق ↗</a>'
        )
    kind = _cp_avail_kind(check)
    mark, label = _CHECK_LABELS[kind]
    avail = (
        ' <span class="avail avail-' + kind + '" title="' + _cp_escape(label)
        + '">' + mark + "</span>"
    )
    badge = '🏛 ' if is_official(station) else ""
    line = '<li><span class="nm">' + badge + _cp_escape(name) + "</span>"
    if meta:
        line += '<span class="mt">' + _cp_escape(meta) + "</span>"
    return line + avail + play + "</li>"


_CP_LEGEND = (
    '<p class="legend">حالة البث من آخر فحص آلي: '
    '<span class="avail avail-alive">•</span> استجاب الرابط (ليس دليل تشغيل الصوت) · '
    '<span class="avail avail-maybe">؟</span> قد تعمل · '
    '<span class="avail avail-dead">✗</span> فشلت · '
    '<span class="avail avail-unknown">·</span> غير مفحوصة — '
    "الفحص الآلي لقطة زمنية ولا يضمن التشغيل دائمًا.</p>"
)


def _cp_top_keys(group, eligible, key_of, limit=4):
    """Most common eligible page keys inside one country's station group."""
    counts = {}
    for station in group:
        for raw in key_of(station):
            key = raw
            if key in eligible:
                counts[key] = counts.get(key, 0) + 1
    ranked = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))
    return [key for key, _ in ranked[:limit]]


def _cp_index_page(ranked):
    items = []
    for cc, group in ranked:
        items.append(
            '<li><a href="./' + cc.lower() + '.html">' + _cp_flag(cc) + " "
            + _cp_escape(COUNTRY_NAMES_AR[cc])
            + ' <span class="cnt">(' + str(len(group)) + " محطة)</span></a></li>"
        )
    title = "محطات الراديو حسب الدولة — دليل عربي | راديو أطلس"
    description = (
        "تصفح محطات البث الإذاعي حسب الدولة: مصر، السعودية، المغرب، الجزائر،"
        " تونس ودول أخرى — مع تشغيل مباشر على راديو أطلس."
    )
    trail = [
        ("الرئيسية", SITE_URL),
        ("محطات الراديو حسب الدولة", SITE_URL + "countries/"),
    ]
    breadcrumbs = _cp_breadcrumbs(trail)
    return (
        _cp_head(title, description, SITE_URL + "countries/",
                 graph=[breadcrumbs])
        + _cp_crumbs_html(trail)
        + '<header class="hero"><h1>🌍 محطات الراديو حسب الدولة</h1>'
        + '<p class="tag">صفحات لكل دولة مع أشهر المحطات وروابط تشغيل مباشر داخل التطبيق.</p>'
        + '<p class="cta"><a class="btn" href="' + SITE_URL + '">📻 افتح راديو أطلس</a></p></header>'
        + '<main><ul class="countries">\n' + "\n".join(items) + "\n</ul></main>"
        + _cp_hub_nav()
        + '<footer>صفحات متولدة آليًا من كتالوج <a href="' + SITE_URL + '">راديو أطلس</a></footer>'
        + "</body>\n</html>\n"
    )


def _prune_stale_pages(pages_dir, keep):
    """Delete generated *.html files that are no longer part of the current
    page set, so stale slugs can never linger as orphan duplicate content."""
    if not pages_dir.is_dir():
        return []
    removed = []
    for path in sorted(pages_dir.glob("*.html")):
        if path.name not in keep:
            try:
                path.unlink()
                removed.append(path.name)
            except OSError:
                pass
    return removed


# Small, reviewed, high-intent listening guides (not mass-generated doorway pages).
FOCUS_STATIONS = (
    {
        "slug": "quran-cairo", "name": "إذاعة القرآن الكريم من القاهرة",
        "stream": "https://stream.radiojar.com/8s5u5tpdtwzuv",
        "official": "https://misrquran.gov.eg/",
        "title": "إذاعة القرآن الكريم من القاهرة بث مباشر | راديو أطلس",
        "description": "دليل الاستماع إلى إذاعة القرآن الكريم من القاهرة عبر الإنترنت، مع رابط التشغيل في راديو أطلس والموقع الرسمي، وطريقة التعامل مع انقطاع البث.",
        "intro": "إذاعة القرآن الكريم من القاهرة إذاعة مصرية متخصصة في تلاوة القرآن الكريم والبرامج الدينية. عند البحث عن تلاوات مباشرة من مصر، تأكد من اختيار إذاعة القاهرة وليس محطة تلاوات أخرى تحمل اسمًا مشابهًا.",
        "details": "للاستماع من خارج مصر استخدم البث عبر الإنترنت. إذا كنت تستمع من جهاز FM في مصر، فالتردد والتغطية يختلفان حسب المدينة؛ راجع الجهة الرسمية. يعرض راديو أطلس أيضًا أجهزة استقبال الموجات المتوسطة والعالمية، لكنها طريقة استقبال مختلفة عن البث عبر الإنترنت.",
        "more": "../genres/quran.html", "more_label": "تصفح إذاعات القرآن الكريم الأخرى",
    },
    {
        "slug": "radio-9090", "name": "راديو 9090 — Radio 9090 FM",
        "stream": "https://9090streaming.mobtada.com/9090FMEGYPT",
        "official": "https://www.9090.fm/",
        "title": "راديو 9090 مباشر أون لاين | راديو أطلس",
        "description": "دليل الاستماع لراديو 9090 من مصر عبر المتصفح، مع رابط مشغل راديو أطلس والموقع الرسمي لمواعيد البرامج والأخبار.",
        "intro": "راديو 9090 إذاعة مصرية تقدم برامج حوارية وأخبارًا وبرامج ترفيهية. استخدم هذا الدليل للوصول للمحطة بالاسم بدل التنقل داخل عشرات المحطات.",
        "details": "جدول البرامج ومواعيد المذيعين من اختصاص المحطة؛ اعتمد على موقع الراديو 9090 الرسمي لمعرفة ما يُذاع اليوم. راديو أطلس لا يعيد نشر تسجيلات البرامج ولا يضمن استمرار كل رابط بث.",
        "more": "../genres/news.html", "more_label": "تصفح إذاعات الأخبار",
    },
    {
        "slug": "nogoum-fm", "name": "نجوم إف إم — Nogoum FM 100.6",
        "stream": "https://audio.nrpstream.com/listen/nogoumfm/radio.mp3",
        "official": "https://www.nogoumfm.net/live-radio-stream",
        "title": "نجوم إف إم 100.6 بث مباشر | راديو أطلس",
        "description": "استمع إلى نجوم إف إم عبر المتصفح، واعرف تردد 100.6 FM المعلن ونطاق التغطية، مع رابط الاستماع الرسمي للراديو.",
        "intro": "نجوم إف إم محطة مصرية تقدم برامج إذاعية ومحتوى موسيقيًا وترفيهيًا. يذكر الموقع الرسمي للمحطة تردد 100.6 FM للقاهرة الكبرى ومناطق التغطية.",
        "details": "داخل نطاق تغطية FM يمكنك ضبط جهاز راديو مناسب على 100.6. أما الاستماع عبر الهاتف أو الكمبيوتر من مكان آخر فيحتاج اتصالًا بالإنترنت وبثًا متاحًا من المصدر. إن تعذر تشغيل الرابط داخل راديو أطلس اختر صفحة البث الرسمية.",
        "more": "../countries/eg.html", "more_label": "كل إذاعات مصر",
    },
)
FOCUS_GUIDES = (
    "guides/websdr-ar.html", "guides/websdr-online.html",
    "guides/hf-propagation-space-weather.html", "guides/shortwave-arabic-schedule.html",
)


def _focus_sitemap_paths(root):
    paths = list(FOCUS_GUIDES) + ["stations/" + d["slug"] + ".html" for d in FOCUS_STATIONS]
    return [p for p in paths if (Path(root) / p).is_file()]


def _focus_station_links(root, *, quran_only=False):
    entries = [d for d in FOCUS_STATIONS if not quran_only or d["slug"] == "quran-cairo"]
    links = ['<li><a href="../stations/' + d["slug"] + '.html">' + _cp_escape(d["name"]) + '</a></li>'
             for d in entries if (Path(root) / "stations" / (d["slug"] + ".html")).is_file()]
    if not links:
        return ""
    return '<section><h2>أدلة الاستماع للمحطات</h2><ul class="countries">' + "".join(links) + '</ul></section>'


def generate_focus_station_pages(snapshot_path, out_root=None):
    """Only the reviewed exact station identities may receive a direct-play link."""
    root = Path(out_root) if out_root else REPO_ROOT
    catalog = json.loads(Path(snapshot_path).read_text(encoding="utf-8"))
    if not isinstance(catalog.get("stations"), list) or not catalog["stations"]:
        raise ValueError("missing station snapshot")
    records = {(s.get("cc"), s.get("name"), station_url_key(s.get("url"))): s for s in catalog["stations"]}
    checks, check_date = _load_stream_checks(snapshot_path)
    out = root / "stations"
    out.mkdir(parents=True, exist_ok=True)
    for d in FOCUS_STATIONS:
        canonical = SITE_URL + "stations/" + d["slug"] + ".html"
        trail = [("راديو أطلس", SITE_URL), ("إذاعات مصر", SITE_URL + "countries/eg.html"), (d["name"], canonical)]
        key = station_url_key(d["stream"])
        record = records.get(("EG", d["name"], key))
        play = ""
        note = "لم نجد الرابط المعتمد في الكتالوج الحالي؛ استخدم الموقع الرسمي للاستماع."
        if record:
            play = ('<a class="btn" href="' + SITE_URL + '#play=' + urllib.parse.quote(record["url"], safe="")
                    + '&amp;n=' + urllib.parse.quote(d["name"], safe="") + '">جرّب الاستماع داخل راديو أطلس</a> ')
            verdict = checks.get(key) or {}
            if verdict.get("alive") is True and verdict.get("code") == 200 and check_date:
                note = "استجاب المصدر لفحص آلي بتاريخ " + check_date[:10] + "؛ ليس ذلك ضمانًا لسماع الصوت الآن."
            elif verdict.get("code") == 403:
                note = "رفض المصدر الفحص الآلي؛ التشغيل الفعلي غير مؤكد. استخدم الرابط الرسمي عند التعذر."
            else:
                note = "رابط موجود في الكتالوج؛ التشغيل الفعلي غير مؤكد. استخدم الرابط الرسمي عند التعذر."
        page = (_cp_head(d["title"], d["description"], canonical, graph=[_cp_breadcrumbs(trail)], page_type="WebPage")
                + _cp_crumbs_html(trail)
                + '<header class="hero"><h1>' + _cp_escape(d["name"]) + '</h1>'
                + '<p class="tag">' + _cp_escape(d["intro"]) + '</p><p class="cta">' + play
                + '<a class="btn ghost" href="' + _cp_escape(d["official"]) + '">الموقع الرسمي ↗</a></p>'
                + '<p class="tag" role="status">' + _cp_escape(note) + '</p></header>'
                + '<main><h2>طريقة الاستماع</h2><ol><li>افتح مشغل راديو أطلس أو الرابط الرسمي.</li>'
                + '<li>اضغط تشغيل إن طلب المتصفح تفاعلًا، وارفع مستوى الصوت.</li>'
                + '<li>إذا انقطع البث، جرّب المصدر الرسمي بدل الانتظار.</li></ol>'
                + '<h2>معلومات مفيدة</h2><p>' + _cp_escape(d["details"]) + '</p>'
                + '<h2>هل يحتاج الإنترنت؟</h2><p>نعم، تشغيل البث عبر المتصفح يحتاج الإنترنت. استقبال FM المباشر يحتاج جهازًا يدعم الراديو وتغطية محلية.</p>'
                + '<p>راديو أطلس دليل مستقل وليس الموقع الرسمي للمحطة، ولا يستضيف البث أو يضمن توافره.</p>'
                + '<p><a href="' + d["more"] + '">' + d["more_label"] + '</a> · <a href="../contact.html">أبلغ عن مشكلة</a></p></main>'
                + _cp_hub_nav() + '<footer>دليل استماع من راديو أطلس • مصدر المعلومات: <a href="' + _cp_escape(d["official"]) + '">المحطة الرسمية</a></footer></body></html>\n')
        (out / (d["slug"] + ".html")).write_text(page, encoding="utf-8")


def generate_country_pages(snapshot_path, out_root=None):
    """Generate static country landing pages, sitemap.xml and robots.txt."""
    snapshot = json.loads(Path(snapshot_path).read_text(encoding="utf-8"))
    stations = snapshot.get("stations") or []
    if len(stations) < 100:
        print("country pages: snapshot too small — skipping", file=sys.stderr)
        return
    root = Path(out_root) if out_root else REPO_ROOT
    countries_dir = root / "countries"
    by_cc = {}
    for station in stations:
        cc = str(station.get("cc") or station.get("countrycode") or "").upper()
        if cc == "IL" or cc not in COUNTRY_NAMES_AR:
            continue
        by_cc.setdefault(cc, []).append(station)
    if not by_cc:
        print("country pages: no mapped countries found — skipping", file=sys.stderr)
        return
    updated = str(snapshot.get("updated") or "")
    ranked = sorted(by_cc.items(), key=lambda kv: len(kv[1]), reverse=True)
    checks, checks_updated = _load_stream_checks(snapshot_path)
    by_genre, by_lang = _genre_language_groups(stations)
    genre_pages = _eligible_keys(by_genre, GENRE_PAGE_MIN, GENRE_PAGE_MAX)[1]
    lang_pages = _eligible_keys(by_lang, LANGUAGE_PAGE_MIN, LANGUAGE_PAGE_MAX)[1]

    countries_dir.mkdir(parents=True, exist_ok=True)
    sitemap_urls = [
        SITE_URL,
        SITE_URL + "countries/",
        SITE_URL + "about.html",
        SITE_URL + "contact.html",
        SITE_URL + "terms.html",
        SITE_URL + "privacy.html",
        SITE_URL + "dmca.html",
    ]
    sitemap_urls.extend(SITE_URL + path for path in _focus_sitemap_paths(root))
    for cc, group in ranked:
        count = len(group)
        name_ar = COUNTRY_NAMES_AR[cc]
        title = (
            "راديو " + name_ar + " مباشر — " + str(count)
            + " محطة إذاعة | راديو أطلس"
        )
        description = (
            "استمع لمحطات الراديو من " + name_ar + ": " + str(count)
            + " محطة في الكتالوج مع روابط تشغيل داخل التطبيق وحالة بث من آخر فحص آلي"
            " — تصفح أشهر إذاعات " + name_ar + " على راديو أطلس."
        )
        if cc == "EG":
            title = "راديو مصر مباشر | إذاعات FM والقرآن الكريم - راديو أطلس"
            description = "استمع إلى إذاعات مصر عبر الإنترنت: راديو القرآن الكريم، 9090، نجوم إف إم وغيرها. تصفح المحطات وتعرف على حالة آخر فحص آلي."
        elif cc == "SA":
            title = "راديو السعودية مباشر | إذاعات المملكة - راديو أطلس"
            description = "تصفح إذاعات السعودية من كتالوج راديو أطلس واستمع عبر الإنترنت، مع روابط المحطات وحالة آخر فحص آلي."
        # Prioritize observed link response (not proof of audio); official within each tier.
        shown = sorted(group, key=lambda s: _cp_station_rank(s, checks))[:COUNTRY_PAGE_STATIONS]
        items = "\n".join(_cp_station_li(s, checks.get(station_url_key(s.get("url")))) for s in shown)
        more = ""
        if count > len(shown):
            more = (
                '<p class="more">تُعرض أشهر ' + str(len(shown))
                + " محطة من أصل " + str(count) + ' — كل المحطات متاحة في <a href="'
                + SITE_URL + '">التطبيق الرئيسي</a>.</p>'
            )
        canonical = SITE_URL + "countries/" + cc.lower() + ".html"
        trail = [
            ("الرئيسية", SITE_URL),
            ("محطات الراديو حسب الدولة", SITE_URL + "countries/"),
            ("راديو " + name_ar, canonical),
        ]
        rel_genres = _cp_top_keys(
            group, genre_pages,
            lambda s: [_genre_key_for_tag(t) for t in
                       str(s.get("tags") or "").replace(";", ",").split(",")],
        )
        rel_langs = _cp_top_keys(
            group, lang_pages,
            lambda s: [_language_slug(p) for p in
                       str(s.get("language") or "").split(",")],
        )
        related = []
        for key in rel_genres:
            label = GENRE_TITLES_AR.get(key, key)
            related.append('<a href="' + SITE_URL + 'genres/' + key
                           + '.html">📻 ' + _cp_escape(label) + "</a>")
        for key in rel_langs:
            label = LANGUAGE_TITLES_AR.get(key, key)
            related.append('<a href="' + SITE_URL + 'languages/' + key
                           + '.html">🗣 ' + _cp_escape(label) + "</a>")
        related_html = ""
        if related:
            related_html = (
                '<p class="rel-title" style="margin:14px 0 0;color:var(--muted)'
                ';font-size:.85rem">تصفح أيضًا:</p><ul class="rel">'
                + "".join(related) + "</ul>"
            )
        legend = ""
        if checks_updated:
            legend = _CP_LEGEND
        page = (
            _cp_head(title, description, canonical,
                     graph=[_cp_breadcrumbs(trail),
                            _cp_item_list(shown, COUNTRY_PAGE_STATIONS)])
            + _cp_crumbs_html(trail)
            + '<header class="hero"><h1>' + _cp_flag(cc) + " راديو "
            + _cp_escape(name_ar) + ' <span class="n">' + str(count)
            + " محطة في الكتالوج</span></h1>"
            + '<p class="tag">دليل محطات الإذاعة من ' + _cp_escape(name_ar)
            + " — روابط تشغيل داخل التطبيق، وحالة البث حسب آخر فحص آلي للكتالوج."
            + (" فحص بتاريخ " + _cp_escape(checks_updated[:10]) + "." if checks_updated else "")
            + "</p>"
            + '<p class="cta"><a class="btn" href="' + SITE_URL + '">📻 افتح راديو أطلس</a> '
            + '<a class="btn ghost" href="./">كل الدول</a></p></header>'
            + '<main><ol class="stations">\n' + items + "\n</ol>" + more
            + legend + related_html
            + (_focus_station_links(root) if cc == "EG" else "")
            + '<p class="upd">آخر تحديث للكتالوج: ' + _cp_escape(updated) + "</p></main>"
            + _cp_hub_nav()
            + '<footer>صفحة متولدة آليًا من كتالوج <a href="' + SITE_URL
            + '">راديو أطلس</a></footer>'
            + "</body>\n</html>\n"
        )
        (countries_dir / (cc.lower() + ".html")).write_text(page, encoding="utf-8")
        sitemap_urls.append(canonical)

    (countries_dir / "index.html").write_text(
        _cp_index_page(ranked), encoding="utf-8"
    )
    _prune_stale_pages(countries_dir, {cc.lower() + ".html" for cc, _ in ranked} | {"index.html"})

    write_sitemap(root, sitemap_urls)
    robots = "User-agent: *\nAllow: /\n\nSitemap: " + SITE_URL + "sitemap.xml\n"
    (root / "robots.txt").write_text(robots, encoding="utf-8")
    print("country pages: " + str(len(ranked)) + " country pages + sitemap + robots")


def write_sitemap(root, urls):
    """Write sitemap.xml with the given URL list (dedup, first-come order)."""
    # A catalog refresh is not a reliable modification date for individual pages.
    lines = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ]
    seen = set()
    for url in urls:
        if url in seen:
            continue
        seen.add(url)
        lines.append("<url><loc>" + _cp_escape(url) + "</loc></url>")
    lines.append("</urlset>")
    (Path(root) / "sitemap.xml").write_text("\n".join(lines) + "\n", encoding="utf-8")


def _sitemap_locs(root):
    """Canonical URLs (<loc> entries) already present in sitemap.xml."""
    path = Path(root) / "sitemap.xml"
    if not path.exists():
        return []
    return [html.unescape(url) for url in re.findall(r"<loc>(.*?)</loc>", path.read_text(encoding="utf-8"))]

# ---------------------------------------------------------------------------
# Static genre & language landing pages (SEO): generated from the stations
# snapshot into genres/ and languages/ (P2-2, gap G-09). Pages are regenerated
# on every stations refresh next to the country pages and appended to the
# sitemap. Only curated well-known genres get a page: the long tail of raw
# Radio-Browser tags is noisy, so unknown/non-Latin tags are skipped and the
# alias table folds common spellings into one canonical genre per topic.
# ---------------------------------------------------------------------------

GENRE_PAGE_STATIONS = 40
LANGUAGE_PAGE_STATIONS = 40
GENRE_PAGE_MIN = 40
GENRE_PAGE_MAX = 24
LANGUAGE_PAGE_MIN = 40
LANGUAGE_PAGE_MAX = 30

# Infra/pipeline tags from our own merge tiers plus generic noise — never
# deserve a genre page.
GENRE_JUNK_TAGS = frozenset({
    "official", "scraper", "iprd", "community", "verified", "icecast", "yp",
    "radio", "live", "stream", "various", "mixed", "misc", "other", "noads",
    "noad",
})

# Folded spelling -> canonical genre key (the page universe = the keys of
# GENRE_TITLES_AR; a genre page only ever exists for a curated genre).
GENRE_ALIASES = {
    "news": "news", "noticias": "news", "actualidad": "news", "info": "news",
    "sport": "sports", "sports": "sports", "deporte": "sports",
    "deportes": "sports", "riadia": "sports",
    "music": "music", "musique": "music", "musica": "music",
    "pop": "pop", "top 40": "top40", "top40": "top40", "hits": "top40",
    "charts": "top40",
    "rock": "rock", "classic rock": "rock", "classicrock": "rock",
    "classical": "classical", "classica": "classical", "klassik": "classical",
    "classique": "classical", "klasik": "classical",
    "classical music": "classical",
    "jazz": "jazz", "jazz music": "jazz", "blues": "blues",
    "dance": "dance", "edm": "electronic", "electronic": "electronic",
    "electronica": "electronic", "electro": "electronic", "house": "electronic",
    "techno": "electronic", "trance": "electronic",
    "talk": "talk", "talk radio": "talk", "talkradio": "talk",
    "podcast": "talk",
    "oldies": "oldies", "70s": "oldies", "80s": "oldies", "90s": "oldies",
    "folk": "folk", "country music": "country", "countrymusic": "country",
    "hip hop": "hiphop", "hiphop": "hiphop", "rap": "hiphop",
    "religious": "religious", "religion": "religious", "christian": "religious",
    "islamic": "religious", "gospel": "gospel", "quran": "quran",
    "coran": "quran",
    "arab": "arabic", "arabic": "arabic", "arabesk": "arabic",
    "tarab": "arabic",
    "latin": "latin", "reggae": "reggae", "ambient": "ambient", "chill": "chill",
    "lounge": "chill", "world": "world", "world music": "world",
}

GENRE_TITLES_AR = {
    "news": "الأخبار", "sports": "الرياضة", "music": "الموسيقى", "pop": "البوب",
    "top40": "الأكثر تسميعًا (Top 40)", "rock": "الروك",
    "classical": "الموسيقى الكلاسيكية", "jazz": "الجاز", "blues": "البلوز",
    "dance": "موسيقى الدنس", "electronic": "الموسيقى الإلكترونية",
    "talk": "الحواريات", "oldies": "الكلاسيكيات القديمة", "folk": "الفولك",
    "country": "الكانتري", "hiphop": "الهيب هوب", "religious": "الدينية",
    "gospel": "الغوسبل", "quran": "القرآن الكريم", "arabic": "الطرب العربي",
    "latin": "الموسيقى اللاتينية", "reggae": "الريغي", "ambient": "الأمبينت",
    "chill": "التشيل والاسترخاء", "world": "الموسيقى العالمية",
}

# Language page aliases. Keys are FOLDED forms (lowercase, Latin accents
# stripped, whitespace collapsed — non-Latin strings survive folding), values
# are the canonical page slug. This folds spelling variants and synonym
# endonyms into ONE canonical page per language so the directory stops
# spawning overlapping pages (romana/romania/romanian, portugues-brasil/
# brazilian-portuguese vs portuguese, castellano/castellano-espanol vs spanish,
# british/american-english vs english, deutsch vs german, nederlands vs dutch,
# farsi vs persian, berber vs amazigh, ...).
LANGUAGE_SEO_ALIASES = {
    # Non-Latin endonyms (unchanged by folding).
    "中文": "chinese", "中文（繁体）": "chinese", "中文（简体）": "chinese",
    "日本語": "japanese", "한국어": "korean", "русский": "russian",
    "ελληνικά": "greek", "العربية": "arabic", "فارسی": "persian",
    "پارسی": "persian", "українська": "ukrainian", "हिन्दी": "hindi",
    # Latin-script variants and synonyms (folded keys).
    "romana": "romanian", "romanian": "romanian", "romania": "romanian",
    "romaneste": "romanian", "roumain": "romanian",
    "portugues brasil": "portuguese",
    "portugues do brasil": "portuguese",
    "brazilian portuguese": "portuguese",
    "portuguese brazil": "portuguese",
    "portugues brazilian": "portuguese",
    "deutsch": "german", "deutsche": "german",
    "nederlands": "dutch",
    "castellano": "spanish", "espanol": "spanish", "castilian": "spanish",
    "castellano espanol": "spanish", "espanol castellano": "spanish",
    "espanol mexico": "spanish", "mexican spanish": "spanish",
    "espanol latino": "spanish",
    "british english": "english", "american english": "english",
    "farsi": "persian", "dari": "persian",
    "berber": "amazigh", "tamazight": "amazigh",
    "francais": "french", "francaise": "french",
    "italiano": "italian", "portugues": "portuguese",
    "turkce": "turkish", "svenska": "swedish", "hrvatski": "croatian",
    "srpski": "serbian", "magyar": "hungarian", "polski": "polish",
    "bulgarski": "bulgarian", "cestina": "czech", "cesky": "czech",
    "kurdi": "kurdish", "kiswahili": "swahili", "soomaali": "somali",
    "bahasa indonesia": "indonesian", "bahasa melayu": "malay",
    "tieng viet": "vietnamese", "arabe": "arabic",
    "eng": "english",
}

LANGUAGE_TITLES_AR = {
    "arabic": "العربية", "english": "الإنجليزية", "french": "الفرنسية",
    "german": "الألمانية", "spanish": "الإسبانية", "italian": "الإيطالية",
    "turkish": "التركية", "portuguese": "البرتغالية", "russian": "الروسية",
    "chinese": "الصينية", "japanese": "اليابانية", "korean": "الكورية",
    "greek": "اليونانية", "dutch": "الهولندية", "hindi": "الهندية",
    "urdu": "الأردية", "farsi": "الفارسية", "persian": "الفارسية",
    "kurdish": "الكردية", "indonesian": "الإندونيسية", "malay": "الملايو",
    "swahili": "السواحلية", "somali": "الصومالية", "berber": "الأمازيغية",
    "amazigh": "الأمازيغية", "nederlands": "الهولندية",
    "deutsch": "الألمانية", "castellano": "الإسبانية",
    # Arabic labels for every canonical slug the alias table can produce —
    # a generated page must never fall back to its raw Latin slug.
    "romanian": "الرومانية", "brazilian-portuguese": "البرتغالية البرازيلية",
    "swedish": "السويدية", "croatian": "الكرواتية", "serbian": "الصربية",
    "hungarian": "الهنغارية", "polish": "البولندية", "bulgarian": "البلغارية",
    "czech": "التشيكية", "vietnamese": "الفيتنامية", "ukrainian": "الأوكرانية",
    "nepali": "النيبالية", "norwegian": "النرويجية", "bosnian": "البوسنية",
}

LANGUAGE_JUNK = frozenset({
    "", "-", "n/a", "na", "none", "unknown", "various", "varied", "mixed",
    "multi", "multilingual", "misc",
})


def _seo_fold(value):
    """Lowercase + strip Latin accents + collapse whitespace."""
    text = unicodedata.normalize("NFD", str(value or ""))
    text = "".join(ch for ch in text if unicodedata.category(ch) != "Mn")
    return " ".join(text.lower().split())


def _seo_slug(value):
    """ASCII slug: alphanumerics kept, runs of anything else collapse to '-'."""
    folded = _seo_fold(value)
    out = []
    for ch in folded:
        if ch.isascii() and ch.isalnum():
            out.append(ch)
        elif out and out[-1] != "-":
            out.append("-")
    return "".join(out).strip("-")


def _genre_key_for_tag(tag):
    """Canonical curated genre key for a raw tag, or '' when it deserves
    no page (junk, infra, or unknown long-tail tags)."""
    folded = _seo_fold(tag)
    if not folded or folded in GENRE_JUNK_TAGS:
        return ""
    return GENRE_ALIASES.get(folded, "")


def _language_slug(value):
    """Stable canonical page slug for one raw language name, or '' when
    unusable. Alias folding runs BEFORE slugging so equivalent spellings
    (Romana/Romania/Romanian, Deutsch/German, Castellano/Spanish, ...) land
    on one canonical page instead of spawning overlapping directories."""
    folded = _seo_fold(value)
    if not folded or folded in LANGUAGE_JUNK:
        return ""
    if folded in LANGUAGE_SEO_ALIASES:
        return LANGUAGE_SEO_ALIASES[folded]
    slug = _seo_slug(folded)
    if not slug or not any(ch.isalpha() for ch in slug):
        return ""
    normalized = slug.replace("-", " ")
    if normalized in LANGUAGE_SEO_ALIASES:
        return LANGUAGE_SEO_ALIASES[normalized]
    return slug


def _genre_language_groups(stations):
    """Deduped, canonically-folded genre/language buckets.

    One bucket per canonical genre/language key; each station appears ONCE
    per bucket even when several synonymous raw tags/language aliases map
    to the same canonical classification (station identity = its canonical
    stream URL key, never name similarity). Curated stations keep their
    catalog-order priority because insertion order is preserved."""
    by_genre = {}
    by_lang = {}
    for station in stations:
        cc = str(station.get("cc") or station.get("countrycode") or "").upper()
        if cc == "IL":
            continue
        skey = station_url_key(station.get("url")) or (
            "raw:" + str(station.get("url") or ""))
        for tag in str(station.get("tags") or "").replace(";", ",").split(","):
            key = _genre_key_for_tag(tag)
            if key:
                bucket = by_genre.setdefault(key, {})
                bucket.setdefault(skey, station)
        for part in str(station.get("language") or "").split(","):
            slug = _language_slug(part)
            if slug:
                bucket = by_lang.setdefault(slug, {})
                bucket.setdefault(skey, station)
    return by_genre, by_lang


def _eligible_keys(groups, minimum, maximum):
    """Ranked [(key, unique_stations)] over the minimum plus the eligible
    key set (the page universe) derived from it."""
    ranked = sorted(
        (kv for kv in groups.items() if len(kv[1]) >= minimum),
        key=lambda kv: (-len(kv[1]), kv[0]),
    )[:maximum]
    return ranked, {key for key, _ in ranked}


def _previous_seo_pages(root):
    """Remember genuine indexed generated pages before rebuilding the catalog."""
    pages = {}
    for url in _sitemap_locs(root):
        if not url.startswith(SITE_URL):
            continue
        relative = url[len(SITE_URL):]
        if not re.fullmatch(r"(?:countries|genres|languages)/[a-z0-9-]+\.html", relative):
            continue
        path = Path(root) / relative
        if path.is_file():
            page = path.read_text(encoding="utf-8")
            if f'<link rel="canonical" href="{url}">' in page and '<ol class="stations">' in page:
                pages[url] = page
    return pages


def _retain_missing_seo_pages(root, previous):
    """Restore missing genuine historical directories without implying live availability."""
    urls = _sitemap_locs(root)
    known = set(urls)
    for url, old in previous.items():
        if url in known:
            continue
        relative = url[len(SITE_URL):]
        path = Path(root) / relative
        # A previously indexed alias must not be restored over a new, deliberate alias.
        if path.exists():
            raise ValueError("previous indexed URL changed semantics: " + relative)
        # Keep the real station list and its original date, but explicitly label
        # it historical, including the search snippet. The stream may be unavailable.
        if 'data-radio-archive="true"' not in old:
            old = re.sub(r'(<title>)(.*?)(</title>)',
                         lambda m: m[1] + "أرشيف — " + m[2].replace("مباشر", "سابق") + m[3],
                         old, count=1, flags=re.S)
            old = re.sub(r'(<meta name="description" content=")[^"]*(")',
                         lambda m: m[1] + "دليل تاريخي لمحطات الراديو من آخر كتالوج سابق؛ توافر البث حاليًا غير مؤكد." + m[2],
                         old, count=1)
            old = old.replace('<header class="hero"><h1>', '<header class="hero"><p data-radio-archive="true" role="note">أرشيف من آخر كتالوج سابق؛ لم تعد هذه الفئة متاحة في القائمة الحالية. روابط البث والتعداد وحالة الفحص أدناه تاريخية وليست تأكيدًا لتوافر البث الآن.</p><h1>أرشيف — ', 1)
            # The historical list is not the current collection: strip the old
            # dynamic structured-data block and stale social title/description.
            old = re.sub(r'<script type="application/ld\+json">.*?</script>', '', old, flags=re.S)
            old = re.sub(r'(<meta (?:property="og:(?:title|description)"|name="twitter:(?:title|description)") content=")[^"]*(")',
                         lambda m: m[1] + "أرشيف محطات راديو أطلس — التوافر الحالي غير مؤكد" + m[2], old)
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(old, encoding="utf-8")
        urls.append(url)
        known.add(url)
        print("Preserved historical canonical page: " + relative)
    write_sitemap(root, urls)


def generate_genre_language_pages(snapshot_path, out_root=None, *, previous_urls=()):
    """Generate static genre/language landing pages into genres/ and
    languages/ and REBUILD their sitemap section (P2-2, G-09). Stale slugs
    are pruned from disk and from the sitemap every run; legacy alias URLs
    that already had pages get a noindex redirect stub so old links and
    search signals consolidate onto the canonical page."""
    snapshot = json.loads(Path(snapshot_path).read_text(encoding="utf-8"))
    stations = snapshot.get("stations") or []
    if len(stations) < 100:
        print("genre/language pages: snapshot too small — skipping", file=sys.stderr)
        return
    root = Path(out_root) if out_root else REPO_ROOT
    updated = str(snapshot.get("updated") or "")
    checks, checks_updated = _load_stream_checks(snapshot_path)

    by_genre, by_lang = _genre_language_groups(stations)
    genres, genre_pages = _eligible_keys(by_genre, GENRE_PAGE_MIN, GENRE_PAGE_MAX)
    langs, lang_pages = _eligible_keys(by_lang, LANGUAGE_PAGE_MIN, LANGUAGE_PAGE_MAX)

    # Keep previously indexed language/genre directories if genuine stations
    # still exist, even when a popularity ranking moves below the top-N.
    for folder, grouped, ranked, keys in (
        ("genres", by_genre, genres, genre_pages), ("languages", by_lang, langs, lang_pages)
    ):
        prefix = SITE_URL + folder + "/"
        for url in sorted(previous_urls):
            if not url.startswith(prefix) or not url.endswith(".html"):
                continue
            key = url[len(prefix):-5]
            if key not in keys and grouped.get(key):
                ranked.append((key, grouped[key]))
                keys.add(key)

    # Legacy alias slugs that still gather enough stations to have had a
    # page of their own once: generate a noindex redirect stub pointing at
    # the canonical page (GitHub Pages cannot serve real HTTP redirects).
    alias_groups = {}
    for station in stations:
        cc = str(station.get("cc") or station.get("countrycode") or "").upper()
        if cc == "IL":
            continue
        skey = station_url_key(station.get("url")) or (
            "raw:" + str(station.get("url") or ""))
        for part in str(station.get("language") or "").split(","):
            folded = _seo_fold(part)
            if not folded or folded in LANGUAGE_JUNK:
                continue
            canonical = _language_slug(part)
            alias_slug = _seo_slug(folded)
            if canonical and alias_slug and alias_slug != canonical:
                bucket = alias_groups.setdefault(
                    alias_slug, {"canonical": canonical, "stations": {}})
                bucket["stations"].setdefault(skey, station)

    sitemap_urls = []
    pages_meta = (
        ("genres", genres, GENRE_TITLES_AR, GENRE_PAGE_STATIONS, GENRE_PAGE_MIN),
        ("languages", langs, LANGUAGE_TITLES_AR, LANGUAGE_PAGE_STATIONS, LANGUAGE_PAGE_MIN),
    )
    for folder, ranked, titles, per_page, page_min in pages_meta:
        if not ranked:
            continue
        pages_dir = root / folder
        pages_dir.mkdir(parents=True, exist_ok=True)
        keep = {"index.html"}
        index_items = []
        for key, group in ranked:
            # group is {station_url_key: station}; insertion order = catalog
            # priority, first occurrence wins the dedup.
            group = list(group.values())
            count = len(group)
            label = titles.get(key, key)
            canonical = SITE_URL + folder + "/" + key + ".html"
            title = (
                "راديو " + label + " مباشر — " + str(count)
                + " محطة إذاعة | راديو أطلس"
            )
            description = (
                "استمع لمحطات الراديو " + label + ": " + str(count)
                + " محطة في الكتالوج مع روابط تشغيل داخل التطبيق وحالة بث من آخر فحص آلي"
                " — أشهر محطات " + label + " على راديو أطلس."
            )
            if folder == "genres" and key == "quran":
                title = "إذاعات القرآن الكريم بث مباشر | راديو أطلس"
                description = "استمع إلى إذاعات القرآن الكريم من مصر والعالم عبر الإنترنت. تصفح المحطات وروابط الاستماع وحالة آخر فحص آلي."
            elif folder == "languages" and key == "arabic":
                title = "راديو عربي مباشر | إذاعات باللغة العربية - راديو أطلس"
                description = "تصفح محطات الراديو الناطقة بالعربية من مصر والسعودية وبقية العالم. استمع عبر الإنترنت وابحث حسب الدولة والفئة."
            shown = sorted(group, key=lambda s: _cp_station_rank(s, checks))[:per_page]
            items = "\n".join(
                _cp_station_li(s, checks.get(station_url_key(s.get("url"))))
                for s in shown
            )
            more = ""
            if count > len(shown):
                more = (
                    '<p class="more">تُعرض أشهر ' + str(len(shown))
                    + " محطة من أصل " + str(count) + ' — كل المحطات متاحة في <a href="'
                    + SITE_URL + '">التطبيق الرئيسي</a>.</p>'
                )
            canonical_index = SITE_URL + folder + "/"
            trail = [
                ("الرئيسية", SITE_URL),
                ("محطات الراديو حسب " + ("النوع" if folder == "genres" else "اللغة"),
                 canonical_index),
                (label, canonical),
            ]
            # Related directories: the neighbors around this page in the
            # same ranked list (genuine cross-navigation, not a link farm).
            neighbors = []
            position = next(i for i, kv in enumerate(ranked) if kv[0] == key)
            for offset in (1, -1, 2, -2, 3, -3):
                idx = position + offset
                if 0 <= idx < len(ranked) and ranked[idx][0] != key:
                    nkey, ngroup = ranked[idx]
                    nlabel = titles.get(nkey, nkey)
                    neighbors.append(
                        '<a href="' + SITE_URL + folder + "/" + nkey + '.html">'
                        + ("📻 " if folder == "genres" else "🗣 ")
                        + _cp_escape(nlabel) + " ("
                        + str(len(ngroup)) + ")</a>"
                    )
                if len(neighbors) >= 6:
                    break
            legend = ""
            if checks_updated:
                legend = _CP_LEGEND
            page = (
                _cp_head(title, description, canonical,
                         graph=[_cp_breadcrumbs(trail),
                                _cp_item_list(shown, per_page)])
                + _cp_crumbs_html(trail)
                + '<header class="hero"><h1>📻 راديو ' + _cp_escape(label)
                + ' <span class="n">' + str(count)
                + " محطة في الكتالوج</span></h1>"
                + '<p class="tag">دليل محطات الإذاعة ' + _cp_escape(label)
                + " — روابط تشغيل داخل التطبيق، وحالة البث حسب آخر فحص آلي للكتالوج."
                + (" فحص بتاريخ " + _cp_escape(checks_updated[:10]) + "." if checks_updated else "")
                + "</p>"
                + '<p class="cta"><a class="btn" href="' + SITE_URL
                + '">📻 افتح راديو أطلس</a> <a class="btn ghost" href="./">'
                + ("كل الأنواع" if folder == "genres" else "كل اللغات")
                + '</a></p></header>'
                + '<main><ol class="stations">\n' + items + "\n</ol>" + more
                + legend
                + (_focus_station_links(root, quran_only=True) if folder == "genres" and key == "quran" else "")
                + (('<ul class="rel">' + "".join(neighbors) + "</ul>") if neighbors else "")
                + '<p class="upd">آخر تحديث للكتالوج: ' + _cp_escape(updated)
                + "</p></main>"
                + _cp_hub_nav()
                + '<footer>صفحة متولدة آليًا من كتالوج <a href="' + SITE_URL
                + '">راديو أطلس</a></footer>'
                + "</body>\n</html>\n"
            )
            (pages_dir / (key + ".html")).write_text(page, encoding="utf-8")
            sitemap_urls.append(canonical)
            keep.add(key + ".html")
            index_items.append(
                '<li><a href="' + key + '.html">' + _cp_escape(label)
                + ' <span class="cnt">(' + str(count) + " محطة)</span></a></li>"
            )

        # Legacy language-alias redirect stubs for this folder.
        if folder == "languages":
            for alias_slug, bucket in sorted(alias_groups.items()):
                canonical_slug = bucket["canonical"]
                group = bucket["stations"]
                if canonical_slug not in lang_pages:
                    continue
                if len(group) < page_min:
                    continue
                canonical = SITE_URL + folder + "/" + canonical_slug + ".html"
                stub = (
                    _cp_head(
                        "راديو " + canonical_slug + " — انتقلت الصفحة | راديو أطلس",
                        "انتقلت هذه الصفحة إلى صفحة اللغة القانونية على راديو أطلس.",
                        canonical,
                    ).replace(
                        '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">',
                        '<meta name="robots" content="noindex, follow">\n'
                        '<meta http-equiv="refresh" content="0; url=' + canonical + '">',
                    )
                    + '<header class="hero"><h1>↪ انتقلت الصفحة</h1>'
                    + '<p class="tag">هذا العنوان القديم أصبح جزءًا من الصفحة القانونية:</p>'
                    + '<p class="cta"><a class="btn" href="' + canonical
                    + '">اذهب إلى الصفحة الحالية</a></p></header>'
                    + '<main><p>لو لم يتم نقلك تلقائيًا، '
                    + '<a href="' + canonical + '">اضغط هنا</a>.</p></main>'
                    + '<footer>صفحة متولدة آليًا من كتالوج <a href="' + SITE_URL
                    + '">راديو أطلس</a></footer>'
                    + "</body>\n</html>\n"
                )
                (pages_dir / (alias_slug + ".html")).write_text(stub, encoding="utf-8")
                keep.add(alias_slug + ".html")

        if folder == "genres":
            index_title = "محطات الراديو حسب النوع — دليل عربي | راديو أطلس"
            index_h1 = "🎼 محطات الراديو حسب النوع"
            index_desc = (
                "تصفح محطات البث الإذاعي حسب النوع الموسيقي: أخبار، رياضة،"
                " طرب عربي، قرآن كريم، بوب، روك والمزيد — مع تشغيل مباشر."
            )
        else:
            index_title = "محطات الراديو حسب اللغة — دليل عربي | راديو أطلس"
            index_h1 = "🗣 محطات الراديو حسب اللغة"
            index_desc = (
                "تصفح محطات البث الإذاعي حسب اللغة: العربية، الإنجليزية،"
                " الفرنسية، التركية ولغات أخرى — مع تشغيل مباشر."
            )
        trail_index = [("الرئيسية", SITE_URL), (index_h1.strip("🎼🗣 "), canonical_index)]
        index_page = (
            _cp_head(index_title, index_desc, canonical_index,
                     graph=[_cp_breadcrumbs(trail_index)])
            + _cp_crumbs_html(trail_index)
            + '<header class="hero"><h1>' + index_h1 + "</h1>"
            + '<p class="tag">صفحات لكل نوع ولغة مع أشهر المحطات وروابط تشغيل مباشر داخل التطبيق.</p>'
            + '<p class="cta"><a class="btn" href="' + SITE_URL + '">📻 افتح راديو أطلس</a></p></header>'
            + '<main><ul class="countries">\n' + "\n".join(index_items)
            + '\n</ul></main>'
            + _cp_hub_nav()
            + '<footer>صفحات متولدة آليًا من كتالوج <a href="' + SITE_URL
            + '">راديو أطلس</a></footer>'
            + "</body>\n</html>\n"
        )
        (pages_dir / "index.html").write_text(index_page, encoding="utf-8")
        sitemap_urls.append(canonical_index)

        removed = _prune_stale_pages(pages_dir, keep)
        if removed:
            print(folder + ": pruned stale pages: " + ", ".join(removed))

    if not sitemap_urls:
        print("genre/language pages: no genres/languages over the minimum — nothing generated")
        return
    # Rebuild (not append): stale genre/language URLs from previous runs can
    # never survive in the sitemap.
    existing = [
        url for url in _sitemap_locs(root)
        if "/genres/" not in url and "/languages/" not in url and "/en/" not in url
    ]
    write_sitemap(root, existing + sitemap_urls)
    print(
        "genre/language pages: "
        + str(len(genres)) + " genre pages + "
        + str(len(langs)) + " language pages + sitemap rebuilt"
    )


# ---------------------------------------------------------------------------
# English pilot pages (flag-gated): never published by default. Set
# RADIO_SEO_EN_PILOT=1 to generate the three verified-quality pages below
# (en/countries/us.html, en/countries/gb.html, en/languages/english.html)
# plus reciprocal hreflang annotations on their Arabic twins. The sitemap
# only carries them while the flag is on.
# ---------------------------------------------------------------------------

EN_PILOT_ENV = "RADIO_SEO_EN_PILOT"
EN_PILOT_COUNTRIES = ("US", "GB")
EN_PILOT_COUNTRY_NAMES = {"US": "the United States", "GB": "the United Kingdom"}


def en_pilot_enabled():
    return os.environ.get(EN_PILOT_ENV, "") == "1"


def _en_alternates(canonical, arabic):
    return [
        ("ar", arabic),
        ("en", canonical),
        ("x-default", arabic),
    ]


def _hreflang_links(canonical, arabic):
    return (
        '<link rel="alternate" hreflang="ar" href="' + arabic + '">\n'
        '<link rel="alternate" hreflang="en" href="' + canonical + '">\n'
        '<link rel="alternate" hreflang="x-default" href="' + arabic + '">\n'
    )


def _inject_hreflang(path, canonical, arabic):
    """Add reciprocal hreflang annotations to an already-generated Arabic
    twin page (idempotent)."""
    try:
        html_text = path.read_text(encoding="utf-8")
    except OSError:
        return
    marker = '<link rel="canonical" href="' + arabic + '">'
    links = _hreflang_links(canonical, arabic)
    if '<link rel="alternate" hreflang="en" href="' + canonical + '">' in html_text:
        return
    if marker and marker in html_text:
        html_text = html_text.replace(marker, marker + "\n" + links.rstrip("\n"), 1)
        path.write_text(html_text, encoding="utf-8")


def generate_english_pilot(snapshot_path, out_root=None):
    """Generate the three flag-gated English pilot pages with genuine
    English content derived from the validated catalog."""
    if not en_pilot_enabled():
        return
    snapshot = json.loads(Path(snapshot_path).read_text(encoding="utf-8"))
    stations = snapshot.get("stations") or []
    if len(stations) < 100:
        print("english pilot: snapshot too small — skipping", file=sys.stderr)
        return
    root = Path(out_root) if out_root else REPO_ROOT
    updated = str(snapshot.get("updated") or "")
    checks, checks_updated = _load_stream_checks(snapshot_path)
    by_genre, by_lang = _genre_language_groups(stations)

    en_dir = root / "en"
    sitemap_urls = []

    for cc in EN_PILOT_COUNTRIES:
        group = [
            s for s in stations
            if str(s.get("cc") or s.get("countrycode") or "").upper() == cc
        ]
        if not group:
            continue
        name = EN_PILOT_COUNTRY_NAMES[cc]
        canonical = SITE_URL + "en/countries/" + cc.lower() + ".html"
        arabic = SITE_URL + "countries/" + cc.lower() + ".html"
        title = (
            "Radio Stations in " + name + " — Listen Live Online | Radio Atlas"
        )
        description = (
            "Browse " + str(len(group)) + " radio stations from " + name
            + " in the Radio Atlas catalog, with direct links into the free "
            "web app and stream status from the latest automated check."
        )
        trail = [
            ("Home", SITE_URL),
            ("Countries", SITE_URL + "countries/"),
            ("Radio in " + name, canonical),
        ]
        page = (
            _cp_head(title, description, canonical, lang="en",
                     alternates=_en_alternates(canonical, arabic),
                     graph=[_cp_breadcrumbs(trail),
                            _cp_item_list(group[:COUNTRY_PAGE_STATIONS],
                                          COUNTRY_PAGE_STATIONS)],
                     asset_prefix="../../")
            + _cp_crumbs_html(trail)
            + '<header class="hero"><h1>📻 Radio stations in ' + _cp_escape(name)
            + ' <span class="n">' + str(len(group))
            + " stations in the catalog</span></h1>"
            + '<p class="tag">A directory of radio stations from ' + _cp_escape(name)
            + " — every link opens the free Radio Atlas web app. Stream status "
            "comes from the latest automated catalog check and is a snapshot, "
            "not a guarantee.</p>"
            + '<p class="cta"><a class="btn" href="' + SITE_URL + '">📻 Open Radio Atlas</a> '
            + '<a class="btn ghost" href="' + arabic + '">العربية</a></p></header>'
            + '<main><ol class="stations">\n'
            + "\n".join(
                _cp_station_li(s, checks.get(station_url_key(s.get("url"))))
                for s in group[:COUNTRY_PAGE_STATIONS]
            )
            + "\n</ol>"
            + '<p class="more">Showing the top ' + str(min(len(group), COUNTRY_PAGE_STATIONS))
            + " of " + str(len(group)) + ' — the full list lives in <a href="'
            + SITE_URL + '">the app</a>.</p>'
            + _CP_LEGEND
            + '<p class="upd">Catalog updated: ' + _cp_escape(updated) + "</p></main>"
            + '<footer>Page generated from the <a href="' + SITE_URL
            + '">Radio Atlas</a> catalog</footer>'
            + "</body>\n</html>\n"
        )
        target = en_dir / "countries"
        target.mkdir(parents=True, exist_ok=True)
        (target / (cc.lower() + ".html")).write_text(page, encoding="utf-8")
        sitemap_urls.append(canonical)
        _inject_hreflang(root / "countries" / (cc.lower() + ".html"), canonical, arabic)

    english_group = by_lang.get("english") or {}
    if english_group:
        group = list(english_group.values())
        canonical = SITE_URL + "en/languages/english.html"
        arabic = SITE_URL + "languages/english.html"
        title = "English Radio Stations — Listen Live Online | Radio Atlas"
        description = (
            "Browse " + str(len(group)) + " English-language radio stations in "
            "the Radio Atlas catalog, with direct links into the free web app "
            "and stream status from the latest automated check."
        )
        trail = [
            ("Home", SITE_URL),
            ("Languages", SITE_URL + "languages/"),
            ("English radio", canonical),
        ]
        page = (
            _cp_head(title, description, canonical, lang="en",
                     alternates=_en_alternates(canonical, arabic),
                     graph=[_cp_breadcrumbs(trail),
                            _cp_item_list(group[:LANGUAGE_PAGE_STATIONS],
                                          LANGUAGE_PAGE_STATIONS)],
                     asset_prefix="../../")
            + _cp_crumbs_html(trail)
            + '<header class="hero"><h1>📻 English radio stations'
            + ' <span class="n">' + str(len(group))
            + " stations in the catalog</span></h1>"
            + '<p class="tag">English-language stations from around the world — '
            "every link opens the free Radio Atlas web app. Stream status comes "
            "from the latest automated catalog check and is a snapshot, not a "
            "guarantee.</p>"
            + '<p class="cta"><a class="btn" href="' + SITE_URL + '">📻 Open Radio Atlas</a> '
            + '<a class="btn ghost" href="' + arabic + '">العربية</a></p></header>'
            + '<main><ol class="stations">\n'
            + "\n".join(
                _cp_station_li(s, checks.get(station_url_key(s.get("url"))))
                for s in group[:LANGUAGE_PAGE_STATIONS]
            )
            + "\n</ol>"
            + '<p class="more">Showing the top ' + str(min(len(group), LANGUAGE_PAGE_STATIONS))
            + " of " + str(len(group)) + ' — the full list lives in <a href="'
            + SITE_URL + '">the app</a>.</p>'
            + _CP_LEGEND
            + '<p class="upd">Catalog updated: ' + _cp_escape(updated) + "</p></main>"
            + '<footer>Page generated from the <a href="' + SITE_URL
            + '">Radio Atlas</a> catalog</footer>'
            + "</body>\n</html>\n"
        )
        target = en_dir / "languages"
        target.mkdir(parents=True, exist_ok=True)
        (target / "english.html").write_text(page, encoding="utf-8")
        sitemap_urls.append(canonical)
        _inject_hreflang(root / "languages" / "english.html", canonical, arabic)

    if not sitemap_urls:
        print("english pilot: no eligible pages generated", file=sys.stderr)
        return
    write_sitemap(root, _sitemap_locs(root) + sitemap_urls)
    print("english pilot: " + str(len(sitemap_urls)) + " pages + sitemap updated")


def write_catalog_stats(stations, snapshot):
    """Single source of truth for catalog totals (SEO pages, homepage copy
    and QA gates). Called ONLY from successful publish paths — failed or
    partial catalog updates can never overwrite the last valid stats."""
    countries = set()
    https_eligible = 0
    for station in stations:
        cc = str(station.get("cc") or station.get("countrycode") or "").upper()
        if cc and cc != "IL":
            countries.add(cc)
        if station_url_key(station.get("url")).startswith("https://"):
            https_eligible += 1
    payload = {
        "updated": str(snapshot.get("updated") or ""),
        "count": len(stations),
        "https_eligible": https_eligible,
        "countries": len(countries),
        "note": (
            "count = catalog rows from all sources (deduped by canonical URL); "
            "not all rows are verified playable — see data/stream_checks.json"
        ),
    }
    write_json(DATA_DIR / "catalog_stats.json", payload)
    print(
        "catalog stats: " + str(payload["count"]) + " stations ("
        + str(https_eligible) + " https-eligible, " + str(len(countries))
        + " countries)"
    )


def fetch_json(url, params=None, attempts=3, timeout=90):
    if params:
        url = f"{url}?{urllib.parse.urlencode(params)}"
    last = None
    for i in range(attempts):
        try:
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": UA,
                    "Accept": "application/json",
                    "Accept-Encoding": "identity",
                },
            )
            with urllib.request.urlopen(req, timeout=timeout) as r:
                data = r.read()
                if r.headers.get("Content-Encoding", "").lower() == "gzip":
                    data = gzip.decompress(data)
                return json.loads(data.decode("utf-8", "replace"))
        except Exception as e:  # noqa: BLE001
            last = e
            print(f"attempt {i + 1}/{attempts} for {url} failed: {e}", file=sys.stderr)
            time.sleep(5 * (i + 1))
    raise last


def fetch_bytes(url, timeout=90):
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": UA,
            "Accept": "*/*",
            "Accept-Encoding": "identity",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as r:
        data = r.read()
        if r.headers.get("Content-Encoding", "").lower() == "gzip":
            data = gzip.decompress(data)
        return data


def as_rows(raw):
    """Normalize whatever a source returns into a list of dicts."""
    if isinstance(raw, list):
        return [r for r in raw if isinstance(r, dict)]
    if isinstance(raw, dict):
        for key in ("nodes", "receivers", "list", "results", "data"):
            if isinstance(raw.get(key), list):
                return [r for r in raw[key] if isinstance(r, dict)]
        lists = [v for v in raw.values() if isinstance(v, list)]
        if lists:
            biggest = max(lists, key=len)
            return [r for r in biggest if isinstance(r, dict)]
    return []


def fmt_hz(hz):
    if hz >= 1_000_000:
        s = f"{hz / 1_000_000:.2f}".rstrip("0").rstrip(".")
        return f"{s} MHz"
    s = f"{hz / 1_000:.2f}".rstrip("0").rstrip(".")
    return f"{s} kHz"


def band_label(bands):
    if not isinstance(bands, list) or len(bands) < 2:
        return ""
    low, high = bands[0], bands[1]
    if not isinstance(low, (int, float)) or not isinstance(high, (int, float)):
        return ""
    if high <= low:
        return ""
    if low <= 0:
        return f"0-{fmt_hz(high)}"
    return f"{fmt_hz(low)}-{fmt_hz(high)}"


def num(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def gps_value(v):
    """Keep [lat, lon] coordinates when the source provides them, else False."""
    if (
        isinstance(v, list)
        and len(v) == 2
        and num(v[0]) is not None
        and num(v[1]) is not None
        and (abs(v[0]) > 0.001 or abs(v[1]) > 0.001)
    ):
        return [v[0], v[1]]
    return False


def kiwi_url(value):
    """KiwiSDR's own proxy redirects port 80 to 8073, and a WebSocket cannot
    follow a redirect, so a listing without the port could never play."""
    url = str(value or "")
    return re.sub(r"^(http://[a-z0-9-]+\.proxy\.kiwisdr\.com)/?$", r"\1:8073", url, flags=re.I)


def from_mirror(data):
    """Map AetherSDR mirror schema 1 entries to our snapshot shape."""
    receivers = []
    for r in as_rows(data.get("receivers")):
        if r.get("flagged"):
            continue
        snr = None
        s = r.get("snr")
        if isinstance(s, list) and s and num(s[0]) is not None:
            snr = s[0]
        elif num(s) is not None:
            snr = s
        if snr is None:
            snr = num(r.get("snr_all"))
        if snr is None:
            snr = num(r.get("snr_hf"))

        gps_val = gps_value(r.get("gps"))

        receivers.append(
            {
                "name": r.get("name", ""),
                "url": kiwi_url(r.get("url")),
                "online": not bool(r.get("offline")),
                "users": r.get("users") if isinstance(r.get("users"), int) else 0,
                "max_users": r.get("users_max") if isinstance(r.get("users_max"), int) else 0,
                "snr": snr,
                "gps": gps_val,
                "band": band_label(r.get("bands")),
                "loc": r.get("loc", "") or "",
                "antenna": r.get("antenna", "") or "",
                "ext_api": r.get("ext_api") if isinstance(r.get("ext_api"), int) else None,
            }
        )
    return receivers, data.get("fetched_at")


def from_legacy(rows):
    return (
        [
            {
                "name": r.get("name", ""),
                "url": kiwi_url(r.get("url")),
                "online": bool(r.get("online")),
                "users": r.get("users", 0),
                "max_users": r.get("max_users", 0),
                "snr": r.get("snr"),
                "gps": gps_value(r.get("gps")),
                "band": r.get("band", ""),
                "loc": "",
                "antenna": "",
                "ext_api": None,
            }
            for r in rows
        ],
        None,
    )


# A receiver that reboots or loses its line leaves the directory for minutes or
# hours and then returns. Dropping it at once hides it for a whole refresh cycle
# and makes the bridge refuse it, so a recently listed receiver stays with
# ``online: null`` (unknown) and the time it was last listed.
KIWI_GRACE_HOURS = 48
# The only public receiver that hears Cairo's medium wave: never dropped.
KIWI_PINNED = {
    "http://cyp.twrmon.net:8073": {
        "name": "0-30 MHz SDR | Cyprus", "url": "http://cyp.twrmon.net:8073",
        "online": None, "users": 0, "max_users": 7, "snr": None,
        "gps": [34.76, 32.53], "band": "0-30 MHz", "loc": "Cyprus",
        "antenna": "Magnetic Loop Antenna", "ext_api": 6,
        "last_seen": "2026-12-15T09:59:04+00:00",
    },
}


def retain_receivers(receivers, previous, now):
    """Add receivers that were listed recently but are missing right now."""
    def key(row):
        return str(row.get("url") or "").rstrip("/").lower()

    out = [r for r in receivers if r.get("online") is not None]
    listed = {key(r) for r in out}
    known = dict(KIWI_PINNED)
    rows = previous.get("receivers") if isinstance(previous, dict) else None
    for row in rows if isinstance(rows, list) else []:
        if isinstance(row, dict) and (row.get("online") or row.get("last_seen")):
            known[key(row)] = dict(row, last_seen=row.get("last_seen") or previous.get("updated"))
    for address, row in known.items():
        if address in listed:
            continue
        try:
            age = (now - datetime.fromisoformat(str(row["last_seen"]))).total_seconds() / 3600
        except (TypeError, ValueError):
            continue
        if address in KIWI_PINNED or 0 <= age <= KIWI_GRACE_HOURS:
            out.append(dict(row, online=None, users=0))
    return out


def load_kiwi_snapshot():
    try:
        return json.loads((DATA_DIR / "kiwisdr.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


def fetch_kiwi():
    # 1) AetherSDR CDN mirror — primary (origin often down during server changes)
    try:
        data = fetch_json(KIWI_MIRROR_URL, attempts=2, timeout=30)
        if isinstance(data, dict) and isinstance(data.get("receivers"), list):
            receivers, fetched_at = from_mirror(data)
            return KIWI_MIRROR_URL, receivers, fetched_at
        raise ValueError("unexpected mirror payload shape")
    except Exception as e:  # noqa: BLE001
        print(f"kiwi mirror {KIWI_MIRROR_URL} failed: {e}", file=sys.stderr)

    # 2) legacy origin endpoints — fallback
    for url in KIWI_LEGACY_URLS:
        try:
            receivers, fetched_at = from_legacy(as_rows(fetch_json(url, attempts=1, timeout=20)))
            return url, receivers, fetched_at
        except Exception as e:  # noqa: BLE001
            print(f"kiwi legacy {url} failed: {e}", file=sys.stderr)

    # 3) the repo's own archived snapshot (P2-6 / R-03) — the snapshot is
    # already stored in our output shape, so it round-trips directly; the
    # archived origin timestamp is preserved so freshness stays honest.
    for url in KIWI_ARCHIVE_URLS:
        try:
            data = fetch_json(url, attempts=1, timeout=20)
            if isinstance(data, dict) and isinstance(data.get("receivers"), list):
                receivers = [{**r, "url": kiwi_url(r.get("url"))} for r in data["receivers"] if isinstance(r, dict)]
                if receivers:
                    archived_at = data.get("origin_fetched_at") or data.get("updated")
                    print(
                        f"kiwi upstream mirrors down — re-serving repo archive {url}",
                        file=sys.stderr,
                    )
                    return url, receivers, archived_at
            raise ValueError("unexpected archive payload shape")
        except Exception as e:  # noqa: BLE001
            print(f"kiwi archive {url} failed: {e}", file=sys.stderr)
    return None, [], None


def load_official():
    """Curated official/national broadcasters — always merged into the catalog."""
    try:
        raw = json.loads(OFFICIAL_PATH.read_text(encoding="utf-8"))
        return [s for s in raw if isinstance(s, dict) and station_url_key(s.get("url"))]
    except Exception as e:  # noqa: BLE001
        print(f"official stations file failed: {e}", file=sys.stderr)
        return []


def load_arabic():
    """Curated Arabic stations - merged after the official broadcasters."""
    try:
        raw = json.loads(ARABIC_PATH.read_text(encoding="utf-8"))
        return [s for s in raw if isinstance(s, dict) and s.get("url")]
    except Exception as e:  # noqa: BLE001
        print(f"arabic stations file failed: {e}", file=sys.stderr)
        return []



def station_url_key(value):
    """Canonicalize a station URL for catalog-level duplicate detection."""
    try:
        parsed = urllib.parse.urlsplit(str(value or '').strip())
        if parsed.scheme.lower() not in {'http', 'https'} or not parsed.hostname or parsed.username or parsed.password:
            return ''
        host = parsed.hostname.lower()
        port = parsed.port
        if port and not ((parsed.scheme.lower() == 'http' and port == 80) or (parsed.scheme.lower() == 'https' and port == 443)):
            host = f'{host}:{port}'
        return urllib.parse.urlunsplit((parsed.scheme.lower(), host, parsed.path or '/', parsed.query, ''))
    except (TypeError, ValueError):
        return ''


def fetch_stations():
    """Fetch ALL non-broken Radio-Browser stations.

    Offset pagination with per-batch server failover (de1 -> de2 -> nl1).
    If every server fails on a batch we raise so the caller keeps the
    last good full snapshot instead of writing a partial catalog.
    """
    out = []
    seen_urls = set()
    offset = 0
    server = 0
    while offset < RB_MAX:
        raw = None
        while server < len(RB_APIS):
            try:
                raw = fetch_json(
                    RB_APIS[server],
                    {
                        "limit": RB_BATCH,
                        "offset": offset,
                        "order": "clickcount",
                        "reverse": "true",
                        "hidebroken": "true",
                    },
                    attempts=2,
                    timeout=45,
                )
                break
            except Exception as e:  # noqa: BLE001
                print(
                    f"radio-browser server {RB_APIS[server]} failed at offset {offset}: {e}",
                    file=sys.stderr,
                )
                server += 1
        if raw is None:
            raise RuntimeError(f"all Radio-Browser servers failed at offset {offset}")
        if not isinstance(raw, list):
            raise RuntimeError("unexpected Radio-Browser payload shape")
        for s in raw:
            if not isinstance(s, dict):
                continue
            if s.get("countrycode", "").upper() == "IL":
                continue
            url = s.get("url_resolved") or s.get("url", "")
            key = station_url_key(url)
            if not key or key in seen_urls:
                continue
            seen_urls.add(key)
            out.append(
                {
                    "name": s.get("name", ""),
                    "url": url,
                    "cc": s.get("countrycode", ""),
                    "language": s.get("language", ""),
                    "tags": s.get("tags", ""),
                    "codec": s.get("codec", ""),
                    "bitrate": s.get("bitrate", 0) or 0,
                }
            )
        print(f"radio-browser: fetched {len(out)} stations so far (offset {offset})")
        if len(raw) < RB_BATCH:
            return out
        offset += RB_BATCH
    return out


def _last_float(rows, keys):
    for r in reversed(rows):
        if isinstance(r, dict):
            for k in keys:
                v = r.get(k)
                if isinstance(v, (int, float)) and not isinstance(v, bool):
                    return float(v)
    return None


def fetch_space():
    """NOAA SWPC space weather: latest Kp + F10.7 flux (best effort)."""
    kp = None
    f107 = None
    for url in SWPC_KP_URLS:
        try:
            rows = as_rows(fetch_json(url, attempts=1, timeout=20))
            kp = _last_float(rows, ["kp_index", "estimated_kp", "kp"])
            if kp is not None:
                break
        except Exception as e:  # noqa: BLE001
            print(f"swpc kp {url} failed: {e}", file=sys.stderr)
    for url in SWPC_F107_URLS:
        try:
            rows = as_rows(fetch_json(url, attempts=1, timeout=20))
            f107 = _last_float(rows, ["f107", "flux", "observed", "value"])
            if f107 is not None:
                break
        except Exception as e:  # noqa: BLE001
            print(f"swpc f107 {url} failed: {e}", file=sys.stderr)
    if kp is None and f107 is None:
        return None
    return {"kp": kp, "f107": f107}


def _hhmm_to_min(s):
    """Convert EiBi HHMM to minutes; 2400 is valid as an end time."""
    value = str(s).strip().replace(":", "")
    if not value.isdigit() or len(value) not in (3, 4):
        return None
    value = value.zfill(4)
    hour, minute = int(value[:2]), int(value[2:])
    if minute > 59 or hour > 24 or (hour == 24 and minute != 0):
        return None
    return hour * 60 + minute


def _last_sunday(year, month):
    from calendar import monthrange
    last_day = monthrange(year, month)[1]
    return date(year, month, last_day) - timedelta(days=(date(year, month, last_day).weekday() + 1) % 7)


def eibi_season_candidates(now):
    """Return current EiBi season, previous season, then the timeless text feed."""
    summer_start = _last_sunday(now.year, 3)
    summer_end = _last_sunday(now.year, 10)
    if summer_start <= now.date() < summer_end:
        current = ("a", now.year)
        previous = ("b", now.year - 1)
    elif now.date() >= summer_end:
        current = ("b", now.year)
        previous = ("a", now.year)
    else:
        current = ("b", now.year - 1)
        previous = ("a", now.year - 1)
    urls = [
        f"{EIBI_BASE}/sked-{code}{year % 100:02d}.csv"
        for code, year in (current, previous)
    ]
    urls.append(EIBI_FALLBACK_URL)
    return urls


def _eibi_date_parts(value):
    """Parse EiBi date fields, including yearless DDMon values."""
    value = str(value or "").strip()
    if not value:
        return None
    for fmt in ("%Y-%m-%d", "%Y%m%d", "%d.%m.%Y", "%d/%m/%Y",
                "%d-%b-%Y", "%d%b%Y", "%d.%m.%y", "%d/%m/%y"):
        try:
            return datetime.strptime(value, fmt).date()
        except ValueError:
            pass
    for fmt in ("%d%b", "%d-%b", "%d.%m", "%d/%m"):
        try:
            parsed = datetime.strptime(value.title(), fmt)
            return (parsed.month, parsed.day)
        except ValueError:
            pass
    return None


def _eibi_validity_contains(start_value, stop_value, day):
    start = _eibi_date_parts(start_value)
    stop = _eibi_date_parts(stop_value)
    if start is None and stop is None:
        return True
    # When both endpoints carry a year, honor the exact calendar dates.
    if isinstance(start, date) and isinstance(stop, date):
        return start <= day <= stop

    def key(value):
        return (value.month, value.day) if isinstance(value, date) else value
    current = (day.month, day.day)
    if start is not None and stop is not None:
        a, b = key(start), key(stop)
        return (a <= current <= b) if a <= b else (current >= a or current <= b)
    if isinstance(start, date):
        return day >= start
    if isinstance(stop, date):
        return day <= stop
    if start is not None:
        return current >= key(start)
    return current <= key(stop)


def _eibi_days_match(value, day):
    """Accept EiBi weekday abbreviations, numeric weekdays, and DDMon dates."""
    token = re.sub(r"\s+", "", str(value or "")).strip()
    if not token:
        return True
    # Date-specific entries such as 24Oct. Multiple DDMon tokens are accepted.
    dates = re.findall(r"(?i)(\d{1,2})(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)", token)
    if dates:
        return any(int(d) == day.day and m.lower() == day.strftime("%b").lower()
                   for d, m in dates)

    # Numeric weekday notation: 1=Monday ... 7=Sunday; ranges such as 1-5.
    if re.fullmatch(r"[1-7,-]+", token):
        selected = set()
        for item in token.split(","):
            if "-" in item:
                a, b = item.split("-", 1)
                if a.isdigit() and b.isdigit():
                    lo, hi = int(a), int(b)
                    selected.update(range(lo, hi + 1) if lo <= hi else list(range(lo, 8)) + list(range(1, hi + 1)))
            else:
                selected.update(int(ch) for ch in item if ch.isdigit())
        return day.isoweekday() in selected

    names = {"mo": 1, "tu": 2, "we": 3, "th": 4, "fr": 5, "sa": 6, "su": 7}
    normalized = token.title()
    selected = set()
    # Expand explicit weekday ranges, including wrap-around ranges.
    range_pattern = re.compile(r"(?i)(Mo|Tu|We|Th|Fr|Sa|Su)-(Mo|Tu|We|Th|Fr|Sa|Su)")
    for match in range_pattern.finditer(normalized):
        a, b = names[match.group(1).lower()], names[match.group(2).lower()]
        selected.update(range(a, b + 1) if a <= b else list(range(a, 8)) + list(range(1, b + 1)))
    without_ranges = range_pattern.sub("", normalized)
    selected.update(names[m.lower()] for m in re.findall(r"(?i)Mo|Tu|We|Th|Fr|Sa|Su", without_ranges))
    if selected:
        return day.isoweekday() in selected
    # Unknown special codes are not silently interpreted as daily.
    return False


def parse_eibi(text, now):
    """Parse the real semicolon-separated EiBi schedule and keep broadcasts on air now."""
    if isinstance(text, bytes):
        text = text.decode("latin-1", "replace")
    now = now.astimezone(timezone.utc) if now.tzinfo else now.replace(tzinfo=timezone.utc)
    now_day = now.date()
    now_minutes = now.hour * 60 + now.minute
    rows, seen = [], set()
    reader = csv.reader(io.StringIO(text), delimiter=";", quotechar='"')
    for parts in reader:
        if len(parts) < 11:
            continue
        try:
            freq = int(float(parts[0].strip().replace(",", ".")))
        except (ValueError, TypeError):
            continue
        if not 2000 <= freq <= 30000:
            continue
        time_match = re.fullmatch(r"\s*(\d{3,4})\s*-\s*(\d{3,4})\s*", parts[1])
        if not time_match:
            continue
        start_text, end_text = time_match.groups()
        start_min, end_min = _hhmm_to_min(start_text), _hhmm_to_min(end_text)
        if start_min is None or end_min is None or start_min == end_min:
            continue

        # For an overnight transmission, the post-midnight segment belongs
        # to the previous UTC broadcast day and validity date.
        if start_min < end_min:
            schedule_day = now_day
            on_air = start_min <= now_minutes < end_min
        elif now_minutes >= start_min:
            schedule_day = now_day
            on_air = True
        elif now_minutes < end_min:
            schedule_day = now_day - timedelta(days=1)
            on_air = True
        else:
            schedule_day = now_day
            on_air = False
        if not on_air:
            continue
        if not _eibi_days_match(parts[2], schedule_day):
            continue
        if not _eibi_validity_contains(parts[9], parts[10], schedule_day):
            continue

        itu = parts[3].strip()
        if itu.upper() == "ISR":
            continue
        station = parts[4].strip()
        language = parts[5].strip()
        target = parts[6].strip()
        name_parts = [p for p in (itu, station, language) if p]
        if target and target.lower() not in {"all", "ww", "world"}:
            name_parts.append(target)
        name = " | ".join(name_parts)[:110] or "Unknown station"
        start_out = start_text.zfill(4)
        end_out = end_text.zfill(4)
        key = (freq, start_out, end_out, name)
        if key in seen:
            continue
        seen.add(key)
        rows.append({"f": freq, "s": start_out, "e": end_out, "n": name})
        if len(rows) >= EIBI_MAX_ROWS:
            break
    rows.sort(key=lambda row: row["f"])
    return rows


def fetch_eibi(now):
    """Fetch the current EiBi season, previous season, then eibi.txt over HTTP."""
    for url in eibi_season_candidates(now):
        for attempt in range(3):
            try:
                data = fetch_bytes(url, timeout=25)
                if len(data) < 1000:
                    raise ValueError(f"schedule payload too small ({len(data)} bytes)")
                text = data.decode("latin-1", "replace")
                rows = parse_eibi(text, now)
                if not rows:
                    raise ValueError("no active EiBi rows parsed")
                print(f"eibi: {len(rows)} active rows from {url}")
                return url, rows
            except Exception as e:  # noqa: BLE001
                print(f"eibi {url} attempt {attempt + 1}/3 failed: {e}", file=sys.stderr)
                if attempt < 2:
                    time.sleep(2 * (attempt + 1))
    return None, None

def merge_curated_into_snapshot(curated, path):
    """Radio-Browser unreachable: re-merge curated stations into the last good snapshot."""
    try:
        old = json.loads(path.read_text(encoding="utf-8"))
    except Exception:
        return None
    stations = old.get("stations")
    if not isinstance(stations, list) or len(stations) < 10_000:
        return None
    fresh = [s for s in curated if isinstance(s, dict) and station_url_key(s.get("url"))]
    seen = {station_url_key(s.get("url")) for s in fresh}
    out = list(fresh)
    for s in stations:
        if (
            isinstance(s, dict)
            and s.get("url")
            and s.get("cc") != "IL"
            and station_url_key(s.get("url"))
            and station_url_key(s.get("url")) not in seen
        ):
            seen.add(station_url_key(s.get("url")))
            out.append(s)
    return {
        "updated": old.get("updated"),
        "source": old.get("source"),
        "count": len(out),
        "stations": out,
    }


def _extinf_name(line):
    """Extract the station title from an #EXTINF line (strip quoted attrs)."""
    s = re.sub(r'[a-z-]+="[^"]*"', "", line)
    s = s.replace("#EXTINF:-1", "")
    return s.split(",", 1)[-1].strip()[:80]


def parse_m3u(text, cc, language="arabic", tags="عربي,arab"):
    """Parse an M3U playlist into station dicts. HTTPS streams only (mixed content)."""
    out = []
    seen = set()
    name = ""
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        if line.startswith("#EXTINF"):
            name = _extinf_name(line)
            continue
        if line.startswith("#"):
            continue
        url = line.split()[0] if line.split() else ""
        if not url.lower().startswith("https://"):
            continue
        if any(p in url for p in DEAD_URL_PATTERNS):
            continue
        if url in seen:
            continue
        seen.add(url)
        out.append(
            {
                "name": name or "—",
                "url": url,
                "cc": cc,
                "language": language,
                "tags": tags,
                "codec": "",
                "bitrate": 0,
            }
        )
        name = ""
    return out


def fetch_iprd_arab():
    """Curated Arab radio playlists from the IPRD community database (https-only)."""
    out = []
    for cc, files in ARAB_IPRD.items():
        for fname in files:
            url = f"{IPRD_BASE}/{cc.lower()}/{fname}"
            try:
                text = fetch_bytes(url, timeout=25).decode("utf-8", "replace")
                rows = parse_m3u(text, cc)
                out.extend(rows)
                print(f"iprd {cc}/{fname}: {len(rows)} https streams")
            except Exception as e:  # noqa: BLE001
                print(f"iprd {cc}/{fname} failed: {e}", file=sys.stderr)
    return out[:IPRD_MAX]


def fetch_iprd_world():
    """IPRD community playlists for the rest of the world (non-Arab countries).

    Country files are discovered from the IPRD summary index so no hardcoded
    country list can go stale. HTTPS streams only (mixed content); Israeli
    country files and .il stream hosts are excluded.
    """
    out = []
    try:
        summary = fetch_json(IPRD_SUMMARY_URL, attempts=2, timeout=30)
        rows_raw = summary.get("countries") if isinstance(summary, dict) else None
    except Exception as e:  # noqa: BLE001
        print(f"iprd world summary failed: {e}", file=sys.stderr)
        return []
    countries = [c for c in rows_raw if isinstance(c, dict)] if isinstance(rows_raw, list) else []
    for row in countries:
        cc = str(row.get("code") or "").strip().upper()
        if len(cc) != 2 or cc in ARAB_IPRD or cc == "IL":
            continue
        url = f"{IPRD_BASE}/{cc.lower()}/{cc.lower()}.m3u"
        try:
            text = fetch_bytes(url, timeout=25).decode("utf-8", "replace")
            if cc in ARAB_CC:
                rows = parse_m3u(text, cc, language="arabic", tags="عربي,arab,iprd")
            else:
                rows = parse_m3u(text, cc, language="", tags="iprd,community")
            rows = [
                r for r in rows
                if ".il/" not in r["url"] and ".il:" not in r["url"]
            ]
            out.extend(rows)
        except Exception as e:  # noqa: BLE001
            print(f"iprd world {cc} failed: {e}", file=sys.stderr)
    print(f"iprd world: {len(out)} streams from {len(countries)} listed countries")
    return out[:IPRD_WORLD_MAX]


def fetch_verified_streams():
    """Audio-verified https-only global snapshot (eyalev/verified-radio-streams)."""
    data = fetch_json(VERIFIED_STREAMS_URL, attempts=2, timeout=90)
    countries = data.get("countries") if isinstance(data, dict) else None
    out = []
    seen = set()
    for country in countries if isinstance(countries, list) else []:
        if not isinstance(country, dict):
            continue
        cc = str(country.get("countryCode") or "").strip().upper()
        if cc == "IL":
            continue
        for st in country.get("stations") or []:
            if not isinstance(st, dict):
                continue
            name = str(st.get("name") or "").strip()
            url = str(st.get("stream") or "").strip()
            if not name or not url.lower().startswith("https://"):
                continue
            if ".il/" in url or ".il:" in url:
                continue
            if any(p in url for p in DEAD_URL_PATTERNS):
                continue
            key = station_url_key(url)
            if not key or key in seen:
                continue
            seen.add(key)
            langs = ",".join(x for x in st.get("langs") or [] if isinstance(x, str))[:40]
            genres = ",".join(x for x in st.get("genre") or [] if isinstance(x, str))[:60]
            bitrate = st.get("bitrate")
            out.append(
                {
                    "name": name[:80],
                    "url": url,
                    "cc": cc,
                    "language": langs,
                    "tags": ("verified," + genres)[:80],
                    "codec": str(st.get("codec") or "").upper()[:8],
                    "bitrate": bitrate if isinstance(bitrate, int) else 0,
                }
            )
            if len(out) >= VERIFIED_MAX:
                break
        if len(out) >= VERIFIED_MAX:
            break
    print(f"verified streams: {len(out)} stations")
    return out


def fetch_icecast_yp():
    """Icecast public directory (dir.xiph.org YP). HTTPS listen URLs only.

    The YP payload carries no country field, so Israeli entries are excluded
    by name and host markers (same policy as the community playlists).
    """
    data = fetch_bytes(ICECAST_YP_URL, timeout=90)
    out = []
    seen = set()
    for entry in ET.fromstring(data).iter("entry"):
        name = (entry.findtext("server_name") or "").strip()
        url = (entry.findtext("listen_url") or "").strip()
        if not name or not url.lower().startswith("https://"):
            continue
        if ".il/" in url or ".il:" in url or any(m in name.lower() for m in COMMUNITY_IL_MARKERS):
            continue
        if any(p in url for p in DEAD_URL_PATTERNS):
            continue
        key = station_url_key(url)
        if not key or key in seen:
            continue
        seen.add(key)
        out.append(
            {
                "name": name[:80],
                "url": url,
                "cc": "",
                "language": "",
                "tags": "icecast,yp",
                "codec": "",
                "bitrate": 0,
            }
        )
        if len(out) >= ICECAST_MAX:
            break
    print(f"icecast yp: {len(out)} https streams")
    return out


def safe_fetch(label, fn):
    """Fetch a community source; one failing source never breaks the catalog."""
    try:
        rows = fn()
        print(f"{label}: {len(rows)} stations")
        return rows
    except Exception as e:  # noqa: BLE001
        print(f"{label} FAILED: {e} — skipping source", file=sys.stderr)
        return []


def _community_group_title(line):
    m = re.search(r'group-title="([^"]*)"', line)
    return m.group(1).strip()[:40] if m else ""


def parse_community_m3u(text):
    """Parse a worldwide community playlist: HTTPS streams only, EXTINF names."""
    out = []
    seen = set()
    name = ""
    group = ""
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        if line.startswith("#EXTINF"):
            name = _extinf_name(line)
            group = _community_group_title(line)
            continue
        if line.startswith("#"):
            continue
        url = line.split()[0] if line.split() else ""
        if not url.lower().startswith("https://"):
            continue
        if any(p in url for p in DEAD_URL_PATTERNS):
            continue
        if url in seen:
            continue
        blob = (name + " " + url).lower()
        if ".il/" in url or any(m in blob for m in COMMUNITY_IL_MARKERS):
            continue
        if re.search(r"(?:^|[^a-z0-9])4[xz][0-9]", blob):
            continue
        seen.add(url)
        out.append(
            {
                "name": name or "\u2014",
                "url": url,
                "cc": "",
                "language": "",
                "tags": group or "community",
                "codec": "",
                "bitrate": 0,
            }
        )
        name = ""
        group = ""
    return out


def fetch_community_stations():
    """Extra worldwide stations from community-checked playlists (GitHub raw)."""
    out = []
    for url in COMMUNITY_PLAYLISTS:
        try:
            text = fetch_bytes(url, timeout=120).decode("utf-8", "replace")
            rows = parse_community_m3u(text)
            out.extend(rows)
            print(f"community {url.rsplit('/', 1)[-1]}: {len(rows)} https streams")
        except Exception as e:  # noqa: BLE001
            print(f"community playlist {url} failed: {e}", file=sys.stderr)
    return out[:COMMUNITY_MAX]

AUDIO_CT_RE = re.compile(r"audio/|video/|mpegurl|ogg|mpeg|mp4|dash|octet-stream|pls|icy", re.I)


def _probe_stream(url, headers, timeout, require_audio, redirects=2):
    """One stream liveness attempt with a specific client profile.

    3xx answers that urllib refuses to follow (odd Location targets,
    self-redirects) get one manual hop each: browsers follow redirects
    automatically, so a redirect answer alone must not read as dead."""
    try:
        req = urllib.request.Request(url, headers=dict(headers))
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            code = resp.getcode()
            resp.read(64)
            if require_audio:
                ctype = str(resp.headers.get("Content-Type") or "")
                if ctype and not AUDIO_CT_RE.search(ctype):
                    return {"alive": False, "code": code}
            return {"alive": code < 400, "code": code}
    except urllib.error.HTTPError as e:
        if e.code in (301, 302, 303, 307, 308) and redirects > 0:
            location = ""
            try:
                location = urllib.parse.urljoin(url, e.headers.get("Location") or "")
            except Exception:  # noqa: BLE001
                location = ""
            if location.startswith(("http://", "https://")) and location != url:
                return _probe_stream(location, headers, timeout, require_audio, redirects - 1)
        # 401/403/405 usually mean the server exists but gates requests;
        # the stream may still play fine in the browser.
        return {"alive": e.code in (401, 403, 405), "code": e.code}
    except Exception:  # noqa: BLE001
        return {"alive": False, "code": 0}


def _maybe_alive(res):
    """A dead verdict that may still play for real visitors.

    404/410 means the mount is gone for everyone. Anything else —
    connection-level failures, redirects we could not follow, WAF codes,
    5xx — can be network- or IP-dependent: our probes run from US
    datacenters, and plenty of stations block only those while playing
    fine for local audiences (Sham FM is the proven case)."""
    code = int(res.get("code") or 0)
    return not res.get("alive") and code not in (404, 410)


def _finalize_verdict(res, strategy):
    """Stamp the winning client profile and a maybe_alive flag when apt."""
    res["strategy"] = strategy
    if _maybe_alive(res):
        res["maybe_alive"] = True
    return res


def _should_escalate(res):
    """A dead verdict worth retrying with a different client identity.

    Network-level failures (code 0: timeouts, resets, DNS) and WAF-style
    rejections are often client-fingerprint blocks, and a realistic browser
    profile can get through; a definitive 404/410 gone stays gone, and
    auth-gated 401/403/405 answers already count as alive."""
    code = int(res.get("code") or 0)
    return not res.get("alive") and (
        code == 0 or code in (400, 406, 409, 429, 451) or code >= 500
    )


def _cffi_verdict(resp, require_audio):
    """Map a curl_cffi response onto the liveness verdict shape."""
    code = int(getattr(resp, "status_code", 0) or 0)
    ctype = ""
    try:
        ctype = str(resp.headers.get("Content-Type") or "")
    except Exception:  # noqa: BLE001
        ctype = ""
    if require_audio and ctype and not AUDIO_CT_RE.search(ctype):
        return {"alive": False, "code": code}
    return {"alive": code in (401, 403, 405) or 200 <= code < 400, "code": code}


def check_stream(url, require_audio=False):
    """Lightweight liveness probe for a stream URL (auth-gated servers count as alive).

    require_audio=True rejects responses whose Content-Type is a web page, so
    scraper candidates that are HTML pages can no longer pass as streams;
    genuine stream types and missing/blank headers are accepted.

    Strategy tiers: the first probe uses our polite bot identity; when the
    verdict smells like a client-fingerprint block (see _should_escalate) the
    realistic browser profiles rotate in, with the curl_cffi Chrome-TLS tier
    as the last resort. The returned verdict records which client profile
    produced the answer (the "strategy" field) so false-dead stations become
    identifiable from the data instead of guessed at.

    A dead verdict that merely means "blocked for us" (fingerprint or geo
    block, not a real 404/410) is additionally tagged maybe_alive: the
    stream may still play for visitors on other networks and regions even
    though our runner cannot fetch it.
    """
    base = {"Range": "bytes=0-511", "Icy-MetaData": "1", "Accept-Encoding": "identity"}
    res = _probe_stream(url, {**base, "User-Agent": UA}, CHECK_TIMEOUT, require_audio)
    strategy = "bot"
    if _should_escalate(res):
        for name, profile in FETCH_STRATEGY_PROFILES:
            tier = _probe_stream(url, {**base, **profile}, CHECK_TIMEOUT, require_audio)
            if not _should_escalate(tier):
                return _finalize_verdict(tier, name)
            # Keep the latest honest verdict for the fallthrough.
            res, strategy = tier, name
        cffi = _curl_cffi_get(url, CHECK_TIMEOUT, headers=dict(base))
        if cffi is not None:
            res = _cffi_verdict(cffi, require_audio)
            strategy = "curl_cffi"
    return _finalize_verdict(res, strategy)


def run_stream_checks(stations):
    """Probe curated stations concurrently; token-gated streams are skipped."""
    from concurrent.futures import ThreadPoolExecutor

    urls, seen = [], set()
    for s in stations:
        if not isinstance(s, dict):
            continue
        url = str(s.get("url") or "")
        if not url.lower().startswith("https://"):
            continue
        if "easybroadcast.io" in url or s.get("tokenType") == "easy_b":
            continue
        if "dailymotion.com" in url:
            continue  # a video page answering 200 says nothing about audio
        if url in seen:
            continue
        seen.add(url)
        urls.append(url)
    results = {}
    if not urls:
        return results
    with ThreadPoolExecutor(max_workers=CHECK_THREADS) as pool:
        for url, res in zip(urls, pool.map(check_stream, urls)):
            results[url] = res
    return results


ALIVE_OVERRIDE_URLS = {
    # Sham FM (SY): verified alive from real networks (Radio-Browser
    # lastcheckok + direct audio response), but the stream host blocks
    # GitHub Actions runner IPs, so the probe reports dead. The override
    # keeps it visible in the frontend alive-only filter.
    "https://radioshamfm.grtvstream.com:8400/;",
}


def apply_alive_overrides(checks):
    """Flip known false-dead probe results to alive (see ALIVE_OVERRIDE_URLS)."""
    for url in ALIVE_OVERRIDE_URLS:
        row = checks.get(url)
        if row and not row.get("alive"):
            checks[url] = dict(row, alive=True, override=True)
    return checks


ABACUS_ERROR_KEYS = (
    "err-total",
    "err-abort",
    "err-network",
    "err-decode",
    "err-src",
    "err-hls",
    "err-token",
    "err-other",
)
ABACUS_COUNTER_BASE = "https://abacus.jasoncameron.dev/get/radio-atlas/"


def fetch_abacus_count(key):
    """Read one public Abacus counter (P1-4 error monitoring); 404 = 0."""
    try:
        url = ABACUS_COUNTER_BASE + urllib.parse.quote(key, safe="")
        with urllib.request.urlopen(url, timeout=10) as resp:
            payload = json.load(resp)
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return 0
        return None
    except Exception:  # noqa: BLE001 — network hiccup: skip this key
        return None
    if isinstance(payload, dict) and isinstance(payload.get("value"), (int, float)):
        return int(payload["value"])
    return 0


def compute_error_daily(previous, current):
    """Per-key delta between snapshots — the counters are cumulative, so the
    daily report is today's total minus the last archived total."""
    daily = {}
    for key in ABACUS_ERROR_KEYS:
        if current.get(key) is None:
            continue
        daily[key] = max(0, int(current[key]) - int(previous.get(key) or 0))
    return daily


def write_error_report(now_iso):
    """Archive playback-error counters with the daily snapshot (P1-4)."""
    path = DATA_DIR / "error_report.json"
    previous = {}
    try:
        previous = (json.loads(path.read_text(encoding="utf-8")) or {}).get("cumulative") or {}
    except Exception:  # noqa: BLE001 — first run or unreadable file
        previous = {}
    cumulative = {}
    for key in ABACUS_ERROR_KEYS:
        count = fetch_abacus_count(key)
        if count is not None:
            cumulative[key] = count
    if not cumulative:
        print("error report: counters unavailable — keeping last snapshot", file=sys.stderr)
        return
    daily = compute_error_daily(previous, cumulative)
    write_json(path, {"updated": now_iso, "cumulative": cumulative, "daily": daily})
    print(
        "error report: total {total} (+{delta} since last snapshot)".format(
            total=cumulative.get("err-total", 0), delta=daily.get("err-total", 0)
        )
    )


def write_json(path, payload):
    """Stage JSON beside its target, then atomically replace the last good file."""
    serialized = json.dumps(payload, ensure_ascii=False, indent=1)
    target = Path(path)
    temporary = target.with_name(target.name + ".tmp")
    try:
        temporary.write_text(serialized, encoding="utf-8")
        temporary.replace(target)
    finally:
        if temporary.exists():
            temporary.unlink()


def write_stream_checks(stations, now_iso):
    """Probe streams and refresh the liveness snapshot (last good kept)."""
    try:
        checks = apply_alive_overrides(run_stream_checks(stations))
        if checks:
            alive = sum(1 for v in checks.values() if v.get("alive"))
            maybe = sum(1 for v in checks.values() if v.get("maybe_alive"))
            # Which client profile produced each alive verdict — a station that
            # only answers the browser tier was false-dead under the bot UA.
            by_strategy = {}
            for v in checks.values():
                if v.get("alive") and v.get("strategy"):
                    key = v["strategy"]
                    by_strategy[key] = by_strategy.get(key, 0) + 1
            summary = ", ".join(f"{k} {v}" for k, v in sorted(by_strategy.items()))
            write_json(
                DATA_DIR / "stream_checks.json",
                {
                    "updated": now_iso,
                    "checked": len(checks),
                    "alive": alive,
                    "results": checks,
                },
            )
            print(f"stream checks: {alive}/{len(checks)} streams alive"
                  + (f", {maybe} maybe-alive" if maybe else "")
                  + (f" ({summary})" if summary else ""))
    except Exception as e:  # noqa: BLE001
        print(f"stream checks FAILED: {e} — keeping last good snapshot", file=sys.stderr)


# ================= Website stream scraper (own source extractor) =================

# Our own scraper: broadcaster websites are fetched and scanned for direct
# HTTPS stream URLs (audio manifests, icecast mounts, status-json.xsl feeds).
# Seeds are portals that never publish direct URLs to the aggregate
# directories. Extend via the maintenance workflow: hunt stream links per
# country / language / category, always excluding Israeli sources.
SCRAPER_SEEDS = (
    {"name": "صوت العرب", "cc": "EG", "language": "arabic", "site": "https://maspero.eg/stream/9", "tags": "رسمي,official,scraper", "official": True, "catalog": True},
    {"name": "البرنامج العام", "cc": "EG", "language": "arabic", "site": "https://maspero.eg/stream/10", "tags": "رسمي,official,scraper", "official": True, "catalog": True},
    {"name": "إذاعة الشرق الأوسط", "cc": "EG", "language": "arabic", "site": "https://maspero.eg/stream/16", "tags": "رسمي,official,scraper", "official": True, "catalog": True},
    {"name": "إذاعة القرآن الكريم", "cc": "EG", "language": "arabic", "site": "https://maspero.eg/stream/7", "tags": "رسمي,official,scraper", "official": True, "catalog": True},
    {"name": "راديو مصر", "cc": "EG", "language": "arabic", "site": "https://maspero.eg/stream/8", "tags": "رسمي,official,scraper", "official": True, "catalog": True},
    {"name": "إذاعة الشباب والرياضة", "cc": "EG", "language": "arabic", "site": "https://maspero.eg/stream/11", "tags": "رسمي,official,scraper", "official": True, "catalog": True},
    {"name": "إذاعة القاهرة الكبرى", "cc": "EG", "language": "arabic", "site": "https://maspero.eg/stream/14", "tags": "رسمي,official,scraper", "official": True, "catalog": True},
    {"name": "إذاعة الأغاني", "cc": "EG", "language": "arabic", "site": "https://maspero.eg/stream/13", "tags": "رسمي,official,scraper", "official": True, "catalog": True},
    {"name": "إذاعة البرنامج الثقافي", "cc": "EG", "language": "arabic", "site": "https://maspero.eg/stream/12", "tags": "رسمي,official,scraper", "official": True, "catalog": True},
    {"name": "بوابة ماسبيرو", "cc": "EG", "site": "https://maspero.eg/", "catalog": False},
    {"name": "بوابة الإذاعة السعودية", "cc": "SA", "site": "https://sba.sa/", "catalog": False},
)
SCRAPER_DYNAMIC_MAX = 60
SCRAPER_TIMEOUT = 20
SCRAPER_CANDIDATE_MAX = 6
# Hints that a scraped URL points at an audio stream rather than an asset.
SCRAPER_HINTS = (
    ".mp3", ".aac", ".ogg", ".m3u8", ".mpd", "/stream", "/listen", "/live",
    ";stream", "/radio", ":8000", ":8443", ":8080", "icecast", "broadcast",
)
SCRAPER_SKIP = (
    ".js", ".css", ".png", ".jpg", ".jpeg", ".svg", ".gif", ".woff", ".woff2",
    ".ttf", ".pdf", ".mp4", "facebook", "twitter", "x.com", "youtube",
    "apple.com", "googletagmanager", "google-analytics", "w3.org", "schema.org",
)
STREAM_URL_RE = re.compile(r"https://[^\s\x22\x27<>]+")


def extract_stream_candidates(html):
    """Pull direct HTTPS stream URLs out of a station website's HTML."""
    candidates, seen = [], set()
    for url in STREAM_URL_RE.findall((html or "").replace("&amp;", "&")):
        url = url.rstrip(",);.'")
        low = url.lower()
        try:
            host = urllib.parse.urlsplit(url).hostname or ""
        except ValueError:
            host = ""
        if host.endswith(".il") or any(m in low for m in COMMUNITY_IL_MARKERS):
            continue
        if any(p in low for p in DEAD_URL_PATTERNS):
            continue
        if any(p in low for p in SCRAPER_SKIP):
            continue
        if not any(h in low for h in SCRAPER_HINTS):
            continue
        key = station_url_key(url)
        if not key or key in seen:
            continue
        seen.add(key)
        candidates.append(url)
    return candidates


def _icecast_mounts(site):
    """Probe a site for an icecast status-json.xsl feed of live mounts."""
    try:
        origin = urllib.parse.urlsplit(site)
        status_url = f"{origin.scheme}://{origin.netloc}/status-json.xsl"
        data = json.loads(
            fetch_bytes_strategies(status_url, timeout=SCRAPER_TIMEOUT)[0]
            .decode("utf-8", "replace")
        )
        mounts = data.get("icestats", {}).get("source") or []
        if isinstance(mounts, dict):
            mounts = [mounts]
        urls = []
        for mount in mounts:
            if not isinstance(mount, dict):
                continue
            url = str(mount.get("listenurl") or "")
            if url.lower().startswith("https://") and "easybroadcast.io" not in url.lower():
                urls.append(url)
        return urls
    except Exception:  # noqa: BLE001
        return []


def scrape_site(seed):
    """Scrape one broadcaster website for direct stream candidates.

    The page fetch runs through the strategy tiers (bot identity first, then
    realistic browser profiles, then curl_cffi); the row records WHICH tier
    produced the HTML (fetch_strategy) and, when every tier failed, the last
    error (fetch_error) — so a blocked seed is diagnosable from the artifact
    instead of silently scraping an empty page.
    """
    site = str(seed.get("site") or "")
    if not site.lower().startswith("https://"):
        return None
    html = ""
    fetch_strategy = ""
    fetch_error = ""
    try:
        data, fetch_strategy = fetch_bytes_strategies(site, timeout=SCRAPER_TIMEOUT)
        html = data.decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001
        fetch_error = str(e)[:160]
    candidates = extract_stream_candidates(html) + _icecast_mounts(site)
    deduped, seen = [], set()
    for url in candidates:
        if "easybroadcast.io" in url.lower():
            continue
        key = station_url_key(url)
        if key and key not in seen:
            seen.add(key)
            deduped.append(url)
    return {
        "site": site,
        "name": str(seed.get("name") or ""),
        "cc": str(seed.get("cc") or ""),
        "lang": str(seed.get("language") or ""),
        "tags": str(seed.get("tags") or ""),
        "official": bool(seed.get("official")),
        "catalog": bool(seed.get("catalog")),
        "fetch_strategy": fetch_strategy,
        "fetch_error": fetch_error,
        "candidates": deduped[:SCRAPER_CANDIDATE_MAX],
    }


def scrape_website_streams(seeds):
    """Scrape all seeds concurrently, then verify every candidate stream."""
    from concurrent.futures import ThreadPoolExecutor

    with ThreadPoolExecutor(max_workers=CHECK_THREADS) as pool:
        rows = [r for r in pool.map(scrape_site, list(seeds)) if r]
    urls, seen = [], set()
    for row in rows:
        for url in row["candidates"]:
            if url not in seen:
                seen.add(url)
                urls.append(url)
    results = {}
    if urls:
        with ThreadPoolExecutor(max_workers=CHECK_THREADS) as pool:
            # Scraper candidates must be real streams, not article/player pages.
            for url, res in zip(urls, pool.map(lambda u: check_stream(u, True), urls)):
                results[url] = res
    for row in rows:
        row["streams"] = [u for u in row["candidates"] if results.get(u, {}).get("alive")]
        del row["candidates"]
    return rows


def scraper_catalog_entries(rows):
    """Catalog station entries for the named scraper seeds with live streams."""
    entries = []
    for row in rows:
        if not row.get("catalog"):
            continue
        name = str(row.get("name") or "").strip()
        streams = [u for u in (row.get("streams") or []) if str(u).lower().startswith("https://")]
        if not name or not streams:
            continue
        entry = {"name": name, "url": streams[0], "cc": str(row.get("cc") or ""), "language": str(row.get("lang") or "")}
        if len(streams) > 1:
            entry["fallbacks"] = streams[1:]
        if row.get("official"):
            entry["official"] = True
        if row.get("tags"):
            entry["tags"] = str(row["tags"])
        entries.append(entry)
    return entries


def scraper_dynamic_seeds():
    """Curated stations that link their own websites become extra seeds."""
    seeds, seen = [], set()
    for station in load_official() + load_arabic():
        site = str(station.get("website") or station.get("officialUrl") or "")
        if not site.lower().startswith("https://") or site in seen:
            continue
        seen.add(site)
        seeds.append({"name": str(station.get("name") or ""), "cc": str(station.get("cc") or ""), "site": site})
    return seeds[:SCRAPER_DYNAMIC_MAX]

# ============ Dailymotion live radios (maspero/ERTU simulcasts) ============

# ERTU (بوابة ماسبيرو) simulcasts its radio channels live on Dailymotion
# (channel NMA). Their signed HLS manifests are bound to the requesting
# client IP and expire within hours, so raw m3u8 URLs resolved at crawl
# time can never be shared with site visitors. Embedding their Dailymotion
# player is ALSO impossible: NMA restricts its videos to maspero.eg
# domains — the player metadata endpoint answers "The video you requested
# cannot be displayed on this website. NMA has limited its access to
# Dailymotion." for every embedder except maspero.eg (verified with
# embedder=samotech.github.io vs embedder=maspero.eg). Each radio is
# therefore cataloged as its official Dailymotion VIDEO PAGE URL
# (www.dailymotion.com/video/<id>), which always works for every visitor;
# the app shows a notice modal with a direct open button. The player
# metadata endpoint is used only as a soft liveness gate (direct fetch
# first, r.jina.ai text proxy as the fallback for datacenter IPs that
# Dailymotion blocks), inside a time budget; if metadata is unreachable
# the entry still ships (unverified), but a definite "video unavailable"
# payload skips the radio.
DAILYMOTION_RADIOS = (
    {"name": "إذاعة الأغاني", "video": "x8n6dyz"},
    {"name": "إذاعة القرآن الكريم", "video": "x84wyku"},
    {"name": "البرنامج العام", "video": "x8n6dt3"},
    {"name": "إذاعة البرنامج الثقافي", "video": "x8n6eci"},
    {"name": "راديو مصر", "video": "x8n6dpk"},
    {"name": "إذاعة الشرق الأوسط", "video": "x8n6drt"},
    {"name": "إذاعة الشباب والرياضة", "video": "x8n6dzo"},
    {"name": "إذاعة القاهرة الكبرى", "video": "x8n6ebs"},
    {"name": "إذاعة صوت العرب", "video": "x8n6dqq"},
    {"name": "إذاعة الوادي الجديد", "video": "x9p4ebk"},
    {"name": "الإذاعة التعليمية", "video": "xakfzv2"},
    {"name": "البرنامج الأوروبي", "video": "x8n6e6w"},
    {"name": "الإذاعات الموجهة 1", "video": "x8n6ea6"},
    {"name": "الإذاعات الموجهة 2", "video": "x8of06x"},
    {"name": "الإذاعات الموجهة 8", "video": "x8n6e96"},
)
DAILYMOTION_TIMEOUT = 20
DAILYMOTION_BUDGET = 180
DAILYMOTION_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36"
)


def _dailymotion_parse_json(text):
    """Parse a metadata payload that may be wrapped in a Markdown preamble."""
    start = text.find("{")
    if start < 0:
        raise ValueError("no JSON payload in response")
    return json.loads(text[start:])


def _dailymotion_metadata(video_id):
    """Fetch the player metadata JSON for one Dailymotion live video.

    Direct first, then through the r.jina.ai text proxy (the proxy wraps
    the JSON in a Markdown preamble, hence the first-brace parse). Returns
    the Dailymotion payload — including an error payload, which still
    proves the endpoint answered — or None when both fetches fail.
    """
    target = (
        "https://www.dailymotion.com/player/metadata/video/" + video_id
        + "?embedder=" + urllib.parse.quote("https://www.dailymotion.com", safe="")
        + "&locale=en-US"
    )
    last = None
    for url in (target, "https://r.jina.ai/" + target):
        try:
            req = urllib.request.Request(
                url,
                headers={
                    "User-Agent": DAILYMOTION_UA,
                    "Accept": "application/json, text/plain, */*",
                    "Accept-Encoding": "identity",
                },
            )
            with urllib.request.urlopen(req, timeout=DAILYMOTION_TIMEOUT) as r:
                text = r.read().decode("utf-8", "replace")
            data = _dailymotion_parse_json(text)
            # Accept Dailymotion payloads only: an error payload still
            # proves the video endpoint answered (the caller decides
            # what to do with it), but the text proxy's own error JSON
            # (no qualities and no error field) counts as a failed fetch.
            if isinstance(data, dict) and ("qualities" in data or data.get("error")):
                return data
            last = ValueError("unexpected metadata payload")
        except Exception as e:  # noqa: BLE001
            last = e
    print(f"dailymotion {video_id} metadata failed: {last}", file=sys.stderr)
    return None


def resolve_dailymotion_radios():
    """Catalog every maspero radio as its official Dailymotion video page.

    The signed manifests are IP-bound and short-lived, and NMA forbids
    embedding outside maspero.eg, so the catalog stores the video page
    URL instead (the app opens it with a notice); the metadata endpoint
    serves as a soft liveness gate only. Sequential on purpose (the proxy
    fallback is rate-limited), with a total time budget so a slow crawl
    never stalls the data refresh.
    """
    entries = []
    started = time.time()
    for seed in DAILYMOTION_RADIOS:
        if time.time() - started > DAILYMOTION_BUDGET:
            print("dailymotion: time budget reached — stopping early", file=sys.stderr)
            break
        video_id = str(seed.get("video") or "")
        name = str(seed.get("name") or "").strip()
        if not video_id or not name:
            continue
        metadata = _dailymotion_metadata(video_id)
        if metadata is not None and metadata.get("error"):
            print(f"dailymotion {name}: video unavailable — skipping", file=sys.stderr)
            continue
        entry = {
            "name": name,
            "url": "https://www.dailymotion.com/video/" + video_id,
            "cc": "EG",
            "language": "arabic",
            "tags": "رسمي,official,dailymotion",
            "official": True,
            "website": "https://www.dailymotion.com/video/" + video_id,
        }
        entries.append(entry)
        if metadata is None:
            print(f"dailymotion {name}: unverified (metadata unreachable) — entry kept", file=sys.stderr)
        else:
            print(f"dailymotion {name}: live entry ready ({video_id})")
    return entries

# ================= WSPR observed propagation + WebSDR/OpenWebRX directories =================

WSPR_DB_URL = "https://db1.wspr.live/"
RECEIVERBOOK_BASE = "https://www.receiverbook.de/map?type="
WEB_SDR_FALLBACK_URL = (
    "https://raw.githubusercontent.com/morria/multi-sdr/main/data/receivers-full.json"
)
WSPR_WINDOW_SECONDS = 7200
WSPR_TOP_MIN_KM = 15000
WEB_SDR_MAX_PER_TYPE = 400
SATNOGS_API_URL = "https://network.satnogs.org/api/stations/?format=json"
SATNOGS_MAX = 400
# The SatNOGS stations API has no country field. A lat/lng bounding box
# would also exclude Palestinian stations in the same region, so Israeli
# stations are excluded by explicit name markers only.
SATNOGS_IL_MARKERS = (
    "israel",
    "tel aviv",
    "tel-aviv",
    "jerusalem",
    "haifa",
    "beersheba",
    "beer-sheva",
    "herzliya",
    "herzliyya",
    "herzlia",
    "rishon lezion",
    "petah tikva",
    "rehovot",
    "technion",
    "tau ",
)
LAND_MAP_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/land-110m.json"


def _wspr_rows(query):
    payload = fetch_json(WSPR_DB_URL, params={"query": query}, attempts=2, timeout=25)
    rows = payload.get("data") if isinstance(payload, dict) else None
    return rows if isinstance(rows, list) else []


def fetch_wspr():
    cutoff = str(int(time.time()) - WSPR_WINDOW_SECONDS)
    bands_rows = _wspr_rows(
        "SELECT band, count() AS c, round(avg(distance), 0) AS avg_km, "
        "max(distance) AS max_km FROM wspr.rx WHERE time >= " + cutoff
        + " GROUP BY band ORDER BY c DESC FORMAT JSON"
    )
    top_rows = _wspr_rows(
        "SELECT tx_sign, tx_loc, rx_sign, rx_loc, band, "
        "max(distance) AS max_km, max(snr) AS snr "
        "FROM wspr.rx WHERE time >= " + cutoff
        + " AND distance >= " + str(WSPR_TOP_MIN_KM)
        + " GROUP BY tx_sign, tx_loc, rx_sign, rx_loc, band"
        + " ORDER BY max_km DESC LIMIT 12 FORMAT JSON"
    )
    if not bands_rows:
        return None
    bands = [
        {
            "band": row.get("band"),
            "c": int(row.get("c") or 0),
            "avg_km": int(float(row.get("avg_km") or 0)),
            "max_km": int(float(row.get("max_km") or 0)),
        }
        for row in bands_rows
        if isinstance(row, dict)
    ]
    top = [
        {
            "tx": row.get("tx_sign") or "",
            "tx_loc": row.get("tx_loc") or "",
            "rx": row.get("rx_sign") or "",
            "rx_loc": row.get("rx_loc") or "",
            "km": int(float(row.get("max_km") or 0)),
            "band": row.get("band"),
            "snr": row.get("snr"),
        }
        for row in top_rows
        if isinstance(row, dict)
    ]
    return {"bands": bands, "top": top}


def _receiverbook_rows(html):
    match = re.search(r"var\s+receivers\s*=\s*(\[[\s\S]*?\]);", html)
    if not match:
        return []
    try:
        sites = json.loads(match.group(1))
    except (ValueError, TypeError):
        return []
    if not isinstance(sites, list):
        return []
    rows = []
    for site in sites:
        if not isinstance(site, dict):
            continue
        label = str(site.get("label") or "").strip()
        coords = (site.get("location") or {}).get("coordinates") or []
        if not isinstance(coords, list) or len(coords) < 2:
            coords = [None, None]
        for rx in site.get("receivers") or [site]:
            if not isinstance(rx, dict):
                continue
            name = str(rx.get("label") or label).strip()
            url = str(rx.get("url") or site.get("url") or "").strip()
            if not name or not url.startswith("http"):
                continue
            rows.append(
                {
                    "name": name[:120],
                    "url": url,
                    "loc": (label if label and label != name else "")[:80],
                    "lat": coords[1],
                    "lon": coords[0],
                }
            )
    return rows


def _multi_sdr_rows(kind):
    data = fetch_json(WEB_SDR_FALLBACK_URL, attempts=2, timeout=30)
    rows = []
    for rx in data if isinstance(data, list) else []:
        if not isinstance(rx, dict) or str(rx.get("type") or "").lower() != kind:
            continue
        name = str(rx.get("name") or "").strip()
        url = str(rx.get("url") or "").strip()
        if not name or not url.startswith("http"):
            continue
        rows.append(
            {"name": name[:120], "url": url, "loc": "", "lat": rx.get("lat"), "lon": rx.get("lon")}
        )
    return rows


def _web_sdr_type_rows(kind):
    try:
        html = fetch_bytes(RECEIVERBOOK_BASE + kind, timeout=25).decode("utf-8", "replace")
        rows = _receiverbook_rows(html)
        if rows:
            return rows, "receiverbook.de"
    except Exception as e:  # noqa: BLE001
        print(f"receiverbook {kind} FAILED: {e}", file=sys.stderr)
    return _multi_sdr_rows(kind), "morria/multi-sdr"


def fetch_web_sdrs():
    out = {"websdr": [], "openwebrx": []}
    sources = {}
    seen = set()
    for kind in ("websdr", "openwebrx"):
        rows, src = _web_sdr_type_rows(kind)
        sources[kind] = src
        kept = []
        for rx in rows:
            url = rx["url"]
            blob = (rx["name"] + " " + rx["loc"]).lower()
            if url in seen or "israel" in blob or re.search(r"(?:^|[^a-z0-9])4[xz][0-9]", blob):
                continue
            seen.add(url)
            entry = {"name": rx["name"], "url": url, "loc": rx["loc"], "https": url.startswith("https")}
            entry_lat = num(rx.get("lat"))
            entry_lon = num(rx.get("lon"))
            if entry_lat is not None and entry_lon is not None:
                entry["lat"] = entry_lat
                entry["lon"] = entry_lon
            kept.append(entry)
            if len(kept) >= WEB_SDR_MAX_PER_TYPE:
                break
        out[kind] = kept
    if not out["websdr"] and not out["openwebrx"]:
        return None
    out["sources"] = sources
    return out

def fetch_satnogs():
    rows = fetch_json(SATNOGS_API_URL)
    if not isinstance(rows, list):
        return None
    kept = []
    seen_ids = set()
    for st in rows:
        # The live API returns capitalized statuses ("Online"/"Testing"/
        # "Offline"); compare case-insensitively so real payloads are kept.
        if not isinstance(st, dict) or str(st.get("status") or "").lower() != "online":
            continue
        sid = st.get("id")
        name = str(st.get("name") or "").strip()
        if sid is None or sid in seen_ids or not name:
            continue
        blob = name.lower()
        if any(m in blob for m in SATNOGS_IL_MARKERS):
            continue
        seen_ids.add(sid)
        bands = []
        for ant in st.get("antenna") or []:
            band = str((ant or {}).get("band") or "").strip()
            if band and band not in bands:
                bands.append(band)
        grid = str(st.get("qthlocator") or "").strip()
        loc = " · ".join(x for x in (grid, " / ".join(bands[:4])) if x)
        kept.append(
            {
                "id": sid,
                "name": name,
                "loc": loc or "—",
                "lat": st.get("lat"),
                "lng": st.get("lng"),
                "alt": st.get("altitude"),
                "url": f"https://network.satnogs.org/stations/{sid}/",
                "https": False,
            }
        )
        if len(kept) >= SATNOGS_MAX:
            break
    kept.sort(key=lambda s: s["name"].lower())
    return kept

def fetch_land_map():
    topo = fetch_json(LAND_MAP_URL, attempts=2, timeout=60)
    if not isinstance(topo, dict) or not isinstance(topo.get("arcs"), list) or not isinstance(topo.get("objects"), dict):
        return None
    return topo

# ---------------------------------------------------------------------------
# P1-1 differential catalog: بدل ما الزائر ينزّل الكتالوج كاملًا كل يوم،
# الـ crawler بيسجل الفرق منذ آخر تشغيل ناجح. العميل (js/app.js) يحفظ
# الكتالوج في IndexedDB ويطبق ملفات الدلتا اليومية الصغيرة
# (data/stations_delta/<version>.json) بإشراف data/stations.manifest.json
# {updated, version, count, keep, full}.


def read_catalog_rows(path):
    """Best-effort read of the previous stations.json rows (list of dicts).

    Any failure (missing file, invalid JSON, unexpected shape) yields [] so
    the delta chain simply restarts from the next full snapshot.
    """
    try:
        with open(path, "r", encoding="utf-8") as handle:
            payload = json.load(handle)
    except (OSError, ValueError):
        return []
    rows = payload.get("stations") if isinstance(payload, dict) else payload
    if not isinstance(rows, list):
        return []
    return [row for row in rows if isinstance(row, dict) and row.get("url")]


def compute_catalog_delta(old_rows, new_rows):
    """Classify catalog changes into added/updated/removed.

    Rows are keyed by station_url_key(url); a key present on both sides is
    "updated" only when the row payload differs, and keys missing from the
    new snapshot are "removed" (canonical url keys). Pure function.
    """
    old_by_key = {}
    for row in old_rows:
        if not isinstance(row, dict):
            continue
        key = station_url_key(row.get("url") or "")
        if key:
            old_by_key.setdefault(key, row)
    new_by_key = {}
    for row in new_rows:
        if not isinstance(row, dict):
            continue
        key = station_url_key(row.get("url") or "")
        if key:
            new_by_key.setdefault(key, row)
    added, updated = [], []
    for key, row in new_by_key.items():
        previous = old_by_key.get(key)
        if previous is None:
            added.append(row)
        elif row != previous:
            updated.append(row)
    removed = [key for key in old_by_key if key not in new_by_key]
    return {"added": added, "updated": updated, "removed": removed}


def write_station_deltas(stations, previous_rows, now_iso, data_dir=None):
    """Write the next delta file + manifest for the differential catalog.

    Called only on a successful data run (keeps the chain consistent).
    Keeps the newest DELTA_KEEP delta files and prunes older ones; the
    manifest version starts at 1 on the first run (or after the chain was
    broken) and increments on every successful run.
    """
    target_dir = Path(data_dir) if data_dir else DATA_DIR
    delta_dir = target_dir / "stations_delta"
    delta_dir.mkdir(parents=True, exist_ok=True)
    manifest_path = target_dir / "stations.manifest.json"
    try:
        with open(manifest_path, "r", encoding="utf-8") as handle:
            version = int(json.load(handle).get("version") or 0)
    except (OSError, ValueError, TypeError, AttributeError):
        version = 0
    version += 1
    delta = compute_catalog_delta(previous_rows, stations)
    write_json(delta_dir / f"{version}.json", {
        "version": version,
        "added": delta["added"],
        "updated": delta["updated"],
        "removed": delta["removed"],
    })
    keep_keys = {str(v) for v in range(max(1, version - DELTA_KEEP + 1), version + 1)}
    for entry in delta_dir.glob("*.json"):
        if entry.stem not in keep_keys:
            try:
                entry.unlink()
            except OSError:
                pass
    write_json(manifest_path, {
        "updated": now_iso,
        "version": version,
        "count": len(stations),
        "keep": DELTA_KEEP,
        "full": "data/stations.json",
    })


def guard_catalog_snapshot(stations, previous_rows):
    """Reject sudden incomplete source rebuilds before touching the last good.

    A disappearing directory page must not remove thousands of favorites.
    This is a safety gate, not evidence that individual stations are broken.
    """
    previous_count = len(previous_rows)
    if len(stations) < 10_000:
        raise RuntimeError(f"suspiciously small catalog: {len(stations)}")
    if previous_count >= 10_000 and len(stations) < int(previous_count * 0.8):
        raise RuntimeError(
            f"catalog quarantine: {previous_count} -> {len(stations)} "
            "(more than 20% lost; preserving the previous snapshot)"
        )
    if any(str(s.get("cc") or "").upper() == "IL" for s in stations):
        raise RuntimeError("catalog contains excluded country code")
    keys = [station_url_key(s.get("url")) for s in stations]
    if not all(keys) or len(set(keys)) != len(keys):
        raise RuntimeError("invalid or duplicated stream URLs in new snapshot")


def publish_station_catalog(payload, previous_rows, now_iso):
    """Publish one consistent catalog/head/delta/manifest set for either path.

    Correct pre-existing discrepancies between embedded catalog count and
    actual station-list length. Generate deltas from the original snapshot.
    """
    stations = payload["stations"]
    guard_catalog_snapshot(stations, previous_rows)
    updated = payload.get("updated") or now_iso
    source = payload.get("source") or ""
    normalized = dict(payload, count=len(stations))
    head = stations[:2500]
    # Files are committed/deployed together by the serialized Actions job;
    # a failed job never publishes the incomplete staging directory.
    write_station_deltas(stations, previous_rows, now_iso)
    write_json(DATA_DIR / "stations_head.json", {
        "updated": updated, "source": source,
        "count": len(head), "stations": head,
    })
    write_json(DATA_DIR / "stations.json", normalized)


DAILY_AUDIO_CHECKS = 3000


def listener_priority(station):
    """Official stations and Arab countries are re-tested before the rest."""
    return is_official(station) or str(station.get("cc") or "").upper() in ARAB_CC


def write_quality_report(stations, now_iso):
    """Optional observational health checks; failures never block the catalog."""
    try:
        from stream_quality import update_quality_report
        report = update_quality_report(
            stations, DATA_DIR / "stream_quality.json", now_iso,
            limit=DAILY_AUDIO_CHECKS, workers=32, priority=listener_priority,
        )
        print(
            "evidence-based stream quality: "
            f"{report['checked_this_run']} sampled, "
            f"{report['ever_checked']}/{report['catalog_count']} ever checked, "
            f"statuses {report['status_counts']}"
        )
    except Exception as error:  # noqa: BLE001
        print(
            f"stream quality probe FAILED: {error} — keeping existing report",
            file=sys.stderr,
        )


def main():
    mode = (sys.argv[1] if len(sys.argv) > 1 else "all").lower()
    if mode not in {"all", "stations", "sdr"}:
        raise SystemExit("Usage: update_data.py [all|stations|sdr]")

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    now = datetime.now(timezone.utc)
    now_iso = now.isoformat(timespec="seconds")
    ok = False

    if mode in {"all", "sdr"}:
        src, receivers, fetched_at = fetch_kiwi()
        if src and receivers:
            archive_served = src in KIWI_ARCHIVE_URLS
            receivers = retain_receivers(receivers, load_kiwi_snapshot(), now)
            write_json(
                DATA_DIR / "kiwisdr.json",
                {
                    # honest timestamps: an archive re-serve keeps the archived
                    # origin time instead of pretending it was fetched now
                    "updated": (fetched_at or now_iso) if archive_served else now_iso,
                    "source": ("repo archive " + src + " (upstream mirrors down)")
                    if archive_served
                    else src,
                    "origin_fetched_at": fetched_at,
                    "count": len(receivers),
                    "receivers": receivers,
                },
            )
            print(f"kiwisdr: {len(receivers)} receivers from {src}")
            ok = True
        else:
            print("kiwisdr FAILED or empty: keeping last good snapshot", file=sys.stderr)

        try:
            sw = fetch_space()
            if sw:
                write_json(
                    DATA_DIR / "space_weather.json",
                    {
                        "updated": now_iso,
                        "source": "NOAA SWPC (https://www.swpc.noaa.gov/)",
                        "kp": sw["kp"],
                        "f107": sw["f107"],
                    },
                )
                print("space weather: ok")
            else:
                print("space weather: no data — keeping last good snapshot", file=sys.stderr)
        except Exception as e:  # noqa: BLE001
            print(f"space weather FAILED: {e} — keeping last good snapshot", file=sys.stderr)

        try:
            eibi_source, eibi_rows = fetch_eibi(now)
            if eibi_source and eibi_rows:
                write_json(
                    DATA_DIR / "eibi.json",
                    {
                        "updated": now_iso,
                        "source": "EiBi (eibispace.de)",
                        "count": len(eibi_rows),
                        "rows": eibi_rows,
                    },
                )
                print(f"eibi: wrote {len(eibi_rows)} active rows from {eibi_source}")
            else:
                print("eibi: no usable active schedule — keeping last good snapshot", file=sys.stderr)
        except Exception as e:  # noqa: BLE001
            print(f"eibi FAILED: {e} — keeping last good snapshot", file=sys.stderr)

        try:
            wspr = fetch_wspr()
            if wspr:
                write_json(
                    DATA_DIR / "wspr.json",
                    {
                        "updated": now_iso,
                        "source": "wspr.live (db1.wspr.live ClickHouse)",
                        "window_hours": WSPR_WINDOW_SECONDS // 3600,
                        "bands": wspr["bands"],
                        "top": wspr["top"],
                    },
                )
                print(f"wspr: {len(wspr['bands'])} active bands")
                ok = True
            else:
                print("wspr: no rows — keeping last good snapshot", file=sys.stderr)
        except Exception as e:  # noqa: BLE001
            print(f"wspr FAILED: {e} — keeping last good snapshot", file=sys.stderr)

        try:
            web_sdrs = fetch_web_sdrs()
            if web_sdrs:
                write_json(
                    DATA_DIR / "web_sdrs.json",
                    {
                        "updated": now_iso,
                        "source": "receiverbook.de + morria/multi-sdr fallback",
                        "sources": web_sdrs["sources"],
                        "websdr": web_sdrs["websdr"],
                        "openwebrx": web_sdrs["openwebrx"],
                    },
                )
                print(
                    "web sdrs: "
                    + str(len(web_sdrs["websdr"])) + " websdr, "
                    + str(len(web_sdrs["openwebrx"])) + " openwebrx"
                )
                ok = True
            else:
                print("web sdrs: no receivers — keeping last good snapshot", file=sys.stderr)
        except Exception as e:  # noqa: BLE001
            print(f"web sdrs FAILED: {e} — keeping last good snapshot", file=sys.stderr)

        try:
            satnogs = fetch_satnogs()
            if satnogs:
                write_json(
                    DATA_DIR / "satnogs.json",
                    {
                        "updated": now_iso,
                        "source": "SatNOGS network (https://network.satnogs.org/)",
                        "count": len(satnogs),
                        "stations": satnogs,
                    },
                )
                print(f"satnogs: {len(satnogs)} online ground stations")
                ok = True
            else:
                print("satnogs: no online stations — keeping last good snapshot", file=sys.stderr)
        except Exception as e:  # noqa: BLE001
            print(f"satnogs FAILED: {e} — keeping last good snapshot", file=sys.stderr)

        try:
            land_topo = fetch_land_map()
            if land_topo:
                write_json(
                    DATA_DIR / "land_map.json",
                    {
                        "updated": now_iso,
                        "source": "world-atlas@2 land-110m (Natural Earth, public domain)",
                        "topo": land_topo,
                    },
                )
                print("land map: ok")
            else:
                print("land map: unexpected payload — keeping last good snapshot", file=sys.stderr)
        except Exception as e:  # noqa: BLE001
            print(f"land map FAILED: {e} — keeping last good snapshot", file=sys.stderr)

    if mode in {"all", "stations"}:
        try:
            officials = load_official()
            arabic = load_arabic()
            rb_stations = fetch_stations()
            total = len(officials) + len(arabic) + len(rb_stations)
            if total < 10_000:
                raise RuntimeError(f"suspiciously small catalog: {total}")

            arab_extra = fetch_iprd_arab()
            existing_urls = {s["url"] for s in officials + arabic + rb_stations}
            arab_extra = [
                s for s in arab_extra if s["url"] not in existing_urls
            ][:IPRD_MAX]
            community = fetch_community_stations()
            community = [
                s for s in community if s["url"] not in existing_urls
            ][:COMMUNITY_MAX]
            world_extra = (
                safe_fetch("iprd-world", fetch_iprd_world)
                + safe_fetch("verified-streams", fetch_verified_streams)
                + safe_fetch("icecast-yp", fetch_icecast_yp)
            )
            known_urls = (existing_urls | {s["url"] for s in arab_extra} | {s["url"] for s in community})
            world_extra = [s for s in world_extra if s["url"] not in known_urls]
            discovered = []
            try:
                scrape_rows = scrape_website_streams(SCRAPER_SEEDS + tuple(scraper_dynamic_seeds()))
                write_json(
                    DATA_DIR / "discovered_streams.json",
                    {
                        "updated": now_iso,
                        "source": "own website scraper (broadcaster portals + curated station sites)",
                        "count": sum(len(r.get("streams") or []) for r in scrape_rows),
                        "sites": scrape_rows,
                    },
                )
                discovered = scraper_catalog_entries(scrape_rows)
                verified = sum(len(r.get("streams") or []) for r in scrape_rows)
                blocked = sum(1 for r in scrape_rows if r.get("fetch_error"))
                print(
                    f"scraper: {len(discovered)} catalog streams from websites "
                    f"({verified} verified across {len(scrape_rows)} sites, "
                    f"{blocked} sites blocked on every tier)"
                )
            except Exception as e:  # noqa: BLE001
                print(f"scraper FAILED: {e} — continuing without discovered streams", file=sys.stderr)
            dm_entries = []
            try:
                dm_entries = resolve_dailymotion_radios()
                if dm_entries:
                    print(f"dailymotion: {len(dm_entries)} live radios resolved")
            except Exception as e:  # noqa: BLE001
                print(f"dailymotion FAILED: {e} — continuing without dailymotion radios", file=sys.stderr)
            previous_rows = read_catalog_rows(DATA_DIR / "stations.json")
            stations = []
            seen_urls = set()
            for station in officials + arabic + arab_extra + discovered + dm_entries + community + rb_stations + world_extra:
                key = station_url_key(station.get("url"))
                if key and key not in seen_urls:
                    seen_urls.add(key)
                    stations.append(station)
            stations = shape_catalog(stations)
            guard_catalog_snapshot(stations, previous_rows)
            print(
                f"stations: {len(stations)} total "
                f"(officials {len(officials)} + arabic {len(arabic)} + "
                f"iprd-arab {len(arab_extra)} + community {len(community)} + "
                f"scraper {len(discovered)} + dailymotion {len(dm_entries)} + "
                f"radio-browser {len(rb_stations)} + world {len(world_extra)})"
            )
            publish_station_catalog(
                {
                    "updated": now_iso,
                    "source": "Radio-Browser + IPRD + verified-streams + Icecast YP + community playlists + own scraper + Dailymotion (multi-source)",
                    "count": len(stations),
                    "stations": stations,
                },
                previous_rows,
                now_iso,
            )
            ok = True
            write_stream_checks(
                officials + arabic + arab_extra + stations[:CHECK_HEAD_MAX]
                + [s for s in stations if is_official(s)],
                now_iso,
            )
            write_quality_report(stations, now_iso)
            write_catalog_stats(stations, {
                "updated": now_iso,
            })
        except Exception as e:  # noqa: BLE001
            print(f"stations FAILED: {e} — preserving last good snapshot", file=sys.stderr)
            curated = None
            try:
                curated = (
                    load_official()
                    + load_arabic()
                    + safe_fetch("iprd-arab", fetch_iprd_arab)
                    + safe_fetch("community", fetch_community_stations)
                    + safe_fetch("iprd-world", fetch_iprd_world)
                    + safe_fetch("verified-streams", fetch_verified_streams)
                    + safe_fetch("icecast-yp", fetch_icecast_yp)
                )
                merged = merge_curated_into_snapshot(curated, DATA_DIR / "stations.json")
                if merged:
                    merged["stations"] = shape_catalog(merged["stations"])
                    merged["count"] = len(merged["stations"])
                    previous_rows = read_catalog_rows(DATA_DIR / "stations.json")
                    publish_station_catalog(merged, previous_rows, now_iso)
                    print(f"stations: merged curated data into existing snapshot ({merged['count']})")
                    ok = True
                    write_catalog_stats(merged.get("stations") or [], {
                        "updated": str(merged.get("updated") or now_iso),
                    })
                else:
                    print("stations: fallback merge unavailable — keeping last snapshot", file=sys.stderr)
            except Exception as fallback_error:  # noqa: BLE001
                print(f"stations fallback FAILED: {fallback_error}", file=sys.stderr)
            if curated:
                write_stream_checks(curated[:CHECK_FALLBACK_MAX], now_iso)

    if mode in {"all", "stations"}:
        previous_seo = _previous_seo_pages(REPO_ROOT)
        try:
            generate_focus_station_pages(DATA_DIR / "stations.json")
            generate_country_pages(DATA_DIR / "stations.json")
        except Exception as e:  # noqa: BLE001
            raise RuntimeError("country page generation failed; refusing generated publication") from e

    if mode in {"all", "stations"}:
        try:
            generate_genre_language_pages(DATA_DIR / "stations.json", previous_urls=previous_seo)
            _retain_missing_seo_pages(REPO_ROOT, previous_seo)
        except Exception as e:  # noqa: BLE001
            raise RuntimeError("genre/language pages or URL retention failed; refusing generated publication") from e

    if mode in {"all", "stations"} and en_pilot_enabled():
        try:
            generate_english_pilot(DATA_DIR / "stations.json")
        except Exception as e:  # noqa: BLE001
            print(f"english pilot pages FAILED: {e} — skipping", file=sys.stderr)

    if mode in {"all", "stations"}:
        try:
            write_error_report(now_iso)
        except Exception as e:  # noqa: BLE001
            print(f"error report FAILED: {e} — keeping last snapshot", file=sys.stderr)

    if not ok:
        sys.exit(1)


if __name__ == "__main__":
    main()








