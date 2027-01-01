"""Regression tests for safe observable stream quality and catalog preservation."""
import importlib.util
import json
import tempfile
import unittest
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load_module(name, path):
    spec = importlib.util.spec_from_file_location(name, ROOT / path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


health = load_module("radio_stream_quality", "scripts/stream_quality.py")
crawler = load_module("radio_crawler_guard", "scripts/update_data.py")


def public_dns(host, port, type=None):
    return [(None, None, None, None, ("93.184.216.34", int(port)))]


class FakeResponse:
    def __init__(self, content=b"ID3\x04\x00\x00", content_type="audio/mpeg",
                 url="https://radio.example.test/live.mp3", status=200):
        self.content = content
        self.headers = {"Content-Type": content_type}
        self.url = url
        self.status = status
        self.read_bytes = None

    def getcode(self):
        return self.status

    def geturl(self):
        return self.url

    def read(self, n=-1):
        self.read_bytes = n
        return self.content[:n]

    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


class FakeOpener:
    def __init__(self, *responses):
        self.responses = list(responses)
        self.calls = []

    def open(self, req, timeout=0):
        self.calls.append((req.full_url, timeout))
        reply = self.responses.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return reply


class StreamSafetyTests(unittest.TestCase):
    def test_private_dns_and_local_hosts_are_rejected(self):
        for url in ("http://127.0.0.1/", "http://169.254.169.254/",
                    "http://192.168.1.2/", "http://[::1]/",
                    "http://localhost/", "file:///etc/passwd",
                    "http://user:pass@example.test/private"):
            with self.subTest(url=url), self.assertRaises(ValueError):
                health.public_stream_url(url, public_dns)

    def test_public_https_host_permitted(self):
        self.assertEqual(
            health.public_stream_url("https://radio.example.test:8443/live", public_dns),
            "https://radio.example.test:8443/live",
        )

    def test_redirect_blocks_private_target_and_downgrade(self):
        handler = health.SafeStreamRedirect(public_dns)
        request = urllib.request.Request("https://radio.example.test/start")
        with self.assertRaises(ValueError):
            handler.redirect_request(request, None, 302, "", {},
                                     "http://127.0.0.1/admin")
        handler = health.SafeStreamRedirect(public_dns)
        with self.assertRaises(ValueError):
            handler.redirect_request(request, None, 302, "", {},
                                     "http://radio.example.test/live")

    def test_redirect_budget_bounded(self):
        handler = health.SafeStreamRedirect(public_dns)
        request = urllib.request.Request("https://radio.example.test/start")
        for _ in range(3):
            next_req = handler.redirect_request(
                request, None, 302, "", {},
                "https://radio.example.test/live")
            self.assertIsNotNone(next_req)
        with self.assertRaises(ValueError):
            handler.redirect_request(request, None, 302, "", {},
                                     "https://radio.example.test/live")


class StreamEvidenceTests(unittest.TestCase):
    URL = "https://radio.example.test/live.mp3"

    def probe(self, *replies, previous=None):
        return health.probe_stream(self.URL, previous, opener=FakeOpener(*replies),
                                   resolver=public_dns,
                                   now_iso="2026-11-19T17:35:19+00:00")

    def test_audio_mp3_bytes_verified_not_just_mime(self):
        response = FakeResponse()
        result = self.probe(response)
        self.assertEqual(result["status"], "VERIFIED")
        self.assertEqual(result["codec"], "MP3")
        self.assertTrue(result["browser_compatible"])
        self.assertEqual(response.read_bytes, health.SAMPLE_BYTES)
        self.assertEqual(result["consecutive_failures"], 0)

    def test_audio_aac_and_ogg_bytes_detected(self):
        aac = self.probe(FakeResponse(b"\xff\xf1\x50\x80", "audio/aac"))
        ogg = self.probe(FakeResponse(b"OggS" + b"\x00" * 32, "audio/ogg"))
        self.assertEqual(aac["codec"], "AAC")
        self.assertEqual(aac["status"], "VERIFIED")
        self.assertEqual(ogg["codec"], "OGG")
        self.assertEqual(ogg["status"], "DEGRADED")

    def test_html_and_empty_200_not_verified(self):
        for data, mime in [(b"<html>ok</html>", "audio/mpeg"),
                           (b"", "audio/mpeg"),
                           (b"<html>ok</html>", "text/html")]:
            with self.subTest(data=data, mime=mime):
                result = self.probe(FakeResponse(data, mime))
                self.assertEqual(result["status"], "UNVERIFIED")
                self.assertEqual(result["evidence"], "no_audio_signature")

    def test_hls_manifest_only_not_called_verified_playable(self):
        hls = b"#EXTM3U\n#EXT-X-TARGETDURATION:4\n#EXTINF:4,\nchunk0.ts\n"
        result = self.probe(FakeResponse(
            hls, "application/vnd.apple.mpegurl",
            "https://radio.example.test/stream.m3u8"))
        self.assertEqual(result["status"], "DEGRADED")
        self.assertEqual(result["evidence"], "hls_manifest")
        self.assertIsNone(result["browser_compatible"])

    def test_playlist_resolves_one_safe_hop(self):
        opener = FakeOpener(
            FakeResponse(b"#EXTM3U\nhttps://radio.example.test/real.mp3\n",
                         "audio/x-mpegurl", "https://radio.example.test/list.m3u"),
            FakeResponse(b"ID3\x04\x00", "audio/mpeg",
                         "https://radio.example.test/real.mp3"))
        result = health.probe_stream(
            "https://radio.example.test/list.m3u",
            opener=opener, resolver=public_dns,
            now_iso="2026-11-19T17:35:19+00:00")
        self.assertEqual(result["status"], "VERIFIED")
        self.assertEqual(result["playlist_url"], "https://radio.example.test/list.m3u")
        self.assertEqual(len(opener.calls), 2)

    def test_not_found_requires_three_independent_failures(self):
        error = lambda: urllib.error.HTTPError(self.URL, 404, "Not Found", {}, None)
        first = self.probe(error())
        second = self.probe(error(), previous=first)
        third = self.probe(error(), previous=second)
        self.assertEqual(first["status"], "TEMPORARILY_UNAVAILABLE")
        self.assertEqual(second["status"], "TEMPORARILY_UNAVAILABLE")
        self.assertEqual(third["status"], "BROKEN")

    def test_icy_bad_status_line_isolated_as_unverified_failure(self):
        from http.client import BadStatusLine
        result = self.probe(BadStatusLine("ICY 200 OK"))
        self.assertEqual(result["status"], "TEMPORARILY_UNAVAILABLE")
        self.assertEqual(result["evidence"], "BadStatusLine")
        self.assertFalse(result.get("last_successful_verification"))

    def test_access_denied_does_not_prove_broken(self):
        error = urllib.error.HTTPError(self.URL, 403, "Forbidden", {}, None)
        result = self.probe(error)
        self.assertEqual(result["status"], "UNVERIFIED")
        self.assertNotEqual(result["status"], "VERIFIED")


class IntegrityTests(unittest.TestCase):
    def test_large_catalog_drop_is_quarantined(self):
        previous = [{}] * 20000
        fresh = [{"url": "https://radio.example.test/" + str(i), "cc": "EG"}
                 for i in range(15000)]
        with self.assertRaisesRegex(RuntimeError, "quarantine"):
            crawler.guard_catalog_snapshot(fresh, previous)

    def test_valid_station_count_passes_and_duplicate_rejected(self):
        stations = [{"url": "https://radio.example.test/" + str(i), "cc": "EG"}
                    for i in range(10000)]
        crawler.guard_catalog_snapshot(stations, [])
        stations[1] = dict(stations[0])
        with self.assertRaisesRegex(RuntimeError, "duplicated"):
            crawler.guard_catalog_snapshot(stations, [])

    def test_incremental_sample_is_unique_and_excludes_IL(self):
        rows = [{"url": "https://radio.example.test/" + str(i), "cc": "EG"}
                for i in range(100)]
        rows += [dict(rows[1]), {"url": "https://radio.example.test/il", "cc": "IL"}]
        selected = health.select_incremental(rows, {}, "2026-11-19T17:35:19+00:00", 12)
        self.assertEqual(len(selected), 12)
        self.assertEqual(len({x["url"] for x in selected}), 12)
        self.assertTrue(all(x["cc"] != "IL" for x in selected))

    def test_world_sample_reaches_other_countries_and_curated_https_fallbacks(self):
        rows = [{"url": f"https://eg.example.test/{i}", "cc": "EG"}
                for i in range(140)]
        rows += [
            {"url": "https://fr.example.test/live", "cc": "FR",
             "fallbacks": ["https://backup.example.test/fr",
                           "http://backup.example.test/insecure"]},
            {"url": "https://jp.example.test/live", "cc": "JP"},
            {"url": "https://il.example.test/live", "cc": "IL",
             "fallbacks": ["https://backup.example.test/excluded"]},
        ]
        selected = health.select_incremental(rows, {}, "2026-12-02T00:00:00+00:00", 8)
        urls = {row["url"] for row in selected}
        self.assertEqual(len(urls), 8)
        self.assertEqual({row["cc"] for row in selected}, {"EG", "FR", "JP"})
        self.assertIn("https://backup.example.test/fr", urls)
        self.assertNotIn("http://backup.example.test/insecure", urls)
        self.assertNotIn("https://backup.example.test/excluded", urls)

    def test_shared_primary_and_fallback_keeps_both_roles_with_one_probe(self):
        alternate = "https://backup.example.test/live"
        stations = [
            {"url": "https://primary.example.test/live", "cc": "DE",
             "fallbacks": [alternate]},
            {"url": alternate, "cc": "DE"},
        ]
        probed = []

        def fake_probe(url, previous, official, now_iso):
            probed.append(url)
            return {"status": "VERIFIED", "last_checked": now_iso}

        with tempfile.TemporaryDirectory() as folder:
            report = health.update_quality_report(
                stations, Path(folder) / "quality.json",
                "2026-12-02T00:00:00+00:00", limit=8, probe=fake_probe)
        self.assertEqual(probed.count(alternate), 1)
        self.assertEqual(report["ever_checked"], 2)
        self.assertEqual(report["checked_fallback_links"], 1)
        self.assertEqual(report["fallback_status_counts"], {"VERIFIED": 1})

    def test_failed_probe_exponential_daily_backoff(self):
        date = "2026-11-19T00:00:00+00:00"
        for failures, last_checked, due in (
            (1, "2026-11-18T00:00:00+00:00", True),
            (2, "2026-11-18T00:00:00+00:00", False),
            (2, "2026-11-17T00:00:00+00:00", True),
            (3, "2026-11-16T00:00:00+00:00", False),
            (3, "2026-11-15T00:00:00+00:00", True),
        ):
            self.assertEqual(health.retry_due({
                "consecutive_failures": failures,
                "last_checked": last_checked,
            }, date), due)

    def test_quality_report_records_only_sample_not_false_global_success(self):
        stations = [{"url": "https://radio.example.test/" + str(i), "cc": "EG"}
                    for i in range(30)]
        immutable = json.dumps(stations)

        def fake_probe(url, previous, official, now_iso):
            return {"status": "VERIFIED", "last_checked": now_iso,
                    "consecutive_failures": 0}

        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "quality.json"
            report = health.update_quality_report(
                stations, path, "2026-11-19T17:35:19+00:00",
                limit=6, probe=fake_probe)
            self.assertEqual(report["checked_this_run"], 6)
            self.assertEqual(report["status_counts"]["VERIFIED"], 6)
            self.assertEqual(report["not_checked"], 24)
            self.assertEqual(json.dumps(stations), immutable)


class CatalogCoverageAuditTests(unittest.TestCase):
    def test_read_only_full_catalog_baseline_and_invariants(self):
        audit = load_module("radio_catalog_audit", "scripts/catalog_audit.py")
        path = ROOT / "data" / "stations.json"
        with path.open(encoding="utf-8") as handle:
            payload = json.load(handle)
        rows = payload["stations"]
        report = audit.audit_catalog(rows)
        self.assertEqual(report["total"], len(rows))
        # Pre-existing count drift is itself an audited finding. This test
        # observes it rather than silently redefining the baseline.
        self.assertGreater(report["total"], 10000)
        self.assertEqual(report["country_counts"].get("IL", 0), 0)
        self.assertEqual(sum(report["country_counts"].values()), report["total"])
        # Print grounded live artifact metrics to the CI logs.
        compact = {key: report[key] for key in (
            "total", "countries", "languages", "missing_country",
            "missing_language", "missing_logo_field", "missing_name",
            "http_only", "invalid_url", "duplicate_stream_urls",
            "potential_same_country_name_groups_not_merged")}
        compact["top_countries"] = dict(list(report["country_counts"].items())[:20])
        compact["top_languages"] = dict(list(report["language_counts"].items())[:20])
        print("GLOBAL RADIO BASELINE:", json.dumps(compact, ensure_ascii=False))

    def test_fallback_publishes_synced_counts_head_and_delta(self):
        from unittest import mock
        stations = [{"name": "Radio " + str(i),
                     "url": "https://station.example.test/" + str(i), "cc": "EG"}
                    for i in range(4)]
        with tempfile.TemporaryDirectory() as folder:
            with mock.patch.object(crawler, "DATA_DIR", Path(folder)):
                with mock.patch.object(crawler, "guard_catalog_snapshot"):
                    crawler.publish_station_catalog(
                        {"updated": "2026-11-19T00:00:00Z",
                         "source": "fallback snapshot", "count": 1,
                         "stations": stations},
                        [], "2026-11-19T17:35:19Z"
                    )
                full = json.loads((Path(folder) / "stations.json").read_text())
                head = json.loads((Path(folder) / "stations_head.json").read_text())
                manifest = json.loads((Path(folder) / "stations.manifest.json").read_text())
                delta = json.loads((Path(folder) / "stations_delta/1.json").read_text())
                self.assertEqual(full["count"], 4)
                self.assertEqual(head["count"], 4)
                self.assertEqual(manifest["count"], 4)
                self.assertEqual(len(delta["added"]), 4)

    def test_same_name_different_stream_is_only_review_candidate(self):
        audit = load_module("radio_catalog_audit_names", "scripts/catalog_audit.py")
        rows = [
            {"name": "Radio X", "cc": "EG",
             "url": "https://radio.example.test/live1", "language": "arabic"},
            {"name": "RADIO X", "cc": "EG",
             "url": "https://radio.example.test/live2", "language": "arabic"},
        ]
        report = audit.audit_catalog(rows)
        self.assertEqual(report["duplicate_stream_urls"], 0)
        self.assertEqual(report["potential_same_country_name_groups_not_merged"], 1)
        self.assertEqual(report["total"], 2)

    def test_atomic_write_keeps_old_snapshot_when_replace_fails(self):
        from unittest import mock
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "stations.json"
            path.write_text('{"count": 123}', encoding="utf-8")
            with mock.patch.object(Path, "replace", side_effect=OSError("disk error")):
                with self.assertRaises(OSError):
                    crawler.write_json(path, {"count": 456})
            self.assertEqual(path.read_text(encoding="utf-8"), '{"count": 123}')
            self.assertFalse((Path(folder) / "stations.json.tmp").exists())


if __name__ == "__main__":
    unittest.main()
