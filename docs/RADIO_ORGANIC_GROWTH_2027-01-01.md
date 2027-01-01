# Radio Atlas organic search plan — 2027-01-01

## Evidence and scope
Google autocomplete snapshots on January 1, 2027, for Egypt (Arabic and English), Saudi Arabia (Arabic), and US English suggested the following phrases. These are evidence of search intent, **not** monthly search volumes, rankings, or guaranteed traffic. Google explains [autocomplete](https://support.google.com/websearch/answer/7368877?hl=en) and [relative Trends values](https://support.google.com/trends/answer/4365533). Search Console impressions, clicks and rankings have not been independently accessed in this round. Do not claim first-page rankings.

## First release: intent-to-page map
All links use the existing public mount https://ossama-hashim.cv/tools/radio/; preserve all 162 baseline sitemap page URLs. Five useful landing pages, not a mass-generated station doorway campaign.

| Intent | Representative observed queries | Target |
|---|---|---|
| General live radio | راديو مباشر، راديو مباشر fm، راديو مباشر حول العالم | /tools/radio/ |
| Egypt | راديو مصر مباشر، راديو مباشر fm مصر، egypt radio live، egypt radio online free | countries/eg.html |
| Saudi | راديو مباشر السعودية | countries/sa.html |
| Arabic | راديو عربي مباشر | languages/arabic.html |
| Quran directory | راديو مباشر قران، راديو مباشر fm إذاعة القرآن الكريم | genres/quran.html |
| Named Quran station | إذاعة القرآن الكريم من القاهرة بث مباشر الآن | stations/quran-cairo.html |
| Named 9090 station | راديو 9090 مباشر، راديو مباشر 9090 | stations/radio-9090.html |
| Named Nogoum station | راديو اف ام 100.6 | stations/nogoum-fm.html |
| Arabic technical niche | راديو sdr، راديو موجات قصيرة | guides/websdr-ar.html |
| English technical niche | websdr radio online free، websdr map، kiwisdr receiver map، shortwave radio online free، shortwave radio online frequencies | guides/websdr-online.html |

Station landing pages are an independent listening directory, not the station's own website. Use pinned, exact catalog identity and approved public broadcaster destinations; if a catalog link disappears, retain the guide and offer the official source without inventing a stream. A probe response is not proof of audible media. The Saudi and Arabic directories remain existing content. Use bilingual symmetric hreflang only between the equivalent SDR guides. No bulk page creation, traffic purchases or fabricated popularity.

Official/source references:
- Egyptian [Ministry's launch of official Quran portal](https://mcit.gov.eg/Ar/Media_Center/Press_Room/Press_Releases/99059) and [official portal](https://misrquran.gov.eg/).
- [Radio 9090](https://www.9090.fm/) and [Nogoum FM official stream](https://www.nogoumfm.net/live-radio-stream), [Nogoum FM broadcaster information](https://nogoumfm.net/about-us/).
- [WebSDR background](https://www.websdr.org/background.html), [KiwiSDR public receiver directory](https://rx.kiwisdr.com/), [EiBi schedules](https://www.eibispace.de/).
- Competitive examples observed: [Egypt directory](https://onlineradiobox.com/eg/), [Arabic radio](https://nasmat.app/arabic-radio/), [public receiver guide](https://trxdeck.com/websdr). Descriptions must be original and useful, not copied.

## Measure, then expand
- 7 days: confirm all new URLs 200 self-canonical and no duplicate/foreign sitemap entries; search Console URL inspection and coverage only with authorized read access. Capture actual baseline query/page figures.
- 30 days: compare clicks, impressions and CTR by query and landing page, country and device; compare consent-aware GA4 station_play (audio element playing event, not proof of long retention), station_play_error, PWA installs. Never equate a visit with a successful listen.
- 60 days: improve high-impression low-CTR titles and content based on genuine query intent, troubleshoot playback failure rates. Test additional named Egyptian/Arabic station pages only with verified catalog identity and genuine distinct content.
- 90 days: expand bilingual country pages or receiver guides only where the search data and functionality justify them. Avoid misleading phrases like offline internet radio or claiming every indexed record actively streams.
- Budget $0: existing Pages main and scheduled Actions, no Worker/DNS, tracking property, paid keyword tools or automatic index submissions changes.
