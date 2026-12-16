#!/usr/bin/env python3
"""One-off evidence run, part three: the same addresses, with and without our Origin."""
import re, time, json, urllib.request, urllib.error, urllib.parse
BASE={"User-Agent":"Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36"}
def get(u,h=None,t=15,n=900000):
    with urllib.request.urlopen(urllib.request.Request(u,headers={**BASE,**(h or {})}),timeout=t) as r: return r.status,r.geturl(),dict(r.headers),r.read(n)
def show(tag,u,h=None,n=900000):
    try: s,f,hd,b=get(u,h,15,n); print(tag,s,u,hd.get("Content-Type"),len(b),"cors",hd.get("Access-Control-Allow-Origin"),"srv",hd.get("Server"),hd.get("Via"),"" if f==u else "-> "+f[:200]); return f,b
    except urllib.error.HTTPError as e: print(tag,e.code,u,"srv",e.headers.get("Server"),e.headers.get("X-Amz-Cf-Pop"),re.sub(r"<[^>]+>|\s+"," ",e.read(900).decode("utf-8","replace"))[:260])
    except Exception as e: print(tag,"fail",u,e)
    return u,b""
try: j=json.loads(get("https://ipinfo.io/json")[3]); print("IP",j.get("country"),j.get("region"),j.get("org"))
except Exception as e: print("IP",e)
O={"Origin":"https://samotech.github.io","Referer":"https://samotech.github.io/"}
for k in range(2):
    for st in ("nogoumfm","nile_fm"):
        for path in ("https://audio.nrpstream.com/hls/%s/live.m3u8","https://audio.nrpstream.com/listen/%s/radio.mp3"):
            show("A plain ",path%st,None,30000); time.sleep(2); show("A origin",path%st,O,30000); time.sleep(2)
for st in ("nogoumfm","nile_fm"):
    f,b=show("HLS","https://audio.nrpstream.com/hls/%s/live.m3u8"%st); print("HLS body",b.decode()[:400].replace("\n"," | "))
    for v in [x for x in b.decode().split("\n") if x and x[0]!="#"][:1]:
        vu=urllib.parse.urljoin(f,v)
        for k in range(3):
            _,p=show("HLS variant",vu); print("HLS seq",re.findall(r"MEDIA-SEQUENCE:(\d+)",p.decode()),re.findall(r"PROGRAM-DATE-TIME:(\S+)",p.decode())[-1:])
            segs=[x for x in p.decode().split("\n") if x and x[0]!="#"]
            if segs: show("HLS seg",urllib.parse.urljoin(vu,segs[-1]))
            time.sleep(10)
f,b=show("API","https://audio.nrpstream.com/api/nowplaying/nogoumfm"); print("API",b.decode()[:1500])
for u in ("https://radio.securenetsystems.net/v5/NOGOUM","https://streamdb3web.securenetsystems.net/v5/NOGOUM"):
    f,b=show("SNS",u); print("SNS body",re.sub(r"\s+"," ",b.decode("utf-8","replace"))[:1400])
    for s in re.findall(r'(?:src|href)="([^"]+\.js[^"]*)"',b.decode("utf-8","replace"))[:4]: show("SNS js",urllib.parse.urljoin(f,s))
try:
    p=get("https://www.nogoumfm.net/live-radio-stream/",None,40)[3].decode("utf-8","replace").replace("\\/","/")
    for x in re.finditer(r"securenetsystems|m3u8|new Hls|<audio|<iframe|loadSource",p): print("PAGE",re.sub(r"\s+"," ",p[max(0,x.start()-160):x.end()+260]))
except Exception as e: print("PAGE",e)
try:
    d=json.loads(get("https://cdn.aethersdr.com/kiwi.json",None,30,9000000)[3]); print("DIR",len(d["receivers"]))
    for r in d["receivers"]:
        g=r.get("gps") or [0,0]
        if (28<g[0]<42 and 19<g[1]<45) or re.search("cypr|TWR|twrmon",json.dumps(r),re.I): print("DIR",r.get("name"),g,r.get("url"),r.get("updated"),r.get("ext_api"),r.get("offline"))
except Exception as e: print("DIR",e)
