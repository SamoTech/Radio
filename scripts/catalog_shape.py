"""Shape the raw station catalog for listeners (stdlib only, pure functions).

Three jobs, all applied before a snapshot is published:

* ``clean_stream_url`` drops per-session tokens that upstream directories saved
  into their rows, so one station has one stable HTTPS address.
* ``mark_official`` tags each country's public broadcaster from the reviewed
  registry in ``public_broadcasters.json``.
* ``write_catalog_shards`` writes small per-country files, official stations
  first, so a visitor downloads one country and not the whole catalog.

"Official" describes who runs a station. It is never proof that it plays.
"""
from __future__ import annotations

import json
import re
import unicodedata
import urllib.parse
from pathlib import Path

REGISTRY_PATH = Path(__file__).resolve().parent / "public_broadcasters.json"
CURATED_PATH = Path(__file__).with_name("arabic_stations.json")
SHARD_DIR = "by_country"
RELIGION_SHARD = "religion"
INDEX_FILE = "countries_index.json"
START_FILE = "stations_start.json"
HEAD_PER_COUNTRY = 3
HEAD_CURATED = 190
MAX_FALLBACKS = 4
OFFICIAL_TAG_RE = re.compile(r"(^|[,;])\s*(official|رسمي)\s*([,;]|$)", re.I)
RELIGION_RE = re.compile(
    r"قر[آا]ن|quran|quraan|koran|islam|religio|christian|gospel|bible|catholic|"
    r"قبط|إنجيل|\bديني?\b|coptic", re.I)
TELEVISION_RE = re.compile(r"\bdigital tv\b|\btv channel\b|\bhd tv\b", re.I)
ARABIC_DIACRITICS = re.compile(r"[ً-ٰٟـ]")


def clean_stream_url(value):
    """Return a stable address for Zeno and RadioJar rows; others unchanged.

    Both services answer their permanent address with a redirect carrying a
    fresh session token, so a stored ``zt``/``rj-tok`` is noise: it splits one
    station into many rows and can pin it to a retired host or to plain HTTP.
    """
    raw = str(value or "").strip()
    try:
        parts = urllib.parse.urlsplit(raw)
        host = (parts.hostname or "").lower()
        port = parts.port
    except ValueError:
        return raw
    if parts.scheme.lower() not in ("http", "https") or port not in (None, 80, 443):
        return raw
    path = parts.path
    if not re.fullmatch(r"/[A-Za-z0-9_.-]+", path or ""):
        return raw
    if host == "stream.zeno.fm" or re.fullmatch(r"stream-\d+\.zeno\.fm", host) or (
        re.fullmatch(r"stream-\d+\.surfernetwork\.com", host)
        and "zt" in urllib.parse.parse_qs(parts.query)
    ):
        return "https://stream.zeno.fm" + path
    if host == "stream.radiojar.com" or re.fullmatch(r"n[0-9a-f]{2}[a-z]?\.radiojar\.com", host):
        return "https://stream.radiojar.com" + path
    return raw


def clean_languages(value):
    """Drop values that cannot be a language: links, numbers, single letters."""
    kept = []
    for item in re.split(r"[,;|]", str(value or "")):
        item = item.strip().strip(".#").strip()
        if len(item) < 2 or len(item) > 40 or "://" in item or item.startswith("www."):
            continue
        if re.search(r"\d", item) or not re.search(r"[^\W\d_]", item):
            continue
        if item not in kept:
            kept.append(item)
    return ", ".join(kept)


def name_key(value):
    """Comparison key for one station listed under slightly different names."""
    text = unicodedata.normalize("NFKD", str(value or "").lower())
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = ARABIC_DIACRITICS.sub("", text)
    text = re.sub("[أإآ]", "ا", text).replace("ى", "ي").replace("ة", "ه")
    text = re.sub(r"\b(aac\+?|mp3|ogg|flac|hls|hq|hd|hifi|lofi|hi-fi|lossless|stream|live)\b", " ", text)
    text = re.sub(r"\b\d+\s*(k|kb|kbps|kbit|kb/s|bit|khz)\b", " ", text)
    return re.sub(r"[\W_]+", "", text)


def load_registry(path=REGISTRY_PATH):
    """Compile the reviewed registry, grouped by country code."""
    grouped = {}
    for row in json.loads(Path(path).read_text(encoding="utf-8")):
        grouped.setdefault(row["cc"], []).append({
            "broadcaster": row["broadcaster"],
            "website": row.get("website") or "",
            "hosts": tuple(h.lower() for h in row.get("hosts") or ()),
            "names": tuple(re.compile(p, re.I) for p in row.get("names") or ()),
        })
    return grouped


