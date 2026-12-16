import json,urllib.request
def g(u): return urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"Mozilla/5.0"}),timeout=40).read().decode()
B="https://samotech.github.io/Radio/"
print("KW",g(B+"sw.js")[:40].strip())
d=json.loads(g(B+"data/kiwisdr.json")); print("KW",d["updated"],[r for r in d["receivers"] if "cyp.twr" in r["url"]])
d=json.loads(g("https://cdn.aethersdr.com/kiwi.json")); print("DIR",d.get("fetched_at"),[r.get("name") for r in d["receivers"] if "cyp.twr" in json.dumps(r)])
