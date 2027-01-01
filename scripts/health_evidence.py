"""Pure station-health labels. No network requests and no audio retrieval."""
from datetime import datetime, timezone

AUDIO_SIGNATURES = frozenset(("ogg_header", "mpeg_frame", "adts_frame", "wave_header",
                              "flac_header", "audio_mp4_header"))


def timestamp(value):
    try:
        d = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return d.astimezone(timezone.utc) if d.tzinfo is not None else None
    except (ValueError, TypeError, OverflowError):
        return None


def probe_code(row):
    """HTTP liveness is not playback. A blocked client never means alive."""
    if not isinstance(row, dict):
        return None
    code = row.get("code")
    if row.get("alive") is True and type(code) is int and 200 <= code < 300:
        return "r"
    if code in (404, 410) and row.get("alive") is False:
        return "d"
    # Auth/geo blocks, timeouts, overrides, malformed and ambiguous reports.
    return "m" if row else None


def audio_observation(row):
    """Accept only a recorded audio signature and explicit valid successful date."""
    if not isinstance(row, dict):
        return None
    at = row.get("last_successful_verification")
    if (row.get("status") == "VERIFIED" and row.get("browser_compatible") is True
            and row.get("evidence") in AUDIO_SIGNATURES
            and type(row.get("http_status")) is int and 200 <= row["http_status"] < 300
            and str(row.get("final_url", "")).startswith("https://")
            and timestamp(at) and timestamp(at) == timestamp(row.get("last_checked"))):
        return at
    return None


def derive_evidence(checks, quality):
    """Merge exact URL evidence, preferring newer observations; retain date of older audio signature."""
    outcomes = {}
    checked_at = checks.get("updated")
    raw = checks.get("results") or {}
    for url, row in raw.items():
        code = probe_code(row)
        if code:
            outcomes[url] = {"st": code, **({"st_at": checked_at} if timestamp(checked_at) else {})}
    for url, row in (quality.get("results") or {}).items():
        if not isinstance(row, dict):
            continue
        at = row.get("last_checked")
        qtime = timestamp(at)
        signature = audio_observation(row)
        prev = outcomes.get(url, {})
        ptime = timestamp(prev.get("st_at"))
        history_at = signature or (row.get("last_successful_verification")
                                    if timestamp(row.get("last_successful_verification")) else None)
        # A historical timestamp from a subsequently failed/unknown probe isn't
        # an assertion of current playability; retain it only as dated history.
        if history_at:
            prev["st_audio_at"] = history_at
        if qtime and (ptime is None or qtime >= ptime):
            code = ("a" if signature else
                    "d" if row.get("status") == "BROKEN" and row.get("http_status") in (404, 410) else
                    "r" if row.get("evidence") == "hls_manifest" and type(row.get("http_status")) is int
                    and 200 <= row["http_status"] < 300 else "m")
            prev.update(st=code, st_at=at)
        if "st" in prev:
            outcomes[url] = prev
    return outcomes