def match_broadcaster(station, registry):
    """Find the public broadcaster that runs this station, or ``None``."""
    entries = registry.get(str(station.get("cc") or "").upper())
    if not entries:
        return None
    try:
        host = (urllib.parse.urlsplit(str(station.get("url") or "")).hostname or "").lower()
    except ValueError:
        host = ""
    name = str(station.get("name") or "").strip()
    if TELEVISION_RE.search(name):
        return None
    for entry in entries:
        if any(host == h or host.endswith(("." + h, "-" + h)) for h in entry["hosts"]):
            return entry
        if any(pattern.search(name) for pattern in entry["names"]):
            return entry
    return None


def is_official(station):
    return station.get("official") is True or bool(
        OFFICIAL_TAG_RE.search(str(station.get("tags") or "")))


def mark_official(stations, registry):
    """Tag public broadcasters and give each one its sister mounts as fallbacks.

    Fallbacks join only rows of the same broadcaster, country and name, so a
    retry never moves the listener to a different station.
    """
    groups = {}
    for station in stations:
        entry = match_broadcaster(station, registry)
        if entry is None:
            if is_official(station):
                station["official"] = True
            continue
        station["official"] = True
        station.setdefault("broadcaster", entry["broadcaster"])
        if entry["website"] and not station.get("website"):
            station["website"] = entry["website"]
        key = name_key(station.get("name"))
        if key and station["url"].startswith("https://") and "dailymotion.com" not in station["url"]:
            groups.setdefault((station["cc"], entry["broadcaster"], key), []).append(station)
    for rows in groups.values():
        urls = [row["url"] for row in rows]
        for row in rows:
            if row.get("tokenType"):
                continue
            own = [u for u in row.get("fallbacks") or [] if u != row["url"]]
            extra = [u for u in urls if u != row["url"] and u not in own]
            merged = (own + extra)[:MAX_FALLBACKS]
            if merged:
                row["fallbacks"] = merged
    return stations


# Directory entries named after a station they do not carry. Checked live on
# 2026-12-16: each of these streams announces itself as "Arab Mix FM".
RELABEL = {
    "https://stream.zeno.fm/" + mount: "Arab Mix FM"
    for mount in ("qb1zvsykm98uv", "z803g250uchvv", "0ms1g2tgr18uv", "cqd6hz68m98uv")
}


def load_curated(path=CURATED_PATH):
    """Reviewed links and backups, applied at deploy without a new crawl."""
    return {row["url"]: {k: row[k] for k in ("website", "fallbacks") if row.get(k)}
            for row in json.loads(Path(path).read_text(encoding="utf-8")) if row.get("url")}


def shape_catalog(stations, registry=None):
    """Clean, de-duplicate and tag rows. Order of first appearance is kept."""
    curated = load_curated()
    out, seen = [], {}
    for source in stations:
        url = clean_stream_url(source.get("url"))
        key = re.sub(r"^https?://", "", url.split("#", 1)[0], flags=re.I)
        row = {**source, **curated.get(url, {}), "url": url}
        if url in RELABEL:
            row["name"] = RELABEL[url]
        language = clean_languages(row.get("language"))
        if language != (row.get("language") or ""):
            row["language"] = language
        held = seen.get(key)
        if held is not None:
            # The same address over HTTP and HTTPS is one station; only the
            # HTTPS form can play inside a secure page.
            if url.startswith("https://") and out[held]["url"].startswith("http://"):
                out[held] = dict(out[held], url=url)
            if not out[held].get("cc") and row.get("cc"):
                out[held]["cc"] = row["cc"]
            continue
        seen[key] = len(out)
        out.append(row)
    return mark_official(out, registry if registry is not None else load_registry())


def playable(station):
    url = str(station.get("url") or "")
    return url.startswith("https://") and "dailymotion.com" not in url


def load_status(data_dir):
    """One letter per probed address, from the two published health reports.

    ``a`` audio bytes seen, ``r`` server answered, ``m`` blocked for our probe,
    ``d`` failed, ``x`` a video page that opens outside the app. An answer from
    a server is reported as ``r`` and never as audio.
    """
    def results(name):
        try:
            found = json.loads((Path(data_dir) / name).read_text(encoding="utf-8")).get("results")
            return found if isinstance(found, dict) else {}
        except (OSError, ValueError, AttributeError):
            return {}
    status = {}
    for url, row in results("stream_checks.json").items():
        if isinstance(row, dict):
            status[url] = "r" if row.get("alive") else "m" if row.get("maybe_alive") else "d"
    for url, row in results("stream_quality.json").items():
        if not isinstance(row, dict):
            continue
        if row.get("status") == "VERIFIED":
            status[url] = "a"
        elif row.get("status") in ("TEMPORARILY_UNAVAILABLE", "BROKEN"):
            # One failed probe from a CI address is weak evidence; keep "try it"
            # when the other report got an answer or this is the first failure.
            repeated = int(row.get("consecutive_failures") or 0) >= 2
            status[url] = "d" if repeated and status.get(url, "d") == "d" else "m"
        elif row.get("evidence") == "hls_manifest":
            status.setdefault(url, "r")
    return status


