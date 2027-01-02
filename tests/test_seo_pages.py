"""SEO regression tests for the generated directory pages, sitemap,
catalog stats, availability labels and the flag-gated English pilot.

Complements tests/test_country_pages.py (which keeps its own historical
coverage). Everything here exercises scripts/update_data.py in a temp
directory with realistic fixtures — no network access.
"""

import importlib.util
import json
import os
import re
import tempfile
import unittest
import unittest.mock
from pathlib import Path

SPEC = importlib.util.spec_from_file_location(
    "radio_atlas_seo",
    Path(__file__).resolve().parents[1] / "scripts" / "update_data.py",
)
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

LD_RE = re.compile(
    r'<script type="application/ld\+json">(.*?)</script>', re.DOTALL
)


def snapshot(stations, updated="2026-12-12T00:00:00Z"):
    return {"updated": updated, "count": len(stations), "stations": stations}


def station(name, url, cc="EG", tags="", language=""):
    return {
        "name": name, "url": url, "cc": cc, "tags": tags,
        "language": language, "codec": "MP3", "bitrate": 0,
    }


def ld_payloads(page):
    out = []
    for raw in LD_RE.findall(page):
        out.append(json.loads(raw))  # must parse: validity gate
    return out


class FocusListeningPagesTests(unittest.TestCase):
    def test_only_reviewed_exact_identity_can_get_play_link(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = root / "stations.json"
            specs = MODULE.FOCUS_STATIONS
            quran, radio, nogoum = specs
            data.write_text(json.dumps(snapshot([
                station(quran["name"], quran["stream"]),
                station(radio["name"], "https://wrong-source.example/live"),
                station(nogoum["name"], nogoum["stream"], cc="US"),
            ])), encoding="utf-8")
            MODULE.generate_focus_station_pages(data, root)
            text = (root / "stations/quran-cairo.html").read_text()
            self.assertIn("#play=", text)
            self.assertIn(quran["official"], text)
            self.assertIn("التشغيل الفعلي غير مؤكد", text)
            for name in ("radio-9090", "nogoum-fm"):
                missing = (root / ("stations/" + name + ".html")).read_text()
                self.assertNotIn("#play=", missing)
                self.assertIn("لم نجد الرابط المعتمد", missing)
            self.assertEqual(len(MODULE._focus_sitemap_paths(root)), 3)
            self.assertEqual(ld_payloads(text)[0]["@type"], "WebPage")
            self.assertIn("دليل مستقل", text)

    def test_pinned_station_pages_dont_claim_403_as_audio_success(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            data = root / "stations.json"
            d = MODULE.FOCUS_STATIONS[2]
            data.write_text(json.dumps(snapshot([station(d["name"], d["stream"])])), encoding="utf-8")
            (root / "stream_checks.json").write_text(json.dumps({
                "updated":"2027-01-01T00:00:00Z", "results":{d["stream"]:{"alive":True,"code":403}}
            }), encoding="utf-8")
            MODULE.generate_focus_station_pages(data, root)
            text = (root / "stations/nogoum-fm.html").read_text()
            self.assertIn("رفض المصدر الفحص الآلي", text)
            self.assertNotIn("استجاب المصدر لفحص آلي", text)


class LanguageAliasNormalizationTests(unittest.TestCase):
    def test_synonyms_fold_to_one_canonical_slug(self):
        cases = {
            "Romana": "romanian", "Romania": "romanian",
            "Romanian": "romanian", "românä": "romanian",
            "Portugues Brasil": "portuguese",
            "Portugues do Brasil": "portuguese",
            "Brazilian Portuguese": "portuguese",
            "brazilian-portuguese": "portuguese",
            "Deutsch": "german", "Nederlands": "dutch",
            "Castellano": "spanish", "Español": "spanish",
            "Castellano Español": "spanish", "Castellano. Español": "spanish",
            "castellano-espanol": "spanish", "Español Latino": "spanish",
            "Farsi": "persian", "Dari": "persian", "فارسی": "persian",
            "Berber": "amazigh", "Tamazight": "amazigh",
            "British English": "english", "American English": "english",
            "中文（繁体）": "chinese", "العربية": "arabic",
        }
        for raw, slug in cases.items():
            self.assertEqual(MODULE._language_slug(raw), slug, raw)

    def test_brazilian_portuguese_consolidates_into_portuguese(self):
        self.assertEqual(MODULE._language_slug("Portugues"), "portuguese")
        self.assertEqual(
            MODULE._language_slug("Portugues Brasil"),
            MODULE._language_slug("Portugues"),
        )
        self.assertEqual(
            MODULE._language_slug("brazilian-portuguese"),
            "portuguese",
        )

    def test_junk_language_names_get_no_page(self):
        for raw in ("", "unknown", "various", "mixed", "-", "n/a", "1234"):
            self.assertEqual(MODULE._language_slug(raw), "", raw)

    def test_every_alias_canonical_slug_has_an_arabic_label(self):
        for slug in set(MODULE.LANGUAGE_SEO_ALIASES.values()):
            self.assertIn(
                slug, MODULE.LANGUAGE_TITLES_AR,
                "canonical slug %r must have an Arabic title" % slug,
            )


class StationIdentityAndDedupTests(unittest.TestCase):
    def test_synonym_tags_yield_one_bucket_entry(self):
        s = station(
            "Once Only", "https://dup-tag.test/live",
            tags="Top 40,top40,Hits", language="Romana",
        )
        by_genre, by_lang = MODULE._genre_language_groups([s])
        self.assertEqual(len(by_genre["top40"]), 1)
        self.assertEqual(len(by_lang["romanian"]), 1)

    def test_same_url_station_appears_once_per_bucket(self):
        first = station("First Name", "https://same.test/live", tags="news")
        second = station("Second Name", "https://same.test/live", tags="news")
        by_genre, _ = MODULE._genre_language_groups([first, second])
        entries = list(by_genre["news"].values())
        self.assertEqual(len(entries), 1)
        # catalog order wins: the first (curated) record is kept
        self.assertEqual(entries[0]["name"], "First Name")

    def test_similar_names_are_not_merged(self):
        a = station("Radio Nile", "https://a.test/live", tags="news")
        b = station("Radio Nile FM", "https://b.test/live", tags="news")
        by_genre, _ = MODULE._genre_language_groups([a, b])
        self.assertEqual(len(by_genre["news"]), 2)

    def test_il_stations_excluded_from_groups(self):
        s = station("ILX", "https://ilx.test/live", cc="IL", tags="news")
        by_genre, by_lang = MODULE._genre_language_groups([s])
        self.assertEqual(by_genre, {})
        self.assertEqual(by_lang, {})

    def test_credential_urls_rejected_by_identity_key(self):
        self.assertEqual(MODULE.station_url_key(
            "https://user:pass@stream.example/live"), "")
        self.assertEqual(MODULE.station_url_key(
            "https://stream.example/live?u=me&p=secret"), "https://stream.example/live?u=me&p=secret")


class SeoDirectoryGenerationTests(unittest.TestCase):
    """End-to-end genre/language generation over a realistic snapshot."""

    def _build_snapshot(self, root):
        stations = []
        for i in range(39):
            stations.append(station(
                "أخبار %d" % i, "https://n%d.test/live" % i,
                tags="news,iprd", language="Romana"))
        for i in range(45):
            stations.append(station(
                "توب %d" % i, "https://t%d.test/live" % i,
                tags="Top 40,top40", language="Romanian"))
        for i in range(20):
            stations.append(station(
                "جاز %d" % i, "https://j%d.test/live" % i,
                tags="jazz", language="Castellano,Romana"))
        # duplicate station identity inside the news genre
        stations.append(station("Dup A", "https://dup.test/live", tags="news"))
        stations.append(station("Dup B", "https://dup.test/live", tags="news"))
        stations.append(station(
            "ILX", "https://ilx.test/live", cc="IL", tags="news"))
        path = root / "stations.json"
        path.write_text(json.dumps(snapshot(stations)), encoding="utf-8")
        checks = {
            "updated": "2026-12-11T00:00:00Z", "checked": 2, "alive": 1,
            "results": {
                "https://n3.test/live": {"alive": True, "code": 200},
                "https://n4.test/live": {"alive": False, "code": 404},
            },
        }
        (root / "stream_checks.json").write_text(
            json.dumps(checks), encoding="utf-8")
        return path

    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.root = Path(self._tmp.name)
        self.snap = self._build_snapshot(self.root)

    def tearDown(self):
        self._tmp.cleanup()

    def _run(self):
        MODULE.generate_country_pages(self.snap, out_root=str(self.root))
        MODULE.generate_genre_language_pages(self.snap, out_root=str(self.root))

    def test_alias_pages_consolidate_onto_one_canonical_page(self):
        self._run()
        self.assertTrue((self.root / "languages" / "romanian.html").exists())

    def test_legacy_alias_slug_gets_noindex_redirect_stub(self):
        self._run()
        stub = self.root / "languages" / "romana.html"
        self.assertTrue(stub.exists())
        html_text = stub.read_text(encoding="utf-8")
        self.assertIn('content="noindex, follow"', html_text)
        self.assertIn(
            '<meta http-equiv="refresh" content="0; url='
            + MODULE.SITE_URL + 'languages/romanian.html">', html_text)
        # the stub must never be presented as an indexable duplicate
        sitemap = (self.root / "sitemap.xml").read_text(encoding="utf-8")
        self.assertNotIn("languages/romana.html", sitemap)

    def test_genre_and_language_pages_exist_only_above_minimum(self):
        self._run()
        self.assertTrue((self.root / "genres" / "news.html").exists())
        self.assertTrue((self.root / "genres" / "top40.html").exists())
        self.assertFalse((self.root / "genres" / "jazz.html").exists())
        self.assertFalse((self.root / "languages" / "spanish.html").exists())

    def test_duplicate_station_identity_appears_once(self):
        self._run()
        news = (self.root / "genres" / "news.html").read_text(encoding="utf-8")
        # the visible list must show the deduped identity exactly once
        self.assertEqual(news.count('<span class="nm">Dup A</span>'), 1)
        self.assertNotIn("Dup B", news)
        self.assertNotIn("ILX", news)

    def test_availability_labels_and_legend_render(self):
        self._run()
        news = (self.root / "genres" / "news.html").read_text(encoding="utf-8")
        self.assertIn('class="avail avail-alive"', news)   # n3 checked alive
        self.assertIn('class="avail avail-dead"', news)    # n4 checked dead
        self.assertIn('class="avail avail-unknown"', news) # never checked
        self.assertIn("لا يضمن التشغيل", news)             # honest legend

    def test_json_ld_matches_visible_content_and_is_safe(self):
        self._run()
        news = (self.root / "genres" / "news.html").read_text(encoding="utf-8")
        payloads = ld_payloads(news)
        self.assertTrue(payloads)
        graph = None
        for payload in payloads:
            if "@graph" in payload:
                graph = payload["@graph"]
        self.assertIsNotNone(graph)
        types = {node["@type"] for node in graph}
        self.assertIn("BreadcrumbList", types)
        self.assertIn("ItemList", types)
        item_list = next(n for n in graph if n["@type"] == "ItemList")
        positions = [e["position"] for e in item_list["itemListElement"]]
        self.assertEqual(positions, list(range(1, len(positions) + 1)))
        names = [e["name"] for e in item_list["itemListElement"]]
        self.assertIn("أخبار 5", names)
        # no raw '<' may survive inside any JSON-LD block
        for raw in LD_RE.findall(news):
            self.assertNotIn("<", raw.replace("\\u003c", ""))

    def test_escaping_of_hostile_station_metadata(self):
        hostile = [station(
            '<script>alert(1)</script>" onmouseover="x',
            'https://h.test/live" data-x="', tags="news",
            language='<b>romanian</b>')]
        hostile += [station("F%d" % i, "https://f%d.test/live" % i, tags="news")
                    for i in range(105)]
        path = self.root / "hostile.json"
        path.write_text(json.dumps(snapshot(hostile)), encoding="utf-8")
        MODULE.generate_genre_language_pages(path, out_root=str(self.root))
        page = (self.root / "genres" / "news.html").read_text(encoding="utf-8")
        self.assertNotIn("<script>alert(1)</script>", page)
        self.assertNotIn('onmouseover="x"', page)
        self.assertNotIn('onload="', page)
        # the raw script blocks on the page must keep '<' escaped
        for raw in LD_RE.findall(page):
            self.assertNotIn("<script>", raw)

    def test_unique_titles_descriptions_and_correct_canonicals(self):
        self._run()
        pages = sorted(self.root.glob("genres/*.html")) + \
            sorted(self.root.glob("languages/*.html")) + \
            sorted(self.root.glob("countries/*.html"))
        titles, descriptions = set(), set()
        for page in pages:
            html_text = page.read_text(encoding="utf-8")
            title = re.search(r"<title>(.*?)</title>", html_text).group(1)
            desc = re.search(
                r'<meta name="description" content="(.*?)">',
                html_text).group(1)
            self.assertTrue(title and title not in titles, page.name)
            self.assertTrue(desc and desc not in descriptions, page.name)
            titles.add(title)
            descriptions.add(desc)
            canonical = re.search(
                r'<link rel="canonical" href="(.*?)"', html_text).group(1)
            self.assertTrue(
                canonical.startswith(MODULE.SITE_URL), canonical)
            if page.name == "index.html":
                self.assertTrue(canonical.endswith("/"), canonical)
            elif "noindex" in html_text:
                # redirect stub: canonical points at the target page
                pass
            else:
                self.assertIn(page.name, canonical)

    def test_existing_indexable_page_can_be_retained_as_dated_archive(self):
        from tempfile import TemporaryDirectory
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            page = root / "countries/dj.html"
            page.parent.mkdir()
            canonical = MODULE.SITE_URL + "countries/dj.html"
            page.write_text(
                '<html><head><title>راديو جيبوتي مباشر</title>'
                f'<link rel="canonical" href="{canonical}">'
                '<meta name="description" content="live">'
                '<script type="application/ld+json">{"@type":"ItemList"}</script></head>'
                '<header class="hero"><h1>Radio</h1></header><main><ol class="stations">'
                '<li>Previous station</li></ol><p class="upd">2026-12-25</p></main></html>',
                encoding="utf-8")
            MODULE.write_sitemap(root, [MODULE.SITE_URL, canonical])
            previous = MODULE._previous_seo_pages(root)
            page.unlink()
            MODULE.write_sitemap(root, [MODULE.SITE_URL])
            MODULE._retain_missing_seo_pages(root, previous)
            archived = page.read_text()
            self.assertIn('data-radio-archive="true"', archived)
            self.assertIn("2026-12-25", archived)
            self.assertIn("Previous station", archived)
            self.assertNotIn('application/ld+json', archived)
            self.assertIn(canonical, MODULE._sitemap_locs(root))

    def test_sitemap_rebuild_prunes_stale_and_keeps_unique(self):
        stale = MODULE.SITE_URL
        (self.root / "sitemap.xml").write_text(
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            "<url><loc>" + stale + "</loc></url>\n"
            "<url><loc>" + stale + "countries/eg.html</loc></url>\n"
            "<url><loc>" + stale + "genres/jazz.html</loc></url>\n"
            "<url><loc>" + stale + "languages/romana.html</loc></url>\n"
            "<url><loc>" + stale + "en/countries/us.html</loc></url>\n"
            "</urlset>", encoding="utf-8")
        self._run()
        sitemap = (self.root / "sitemap.xml").read_text(encoding="utf-8")
        locs = re.findall(r"<loc>(.*?)</loc>", sitemap)
        self.assertEqual(len(locs), len(set(locs)))
        self.assertIn(stale, locs)
        self.assertIn(stale + "countries/eg.html", locs)
        self.assertIn(stale + "genres/news.html", locs)
        self.assertIn(stale + "languages/romanian.html", locs)
        self.assertNotIn(stale + "genres/jazz.html", locs)
        self.assertNotIn(stale + "languages/romana.html", locs)
        self.assertNotIn(stale + "languages/spanish.html", locs)
        self.assertNotIn(stale + "en/countries/us.html", locs)

    def test_stale_generated_pages_are_pruned_from_disk(self):
        (self.root / "genres").mkdir(parents=True, exist_ok=True)
        (self.root / "genres" / "jazz.html").write_text(
            "<html>stale</html>", encoding="utf-8")
        (self.root / "languages").mkdir(parents=True, exist_ok=True)
        # a legacy alias slug is NOT stale anymore: SEO-1 replaces it with a
        # noindex redirect stub onto the canonical page
        (self.root / "languages" / "romana.html").write_text(
            "<html>stale</html>", encoding="utf-8")
        # a truly dead slug goes away
        (self.root / "languages" / "dead-slug.html").write_text(
            "<html>stale</html>", encoding="utf-8")
        self._run()
        self.assertFalse((self.root / "genres" / "jazz.html").exists())
        self.assertFalse((self.root / "languages" / "dead-slug.html").exists())
        stub = (self.root / "languages" / "romana.html").read_text(
            encoding="utf-8")
        self.assertIn('content="noindex', stub)

    def test_breadcrumbs_and_internal_links_present(self):
        self._run()
        romanian = (self.root / "languages" / "romanian.html").read_text(
            encoding="utf-8")
        self.assertIn('aria-label="breadcrumb"', romanian)
        self.assertIn('href="' + MODULE.SITE_URL + '"', romanian)
        self.assertIn('href="' + MODULE.SITE_URL + 'languages/"', romanian)
        # related directories: neighbor language pages link back
        eg = (self.root / "countries" / "eg.html").read_text(encoding="utf-8")
        self.assertIn(MODULE.SITE_URL + "genres/news.html", eg)
        self.assertIn(MODULE.SITE_URL + "languages/romanian.html", eg)

    def test_generated_page_size_budget(self):
        self._run()
        for page in self.root.glob("genres/*.html"):
            self.assertLess(
                page.stat().st_size, 60000, page.name)
        for page in self.root.glob("languages/*.html"):
            self.assertLess(
                page.stat().st_size, 60000, page.name)

    def test_generator_is_idempotent(self):
        self._run()
        first = {
            str(p.relative_to(self.root)): p.read_bytes()
            for p in self.root.rglob("*.html")
        }
        first_sitemap = (self.root / "sitemap.xml").read_bytes()
        self._run()
        second = {
            str(p.relative_to(self.root)): p.read_bytes()
            for p in self.root.rglob("*.html")
        }
        self.assertEqual(first, second)
        self.assertEqual(first_sitemap,
                         (self.root / "sitemap.xml").read_bytes())


class CatalogStatsTests(unittest.TestCase):
    def test_stats_derived_from_catalog_with_il_excluded(self):
        stations = [
            station("A", "https://a.test/live", cc="EG"),
            station("B", "http://b.test/live", cc="EG"),
            station("C", "https://c.test/live", cc="IL"),
            station("D", "https://d.test/live", cc="MA"),
        ]
        with tempfile.TemporaryDirectory() as tmp:
            original = MODULE.DATA_DIR
            MODULE.DATA_DIR = Path(tmp)
            try:
                MODULE.write_catalog_stats(stations, {"updated": "2026-12-12T00:00:00Z"})
                data = json.loads(
                    (Path(tmp) / "catalog_stats.json").read_text(encoding="utf-8"))
            finally:
                MODULE.DATA_DIR = original
        self.assertEqual(data["count"], 4)
        self.assertEqual(data["https_eligible"], 3)  # http://b.test excluded
        self.assertEqual(data["countries"], 2)       # IL excluded
        self.assertEqual(data["updated"], "2026-12-12T00:00:00Z")
        # the note must be honest: catalog rows ≠ verified playable
        self.assertIn("not all rows are verified playable", data["note"])


class EnglishPilotTests(unittest.TestCase):
    def _snapshot(self, root):
        stations = [station(
            "مصر %d" % i, "https://eg%d.test/live" % i, tags="news")
            for i in range(60)]
        for i in range(45):
            stations.append(station(
                "US Radio %d" % i, "https://us%d.test/live" % i, cc="US",
                tags="talk", language="english" if i < 40 else "french"))
        for i in range(45):
            stations.append(station(
                "GB Radio %d" % i, "https://gb%d.test/live" % i, cc="GB",
                tags="pop"))
        path = root / "stations.json"
        path.write_text(json.dumps(snapshot(stations)), encoding="utf-8")
        return path

    def test_disabled_by_default_nothing_generated(self):
        with tempfile.TemporaryDirectory() as tmp:
            MODULE.generate_english_pilot(
                self._snapshot(Path(tmp)), out_root=tmp)
            self.assertFalse((Path(tmp) / "en").exists())

    def test_flag_generates_english_pages_with_reciprocal_hreflang(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            snap = self._snapshot(root)
            # Arabic twins first (country + language pages)
            MODULE.generate_country_pages(snap, out_root=tmp)
            MODULE.generate_genre_language_pages(snap, out_root=tmp)
            with unittest.mock.patch.dict(
                    os.environ, {"RADIO_SEO_EN_PILOT": "1"}):
                MODULE.generate_english_pilot(snap, out_root=tmp)
            us = (root / "en" / "countries" / "us.html").read_text(
                encoding="utf-8")
            gb = (root / "en" / "countries" / "gb.html").read_text(
                encoding="utf-8")
            en_lang = (root / "en" / "languages" / "english.html").read_text(
                encoding="utf-8")
            for page in (us, gb, en_lang):
                self.assertIn('<html lang="en" dir="ltr">', page)
                self.assertIn('hreflang="en"', page)
                self.assertIn('hreflang="ar"', page)
                self.assertIn('hreflang="x-default"', page)
                self.assertIn('href="' + MODULE.SITE_URL, page)
            self.assertIn("US Radio 5", us)
            self.assertIn("GB Radio 5", gb)
            self.assertIn("US Radio 0", en_lang)
            # reciprocal hreflang on the Arabic twins
            ar_us = (root / "countries" / "us.html").read_text(
                encoding="utf-8")
            self.assertIn('hreflang="en" href="'
                          + MODULE.SITE_URL + 'en/countries/us.html"', ar_us)
            ar_lang = (root / "languages" / "english.html").read_text(
                encoding="utf-8")
            self.assertIn('hreflang="en" href="'
                          + MODULE.SITE_URL + 'en/languages/english.html"',
                          ar_lang)
            # sitemap carries the pilot URLs while the flag is on
            sitemap = (root / "sitemap.xml").read_text(encoding="utf-8")
            self.assertIn("en/countries/us.html", sitemap)
            self.assertIn("en/languages/english.html", sitemap)

    def test_hreflang_injection_is_idempotent(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            snap = self._snapshot(root)
            MODULE.generate_country_pages(snap, out_root=tmp)
            canonical = MODULE.SITE_URL + "en/countries/us.html"
            arabic = MODULE.SITE_URL + "countries/us.html"
            target = root / "countries" / "us.html"
            MODULE._inject_hreflang(target, canonical, arabic)
            first = target.read_text(encoding="utf-8")
            MODULE._inject_hreflang(target, canonical, arabic)
            self.assertEqual(first, target.read_text(encoding="utf-8"))
            self.assertEqual(first.count('hreflang="en"'), 1)


class SitemapEligibilityTests(unittest.TestCase):
    def test_sitemap_dedups_and_escapes(self):
        with tempfile.TemporaryDirectory() as tmp:
            MODULE.write_sitemap(tmp, [
                "https://x.test/", "https://x.test/",
                "https://y.test/?a=1&b=2"])
            sitemap = (Path(tmp) / "sitemap.xml").read_text(encoding="utf-8")
        self.assertEqual(sitemap.count("https://x.test/"), 1)
        self.assertIn("https://y.test/?a=1&amp;b=2", sitemap)

    def test_sitemap_locs_unescape_and_skip_missing_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertEqual(MODULE._sitemap_locs(tmp), [])
            MODULE.write_sitemap(tmp, ["https://y.test/?a=1&b=2"])
            self.assertEqual(
                MODULE._sitemap_locs(tmp), ["https://y.test/?a=1&b=2"])


class SmallSnapshotProtectionTests(unittest.TestCase):
    def test_tiny_snapshot_generates_nothing_anywhere(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "stations.json"
            stations = [station("Only", "https://o.test/live", tags="news",
                                language="english") for _ in range(10)]
            path.write_text(json.dumps(snapshot(stations)), encoding="utf-8")
            MODULE.generate_country_pages(path, out_root=tmp)
            MODULE.generate_genre_language_pages(path, out_root=tmp)
            with unittest.mock.patch.dict(
                    os.environ, {"RADIO_SEO_EN_PILOT": "1"}):
                MODULE.generate_english_pilot(path, out_root=tmp)
            for folder in ("countries", "genres", "languages", "en"):
                self.assertFalse((Path(tmp) / folder).exists())

    def test_missing_or_corrupt_stream_checks_never_block_generation(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            stations = [station("S%d" % i, "https://s%d.test/live" % i,
                                tags="news") for i in range(55)]
            stations += [station("T%d" % i, "https://t%d.test/live" % i,
                                 tags="rock", language="english")
                         for i in range(55)]
            path = root / "stations.json"
            path.write_text(json.dumps(snapshot(stations)), encoding="utf-8")
            (root / "stream_checks.json").write_text("{not json", encoding="utf-8")
            MODULE.generate_genre_language_pages(path, out_root=tmp)
            news = (root / "genres" / "news.html").read_text(encoding="utf-8")
            self.assertIn('class="avail avail-unknown"', news)
            self.assertNotIn('class="avail avail-alive"', news)
            # no checks snapshot → no legend claiming a check date
            self.assertNotIn("حالة البث من آخر فحص آلي", news)


if __name__ == "__main__":
    unittest.main()
