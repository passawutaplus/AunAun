# Event scout batches

One file per scout run, named `YYYY-MM-DD.sql`, written by the weekly "SAMECOR event scout"
cloud routine and applied to production by `.github/workflows/event-drafts-apply.yml` after
the PR is merged.

**Since 2026-11-27 the scout publishes by itself** (owner decision: no approval step; the owner
reports anything wrong and it is edited or removed afterwards). Use
`public.scout_event_publish(...)` with the same object as below. Use
`public.scout_event_draft(...)` only when something is uncertain (dates not final, unclear
venue, a source you could not fully confirm): that creates a **draft** for the team in
`/admin/events`. An event without `starts_on` or `location_name` always stays a draft.

**Cover picture.** Add `"cover_source_url"`: the direct `https://` link of the event's official
poster / key visual **taken from the organiser's or the venue's own page** (usually its
`og:image`). The apply workflow stores a copy in our storage and sets the cover; nothing is
hot-linked. Only the event's own official artwork — never a photo of an artist's work or a
picture from a media site. Never set `cover_url` yourself.

**No picture, no event (owner rule 2026-12-12).** Every event shown on the platform must have a real
picture. A good event is worth the time: look on the organiser's site, Facebook / Instagram post,
the venue's page or the ticket page for the official poster or key visual. Logos, avatars and
generic site banners do not count. Still nothing? Leave the event out of the batch. As a safety net
the apply workflow turns a `scout_event_publish` whose pictures all failed into a
`scout_event_draft` (the team sees it in `/admin/events`), and the site hides any event without one.

**Look for more than one picture, every time (owner 2026-12-23: "ภาพน้อยจัง").** After the cover, read the whole
organiser / venue page again for further pictures (installation views, programme graphics, the poster in another
layout, the venue) and give 3–5 of them when the page has them. In the pull request table write how many, and for an
event with only a cover, "page has no other". Large originals (over 8 MB) are refused: where the site's image CDN takes
a size (`?w=1600`), ask for that. Leave out nude or graphic works and posters that announce something already over.

**Pictures for an event that is already listed** (its slider is empty): one statement, same picture rules, any batch file:

```sql
SELECT public.scout_event_gallery($j$
{ "slug": "event-18", "title": "Das Malspiel", "gallery_source_urls": ["https://…", "https://…"] }
$j$::jsonb);
```

It never replaces pictures that are there. Same place, same dates and a similar title as a listed exhibition? It is the
same exhibition: don't add it again (`scout_event_publish` turns it into a draft).

**More pictures (the slider on the event page).** Add `"gallery_source_urls"`: up to 5 direct
`https://` links (JPEG / PNG / WebP) of pictures **published on that same organiser or venue page for
this event** — further official artwork, the programme graphic, photos of the venue or the activity.
Not the cover again, no logos, sponsor strips, avatars or icons, nothing from media sites or other
events, and no close-up of a private person. The workflow stores copies like the cover (the table
holds at most 8). Nothing suitable on the page? Leave the key out. Never set `gallery_urls` or
`media_sizes` yourself. Drafts (`scout_event_draft`) carry no pictures.

Each event is one call:

```sql
SELECT public.scout_event_draft($j$
{
  "scout_batch": "2026-11-10",
  "title": "Bangkok Design Week 2027: Design to Last",
  "category": "exhibition",
  "starts_on": "2027-02-18",
  "ends_on": "2027-02-28",
  "time_note": "",
  "location_name": "เจริญกรุง–ตลาดน้อย และย่านอื่นทั่วกรุงเทพฯ",
  "location_note": "",
  "description": "เขียนใหม่ 3–4 ย่อหน้าสั้น (~600–1,200 ตัวอักษร) อ่านง่าย ไม่คัดลอกจากต้นทาง",
  "organizer_name": "Creative Economy Agency (CEA)",
  "website_url": "https://www.bangkokdesignweek.com/en/bkkdw2027",
  "registration_url": "",
  "ticket_url": "",
  "registration_open": false,
  "fee_type": "free",
  "fee_note": "",
  "open_for_sponsors": false,
  "source_name": "Creative Economy Agency (ข่าวประกาศ)",
  "source_url": "https://www.cea.or.th/en/news-updates/Bangkok-Design-Week-2027-en/",
  "insights": {
    "who_for": ["นักออกแบบที่อยากเห็นงานออกแบบเมืองจริงในย่านเก่า", "…"],
    "takeaways": ["…"],
    "know_before": ["…"],
    "related_categories": ["Graphic / Branding", "Architecture / Interior"],
    "steps": ["…"],
    "links": [{ "kind": "download", "label": "ใบสมัคร (.pdf)", "url": "https://…" }]
  }
}
$j$::jsonb);
```

