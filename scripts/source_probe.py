#!/usr/bin/env python3
"""One-off evidence run, part two."""
import re, time, json, urllib.request, urllib.error, urllib.parse
UA={"User-Agent":"Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36","Origin":"https://samotech.github.io"}
def get(u,t=15,n=900000):
    with urllib.request.urlopen(urllib.request.Request(u,headers=UA),timeout=t) as r: return r.status,r.geturl(),dict(r.headers),r.read(n)
def show(tag,u,n=900000):
    try: s,f,h,b=get(u,15,n); print(tag,s,u,h.get("Content-Type"),len(b),"cors",h.get("Access-Control-Allow-Origin"),"icy",h.get("icy-name"),"" if f==u else "-> "+f[:200]); return f,b
    except urllib.error.HTTPError as e: print(tag,e.code,u,e.read(200))
    except Exception as e: print(tag,"fail",u,e)
    return u,b""
for st in ("nogoumfm","nile_fm"):
    m="https://audio.nrpstream.com/hls/%s/live.m3u8"%st
    f,b=show("HLS",m); print("HLS body",b.decode()[:500].replace("\n"," | "))
    for v in [x for x in b.decode().split("\n") if x and x[0]!="#"][:3]:
        vu=urllib.parse.urljoin(f,v); last=None
        for k in range(3):
            _,p=show("HLS variant",vu); seq=re.findall(r"MEDIA-SEQUENCE:(\d+)",p.decode()); print("HLS seq",seq, re.findall(r"PROGRAM-DATE-TIME:(\S+)",p.decode())[-1:])
            segs=[x for x in p.decode().split("\n") if x and x[0]!="#"]
            if segs: show("HLS seg",urllib.parse.urljoin(vu,segs[-1]))
            time.sleep(12)
for st in ("nogoumfm","nile_fm"):
    for k in range(4): show("MP3","https://audio.nrpstream.com/listen/%s/radio.mp3"%st,30000); time.sleep(4)
try: print("API",get("https://audio.nrpstream.com/api/nowplaying/nogoumfm")[3].decode()[:1600])
except Exception as e: print("API",e)
for u in ("https://radio.securenetsystems.net/radio_player_large.cfm?stationCallSign=NOGOUM","https://radio.securenetsystems.net/v5/NOGOUM","https://streamdb3web.securenetsystems.net/v5/NOGOUM","https://streamdb3web.securenetsystems.net/cirrusencore/NOGOUM"):
    f,b=show("SNS",u)
    for x in sorted(set(re.findall(r"""[^\s"'<>]*(?:ice\d|securenetsystems\.net/[A-Z]|NOGOUM|\.m3u8|\.mp3|\.aac|playSessionID)[^\s"'<>]*""",b.decode("utf-8","replace"))))[:25]: print("SNS  ",x[:220])
p=get("https://www.nogoumfm.net/live-radio-stream/")[3].decode("utf-8","replace").replace("\\/","/")
for x in re.finditer(r"securenetsystems|m3u8|new Hls|<audio|<iframe|loadSource",p): print("PAGE",re.sub(r"\s+"," ",p[max(0,x.start()-160):x.end()+260]))
for n in range(1,13):
    for ext in ("NOGOUM",):
        show("ICE","https://ice%d.securenetsystems.net/%s"%(n,ext),30000)
d=json.loads(get("https://cdn.aethersdr.com/kiwi.json",30,9000000)[3]); print("DIR",len(d["receivers"]),[k for k in d])
for r in d["receivers"]:
    g=r.get("gps") or [0,0]
    if "twrmon" in json.dumps(r) or (28<g[0]<42 and 19<g[1]<45) or re.search("cypr|TWR",json.dumps(r),re.I): print("DIR",r.get("name"),g,r.get("url"),r.get("updated"),r.get("ext_api"),r.get("offline"))
