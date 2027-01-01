import json
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import catalog_shape as shape  # noqa: E402
import stream_quality  # noqa: E402


class CatalogShapeTests(unittest.TestCase):
    def test_session_tokens_collapse_to_one_secure_address(self):
        cases = {
            "https://stream-283.surfernetwork.com/abc?zt=x.y.z": "https://stream.zeno.fm/abc",
            "http://stream-36.zeno.fm/abc?zs=x": "https://stream.zeno.fm/abc",
            "http://n0c.radiojar.com/8s5u?rj-ttl=5&amp;rj-tok=A": "https://stream.radiojar.com/8s5u",
            "https://edge.surfernetwork.com/abc": "https://edge.surfernetwork.com/abc",
            "http://n0c.radiojar.com:8000/8s5u": "http://n0c.radiojar.com:8000/8s5u",
            "http://[broken": "http://[broken",
        }
        for raw, expected in cases.items():
            self.assertEqual(shape.clean_stream_url(raw), expected)

    def test_languages_drop_links_and_numbers(self):
        self.assertEqual(shape.clean_languages("arabic, https://x.test/a, 123, d, #english"), "arabic, english")

    def test_http_and_https_twins_become_one_playable_row(self):
        rows = shape.shape_catalog([
            {"name": "A", "url": "http://a.test/live", "cc": ""},
            {"name": "A", "url": "https://a.test/live", "cc": "EG"}], registry={})
        self.assertEqual([(r["url"], r["cc"]) for r in rows], [("https://a.test/live", "EG")])

    def test_registry_compiles_and_every_entry_is_complete(self):
        registry = shape.load_registry()
        self.assertGreater(len(registry), 140)
        self.assertNotIn("IL", registry)
        for entries in registry.values():
            for entry in entries:
                self.assertTrue(entry["broadcaster"])
                self.assertTrue(entry["hosts"] or entry["names"])

    def test_official_match_needs_country_and_rejects_lookalikes(self):
        registry = shape.load_registry()
        def official(name, cc, url="https://relay.test/x"):
            return shape.match_broadcaster({"name": name, "cc": cc, "url": url}, registry) is not None
        self.assertTrue(official("NPO Radio 1", "NL"))
        self.assertTrue(official("Any name", "DK", "https://live-icy.dr.dk/A"))
        self.assertTrue(official("إذاعة صوت العرب", "EG"))
        self.assertFalse(official("NPO Radio 1", "US"))
        self.assertFalse(official("Any name", "DK", "https://evildr.dk/A"))
        self.assertFalse(official("Radio Romanian Dance", "RO"))
        self.assertFalse(official("Nile FM", "EG"))

    def test_reviewed_links_and_names_apply_at_deploy(self):
        nile = "https://audio.nrpstream.com/listen/nile_fm/radio.mp3"
        rows = shape.shape_catalog([
            {"name": "Nile", "url": nile, "cc": "EG"},
            {"name": "Nogoum FM", "url": "https://stream-159.zeno.fm/qb1zvsykm98uv?zt=a.b", "cc": "EG"},
            {"name": "Other", "url": "https://other.test/", "cc": "EG"}], registry={})
        self.assertEqual(rows[0]["fallbacks"], ["https://audio.nrpstream.com/hls/nile_fm/live.m3u8"])
        self.assertEqual(rows[0]["website"], "https://www.nilefm.com/listen-live")
        self.assertEqual(rows[1]["name"], "Arab Mix FM")
        self.assertEqual(rows[2], {"name": "Other", "url": "https://other.test/", "cc": "EG"})

    def test_fallbacks_stay_inside_one_official_station(self):
        rows = shape.shape_catalog([
            {"name": "NPO Radio 1", "url": "https://a.test/1", "cc": "NL"},
            {"name": "NPO Radio 1 AAC 64kbps", "url": "https://b.test/1", "cc": "NL"},
            {"name": "NPO Radio 2", "url": "https://a.test/2", "cc": "NL"},
            {"name": "Private 1", "url": "https://p.test/1", "cc": "NL"},
            {"name": "Private 1", "url": "https://p.test/2", "cc": "NL"}])
        self.assertEqual(rows[0]["fallbacks"], ["https://b.test/1"])
        self.assertEqual(rows[1]["fallbacks"], ["https://a.test/1"])
        self.assertTrue(all("fallbacks" not in r for r in rows[2:]))

    def test_build_orders_officials_first_and_never_calls_an_answer_audio(self):
        stations = [
            {"name": "Private", "url": "https://p.test/", "cc": "NL"},
            {"name": "NPO Radio 2", "url": "https://n2.test/", "cc": "NL"},
            {"name": "NPO Radio 1", "url": "https://n1.test/", "cc": "NL"},
            {"name": "Maspero", "url": "https://www.dailymotion.com/video/x1", "cc": "EG", "tags": "رسمي"},
            {"name": "Hidden", "url": "https://il.test/", "cc": "IL"}]
        stamp = "2027-01-01T09:00:00+00:00"
        checks = {"https://p.test/": {"alive": True, "code":200}, "https://n2.test/": {"alive": False, "code":404},
                  "https://www.dailymotion.com/video/x1": {"alive": True, "code":200}}
        quality = {"https://n1.test/": {"status": "VERIFIED", "browser_compatible":True,
                                       "http_status":200,"evidence":"mpeg_frame","final_url":"https://n1.test/",
                                       "last_checked":stamp,"last_successful_verification":stamp},
                   "https://p.test/": {"status": "TEMPORARILY_UNAVAILABLE", "consecutive_failures": 5,
                                       "last_checked":"2026-12-10T09:00:00+00:00"}}
        with tempfile.TemporaryDirectory() as folder:
            data = Path(folder)
            (data / "stations.json").write_text(json.dumps({"updated": stamp, "stations": stations}))
            (data / "stream_checks.json").write_text(json.dumps({"updated":stamp,"results": checks}))
            (data / "stream_quality.json").write_text(json.dumps({"results": quality}))
            (data / "by_country").mkdir()
            (data / "by_country/zz.json").write_text("{}")
            shape.build_listener_catalog(data)
            first = {p.name: p.read_bytes() for p in data.rglob("*.json")}
            shape.build_listener_catalog(data)
            self.assertEqual(first, {p.name: p.read_bytes() for p in data.rglob("*.json")})
            rows = json.loads((data / "by_country/nl.json").read_text())["stations"]
            self.assertEqual([(r["name"], r["st"]) for r in rows],
                             [("NPO Radio 1", "a"), ("Private", "r"), ("NPO Radio 2", "d")])
            self.assertEqual(json.loads((data / "by_country/eg.json").read_text())["stations"][0]["st"], "x")
            self.assertFalse((data / "by_country/zz.json").exists())
            self.assertFalse((data / "by_country/il.json").exists())
            index = json.loads((data / "countries_index.json").read_text())
            self.assertEqual(index["countries"], [{"cc": "EG", "n": 1, "o": 1}, {"cc": "NL", "n": 3, "o": 2}])

    def test_http_403_is_not_confirmed_and_old_audio_cannot_override_new_failure(self):
        from health_evidence import derive_evidence
        old = "2026-12-15T00:00:00+00:00"
        recent = "2027-01-01T00:00:00+00:00"
        checks = {"updated":recent,"results":{"https://a.test/live":{"alive":True,"code":403},
                  "https://b.test/live":{"alive":False,"code":404}}}
        quality = {"results":{"https://b.test/live":{"status":"VERIFIED","browser_compatible":True,
                 "http_status":200,"evidence":"mpeg_frame","final_url":"https://b.test/live",
                 "last_checked":old,"last_successful_verification":old}}}
        records=derive_evidence(checks,quality)
        self.assertEqual(records["https://a.test/live"]["st"],"m")
        self.assertEqual(records["https://b.test/live"]["st"],"d")
        self.assertEqual(records["https://b.test/live"]["st_audio_at"],old)

    def test_real_snapshot_first_paint_is_small_and_covers_the_world(self):
        snapshot = json.loads((ROOT / "data/stations.json").read_text(encoding="utf-8"))
        rows = shape.shape_catalog(snapshot["stations"])
        head = shape.head_rows(rows)
        self.assertLess(len(head), 800)
        self.assertGreater(len({r["cc"] for r in rows if shape.is_official(r)}), 100)
        self.assertEqual(len({r["url"] for r in rows}), len(rows))

    def test_daily_audio_checks_favour_priority_rows_oldest_first(self):
        rows = [{"url": "https://h{}.test/".format(i), "cc": "US"} for i in range(20)]
        rows += [{"url": "https://o{}.test/".format(i), "cc": "EG", "official": True} for i in range(9)]
        previous = {"https://o{}.test/".format(i): {"last_checked": "2026-12-0" + str(i + 1)} for i in range(9)}
        picked = stream_quality.select_incremental(
            rows, previous, "2026-12-16T00:00:00+00:00", 10, shape.is_official)
        self.assertEqual(len(picked), 10)
        self.assertEqual([r["url"] for r in picked[:6]], ["https://o{}.test/".format(i) for i in range(6)])


if __name__ == "__main__":
    unittest.main()
