# Station health evidence and listening priority — January 1, 2027

Catalog v72 contains 103,886 records, not 103,886 confirmed playable stations.
The existing Jan 1 liveness report sampled 3,484 addresses and counted 3,373
alive; that historical field includes auth-blocked responses such as 403 and
does not prove audio. The stream-quality report last updated December 15; the
January 1 scheduled log recorded stream quality probe FAILED: ICY 200 OK.
No new external audio probes were initiated in this change. The ICY exception
is isolated to an unverified per-source result instead of aborting the existing
quality report; normal existing scheduling is preserved.

## Truthful public status

- **Playing — confirmed in your session:** the ordinary media element
  progressed at least three seconds with the same source index and playback
  generation, while playing, with sufficient ready state. A seek, pause or
  source change resets the evidence window. This is browser playback
  progression, not a human audibility or uptime guarantee. It is in memory
  for the visitor's tab only; no new network requests or stored telemetry.
- **Played in your session:** previous successful playback in this tab; not a
  claim that the source is currently available.
- **Audio signature observed:** a dated, compatible audio signature in the
  pre-existing health report, never equivalent to full playback.
- **Link responded:** dated successful HTTP response, not sound evidence.
  401/403/405/429, timeouts and uncertain responses are not positive.
- Old checks (over 48 hours) visibly marked as previous checks; no undated
  confirmed badge. If the newer report contradicts earlier evidence, the
  newer result wins; old audio signature time is retained only as history.
- Confirmed in-session first, then recent evidence, historical positives,
  unverified, blocked/uncertain, failed; official within equal confidence.
  Do not hide stations, remove their catalog identity, or change sitemap URLs.

Static pages advertise a responding link only and preserve historical source
dates; they cannot assert playback in a visitor's browser before media is
actually playing. Cloudflare staging normalizes the existing static markup
against exact URL evidence, and future scheduled generator outputs use the
same conservative classification. Existing native Pages deployment and GA
choices are unchanged.

Local browser acceptance uses a synthesized 440 Hz test signal intercepted in
the browser (no real radio stream fetched): check initial no confirmed badge,
then three seconds of playback progression and reordering of the confirmed
fixture above a responsive fixture and a blocked official fixture.
