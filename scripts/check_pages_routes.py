"""Smoke-test exact public URLs through the local Cloudflare Pages runtime."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import time
from urllib.error import HTTPError, URLError
from urllib.request import build_opener, HTTPRedirectHandler

from sitemap_audit import HUB_SITE, read_metadata, sitemap_locs


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def fetch(origin, relative):
    opener = build_opener(NoRedirect())
    try:
        with opener.open(origin + relative, timeout=10) as response:
            return response.status, response.headers, response.read()
    except HTTPError as exc:
        return exc.code, exc.headers, exc.read()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True)
    parser.add_argument("--port", type=int, required=True)
    args = parser.parse_args()
    origin = f"http://127.0.0.1:{args.port}/"
    for _ in range(90):
        try:
            if fetch(origin, "")[0] == 200:
                break
        except (OSError, URLError):
            pass
        time.sleep(2)
    else:
        raise SystemExit("Local Pages runtime did not start")

    locs = sitemap_locs((args.root / "sitemap.xml").read_text())
    def check(loc):
        assert loc.startswith(HUB_SITE), loc
        path = loc.removeprefix(HUB_SITE)
        status, headers, body = fetch(origin, path)
        assert status == 200, (path, status, headers.get("Location"))
        canonical = read_metadata(body.decode()).canonical
        assert canonical == loc, (path, canonical, loc)
        if path.endswith(".html"):
            alternate, alternate_headers, _ = fetch(origin, path[:-5])
            assert alternate == 301, (path, alternate, alternate_headers.get("Location"))
            assert alternate_headers.get("Location", "").endswith("/" + path), (path, alternate_headers.get("Location"))
    with ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(check, locs))
    assert fetch(origin, "radio-pages-test-missing-route")[0] == 404
    print(f"Exact canonical 200 and alternate 301 verified for {len(locs)} sitemap URLs; unknown route 404.")


if __name__ == "__main__":
    main()
