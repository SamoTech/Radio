#!/usr/bin/env python3
"""One-off evidence run: is the Cyprus receiver up, and which public streams of
Nogoum FM and Nile FM really send audio? Read-only, small reads, no recording."""
import json
import re
import socket
import urllib.error
import sys
import urllib.parse
import urllib.request

UA = {"User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36"}


def get(url, timeout=12, size=200000, headers=None):
    request = urllib.request.Request(url, headers={**UA, **(headers or {})})
    with urllib.request.urlopen(request, timeout=timeout) as r:
        return r.status, r.geturl(), dict(r.headers), r.read(size)


def cyprus():
    for host in ("cyp.twrmon.net", "bon.twrmon.net", "jnb.twrmon.net"):
        try:
            ip = socket.gethostbyname(host)
        except OSError as e:
            print("RX", host, "DNS", e); continue
        for port in (8073, 8074, 8075, 80):
            try:
                socket.create_connection((ip, port), 8).close()
            except OSError as e:
                print("RX", host, ip, port, "closed", e); continue
            try:
                body = get("http://%s:%d/status" % (host, port), 10, 900)[3].decode("utf-8", "replace")
                print("RX", host, ip, port, "OPEN", " ".join(x for x in body.split("\n") if re.match(r"(status|offline|name|users|users_max|loc|gps|ext_api|uptime)=", x)))
            except Exception as e:  # noqa: BLE001
                print("RX", host, ip, port, "tcp open, status:", e)
    try:
        data = json.loads(get("https://cdn.aethersdr.com/kiwi.json", 30, 9000000)[3])
        rows = data.get("receivers", [])
        print("DIR", len(rows), data.get("fetched_at") or data.get("updated") or [k for k in data if k != "receivers"])
        for r in rows:
            text = json.dumps(r, ensure_ascii=False)
            if re.search(r"twrmon|cyprus|egypt|lebanon|jordan|crete|rhodes", text, re.I):
                print("DIR", text[:420])
    except Exception as e:  # noqa: BLE001
        print("DIR failed", e)


def candidates():
    found = {}
    for base in ("https://de1.api.radio-browser.info", "https://fi1.api.radio-browser.info", "https://all.api.radio-browser.info"):
        try:
            for name in ("nogoum", "nojoum", "njoum", "نجوم", "nile fm", "nilefm", "نايل"):
                rows = json.loads(get(base + "/json/stations/search?limit=60&name=" + urllib.parse.quote(name), 20, 3000000)[3])
                for r in rows:
                    for u in {r.get("url"), r.get("url_resolved")}:
                        if u:
                            found.setdefault(u, "%s [%s] lastok=%s" % (r["name"].strip(), r.get("countrycode"), r.get("lastcheckok")))
            break
        except Exception as e:  # noqa: BLE001
            print("RB", base, e)
    for name, url in (line.split("|", 1) for line in open("/dev/stdin") if "|" in line):
        found.setdefault(url.strip(), name.strip() + " (web)")
    return found


def stream(url, label):
    try:
        status, final, headers, body = get(url, 14, 48000)
        kind = headers.get("Content-Type", "")
        audio = body[:3] == b"ID3" or any(body[i] == 0xFF and body[i + 1] & 0xE0 == 0xE0 for i in range(min(len(body) - 1, 4000)))
        playlist = body[:7] == b"#EXTM3U"
        print("SRC", "OK " if (audio and len(body) > 20000 and "html" not in kind) or playlist else "BAD", status, kind, len(body), "|", label, "|", url,
              "" if final == url else "-> " + final[:160], "icy=" + str(headers.get("icy-name") or headers.get("Icy-Name") or ""), "cors=" + str(headers.get("Access-Control-Allow-Origin")))
    except Exception as e:  # noqa: BLE001
        print("SRC", "BAD", str(e)[:90], "|", label, "|", url)


def servers():
    for url in ("https://audio.nrpstream.com/api/nowplaying", "https://audio.nrpstream.com/api/nowplaying/nogoumfm", "https://audio.nrpstream.com/api/stations",
                "https://reach-audio.esteam.rocks/api/nowplaying", "https://reach-audio.esteam.rocks/radio/8000/status-json.xsl", "https://reach-audio.esteam.rocks/radio/8000/",
                "https://www.nogoumfm.net/live-radio-stream/", "https://www.nilefm.com/listen-live", "https://www.nogoumfm.net/nogoumfm-tv-live/"):
        try:
            status, final, headers, body = get(url, 20, 900000)
            text = body.decode("utf-8", "replace").replace("\\/", "/")
            links = sorted(set(re.findall(r"https?://[^\s\"'<>]+", text)))
            links = [x for x in links if re.search(r"listen/|/radio|stream|m3u8|\.mp3|\.aac|icecast|zeno|player|embed|hls", x, re.I) and not re.search(r"\.(css|png|jpe?g|svg|webp)", x)]
            print("SRV", status, url, final, headers.get("Server"), headers.get("Content-Type"), len(body)); [print("SRV   ", x[:200]) for x in links[:40]]
        except urllib.error.HTTPError as e:
            print("SRV", e.code, url, e.headers.get("Server"), e.headers.get("Via"), e.headers.get("X-Cache"), re.sub(r"\s+", " ", e.read(600).decode("utf-8", "replace"))[:260])
        except Exception as e:  # noqa: BLE001
            print("SRV", "fail", url, e)


if __name__ == "__main__":
    cyprus()
    servers()
    for u, label in candidates().items():
        stream(u, label)
    sys.stdout.flush()