`description` is what "About This Event" shows: a readable retelling of the organiser's page — what
it is, who it's for / who can apply, what you get, key dates — in 3–4 short paragraphs separated by a
blank line (the first paragraph is also the link-preview text). Repeating the summary is fine.

Rules the function enforces (same as the team editor): `title` ≤ 100, `description` ≤ 2000,
`location_name` / `location_note` / `source_name` ≤ 120, `organizer_name` ≤ 100,
`time_note` ≤ 60, `fee_note` ≤ 60, `category` ∈ open_call · exhibition · workshop · talk_forum (Talk) ·
art_fair (any creative fair: art, design, craft, book, zine, art toy) · meetup, `fee_type` ∈ free · paid · unspecified, links must be `https://` and not
shorteners. A draft is skipped (returns NULL) when the same `source_url` already exists or a
very similar title is already in the table. Pictures only ever arrive through `cover_source_url` /
`gallery_source_urls` (see above); a batch never writes `cover_url` or `gallery_urls` itself.

`insights` ("สรุปโดย SAMECOR" on the event page) is optional: exactly the best **2** lines each for
`who_for`, `takeaways` and `know_before` (the page shows two; more reads as repetition). `know_before`
must not repeat what the page already shows (dates, opening hours in `time_note`, venue, price):
put prices in `fee_type` / `fee_note`, never only in `know_before`, so the Admission row and the
summary never disagree. Short lines (≤ 140 chars, Thai, written only from the organiser's page — skip a
list rather than guess), `related_categories` ≤ 4 values from SAMECOR's work categories
(`Anthem-Code/src/data/projectTypes.ts` PROJECT_CATEGORIES). Never mention AI in these texts.

Category details (same `insights` object; the event page shows the blocks that fit the category and
hides empty ones — fill them whenever the organiser's page states them):

| key | for | limit |
| --- | --- | --- |
| `steps` | ordered steps — open call: how to apply · workshop: how to book · talk: how to register · art fair: how to buy tickets | ≤ 8 × 140 |
| `eligibility` | open call: who can apply | ≤ 5 × 140 |
| `benefits` | open call / contest: prizes or what selected applicants get | ≤ 5 × 140 |
| `bring` | workshop: what to bring / prepare | ≤ 6 × 140 |
| `speakers` | talk & forum: "ชื่อ — ตำแหน่ง / สังกัด" | ≤ 8 × 140 |
| `schedule` | talk / workshop programme, art fair rounds | ≤ 8 × 140 |
| `highlights` | art fair highlights | ≤ 6 × 140 |
| `capacity` | workshop seats, e.g. "รับ 12 คน" | ≤ 80 |
| `deadline` | open call closing date `YYYY-MM-DD` when it differs from `ends_on` | date |
| `links` | buttons `{ "kind", "label", "url" }`, kind ∈ download · form · rules · register · tickets · info | ≤ 6 |

**Keep it short:** the page shows one row of three blocks and at most **3 items per block**, each
about one line (≤ 80 characters) — merge related facts into one item instead of listing them.

**The weekly scout should fill `steps` and `links` for every open call, workshop and talk** whose page
gives them. Links must be copied exactly from the organiser's page (application forms, rule PDFs,
booking pages) — never guessed or built, `https://` only, no shorteners (if the page only gives a
shortener, link the announcement page itself as `info`). Labels are short — just what it is, ≤ 30
characters, e.g. `"ใบสมัคร (.docx)"`, `"กติกา (.pdf)"`, `"FAQ (.pdf)"`, `"จองตั๋ว"` (the buttons sit in the
event page's side rail above Organizer). Anything the page doesn't state is left out.