def _rank(station):
    """Official first; inside each group what plays here comes first."""
    health = {"a": 0, "r": 0, None: 1, "m": 1, "x": 2, "d": 3}
    return (0 if is_official(station) else 1, 0 if playable(station) else 1,
            health.get(station.get("st"), 1))


def country_rows(stations):
    grouped = {}
    for station in stations:
        cc = str(station.get("cc") or "").upper()
        if re.fullmatch(r"[A-Z]{2}", cc) and cc != "IL":
            grouped.setdefault(cc, []).append(station)
    return {cc: sorted(rows, key=_rank) for cc, rows in grouped.items()}


def is_religious(station):
    return bool(RELIGION_RE.search(
        str(station.get("name") or "") + " , " + str(station.get("tags") or "")))


def head_rows(stations, grouped=None):
    """First paint: curated rows plus every country's main official stations."""
    grouped = grouped if grouped is not None else country_rows(stations)
    picked = [s for s in stations[:HEAD_CURATED] if s.get("cc")]
    taken = {s["url"] for s in picked}
    for cc in sorted(grouped):
        names, added = set(), 0
        for station in grouped[cc]:
            if not is_official(station) or not playable(station) or added >= HEAD_PER_COUNTRY:
                break
            key = name_key(station.get("name"))
            if key in names:
                continue
            names.add(key)
            added += 1
            if station["url"] not in taken:
                taken.add(station["url"])
                picked.append(station)
    return picked


def _write(path, payload):
    temporary = path.with_name(path.name + ".tmp")
    try:
        temporary.write_text(
            json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
        temporary.replace(path)
    finally:
        if temporary.exists():
            temporary.unlink()


def write_catalog_shards(stations, data_dir, updated):
    """Write by_country/XX.json, religion.json, the index and the first paint."""
    folder = Path(data_dir) / SHARD_DIR
    folder.mkdir(parents=True, exist_ok=True)
    grouped = country_rows(stations)
    names = set()
    index = []
    for cc in sorted(grouped):
        rows = grouped[cc]
        name = cc.lower() + ".json"
        names.add(name)
        _write(folder / name, {"updated": updated, "cc": cc, "count": len(rows), "stations": rows})
        index.append({"cc": cc, "n": len(rows), "o": sum(1 for s in rows if is_official(s))})
    religious = [s for s in stations if is_religious(s) and playable(s) and s.get("cc") != "IL"]
    names.add(RELIGION_SHARD + ".json")
    _write(folder / (RELIGION_SHARD + ".json"), {
        "updated": updated, "count": len(religious), "stations": religious})
    for stale in folder.glob("*.json"):
        if stale.name not in names:
            stale.unlink()
    head = head_rows(stations, grouped)
    _write(Path(data_dir) / START_FILE, {"updated": updated, "count": len(head), "stations": head})
    _write(Path(data_dir) / INDEX_FILE, {
        "updated": updated, "count": len(stations),
        "official": sum(row["o"] for row in index), "countries": index})
    return index


def build_listener_catalog(data_dir):
    """Derive the listener files from the committed snapshot.

    They are built at deploy time and ignored by Git, so the daily commit does
    not store the catalog twice. Same input and code give the same bytes.
    """
    data_dir = Path(data_dir)
    snapshot = json.loads((data_dir / "stations.json").read_text(encoding="utf-8"))
    stations = shape_catalog(snapshot["stations"])
    status = load_status(data_dir)
    for row in stations:
        for field in ("codec", "bitrate", "tags", "language", "website", "favicon"):
            if not row.get(field):
                row.pop(field, None)
        if "dailymotion.com" in row["url"]:
            row["st"] = "x"
        elif row["url"] in status:
            row["st"] = status[row["url"]]
    return write_catalog_shards(stations, data_dir, snapshot.get("updated") or "")


if __name__ == "__main__":
    built = build_listener_catalog(Path(__file__).resolve().parents[1] / "data")
    print("listener catalog: {} countries, {} official stations".format(
        len(built), sum(row["o"] for row in built)))
