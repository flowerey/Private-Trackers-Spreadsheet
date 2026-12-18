# Audit Report — December 2026

## Scope

Full review of the private tracker spreadsheets, Jackett synchronization, website, and automation:

- `trackers.json` — curated public directory.
- `trackers2.json` — generated Jackett metadata catalogue.
- `read.js` — Jackett fetch, parse, category normalization, and reconciliation.
- `index.html`, `assets/css/app.css`, `assets/js/app.js` — public website.
- `.github/workflows/update-jackett.yml` and `package.json` — automation and scripts.

Baseline: upstream `trackers.json` with 209 curated records and 423 Jackett entries (before the rewritten sync). Final state: **216 curated trackers** with sources and verification dates, and **446 unique Jackett trackers** (185 matched, 2 candidates, 259 excluded).

---

## 1. Curated dataset changes

### 1.1 Removed trackers (11)

Confirmed closed or dead, with a dated reason recorded in `config/tracker-aliases.json`:

| Tracker | Reason |
| --- | --- |
| 3ChangTrai | Closed May 2026 (InviteHawk status report, downtime log). |
| BitBr | Marked dead by pt-plugins monitor (December 2026); older instance dead since 2022. |
| FearNoPeer | Permanently shut down 11 May 2026 (r/trackers announcement, pt-plugins monitor). |
| Hon3yHD | Down since 2021/2022 (community status records, Torrends). |
| Materialize | Permanently shut down 3 September 2026 (InviteHawk). |
| MoreThanTV | Permanently shut down 8 August 2026 (InviteHawk, pt-plugins monitor). |
| Pornbay | Dead since approximately October 2025; removed from Jackett July 2026. |
| SugoiMusic | Marked dead by pt-plugins monitor (December 2026). |
| The Horror Charnel | Dead since 2022 (InstallGentoo wiki, community records). |
| TR4KER | Closed 28–29 November 2026 (SdediKool, Ouest-France, Jackett issue #16880). |
| Torrent Sector Crew | Officially closed 1 January 2025 (Jackett issue #15229). |

### 1.2 Renamed records (2)

- `ClearJAV (API)` → `ClearJAV`
- `NordicQuality (API)` → `NordicQuality`

### 1.3 Added trackers (18)

Added only after finding dated, independently verifiable public statistics:

| Tracker | Categories | Users | Torrents | Peers | Verified |
| --- | --- | ---: | ---: | ---: | --- |
| 0DayFiles | Movies, TV, Anime, Music, Games, Software, Books, General | 3,000 | 31,500 | - | 2026-10-15 |
| AsianDVDClub | Movies | 7,996 | 5,058 | - | 2026-12-18 |
| Cinemageddon | Movies | 28,500 | 203,000 | - | 2026-12-18 |
| CzTeam | Movies, TV, Games, General | 8,034 | 16,879 | 35,167 | 2026-10-24 |
| DreadVault | Movies, TV, Anime, Music, Books, Audiobooks | 287 | 143 | - | 2026-08-23 |
| HDSky | Movies, TV | 39,000 | 244,000 | - | 2026-12-18 |
| LosslessClub | Music | 20,772 | 60,632 | 121,111 | 2026-12-18 |
| Luminarr | Movies, TV | 4,218 | 62,534 | 307,563 | 2026-06-14 |
| NightBloom | Movies, TV, Anime, Music, Games, Software, General | 1,100 | 10,150 | 17,000 | 2026-12-03 |
| PolishTorrent | Movies, TV, General | - | 27,000 | - | 2026-11-15 |
| PThome | Movies, TV, General | 20,000 | 40,000 | - | 2026-12-18 |
| Red Angel | Movies, TV, Music, Games, Software, Books, Adult, General | 291 | 264 | 608 | 2026-11-12 |
| RetroMoviesClub | Movies | 8,000 | 41,000 | 135,000 | 2026-12-10 |
| SeedCore | Movies, TV, Music, Games, Adult, General | 17,342 | 45,422 | - | 2026-11-22 |
| TeamFlix | Movies, TV, Anime, Music, Games, Software, Sports, General | - | 730 | - | 2026-03-16 |
| TmGHuB | Movies, TV, Music, General | 1,827 | 6,976 | 12,412 | 2026-11-22 |
| VietMediaF | Movies, TV, Music, Comics, General | 434 | 7,604 | 6,338 | 2026-07-24 |
| Zenith | Movies, TV, Music, Games, Software, Books, Audiobooks, General | 248 | 46,957 | 75,656 | 2026-06-26 |

Each added record has at least one dated source; most have two or three. Missing figures remain `-`.

### 1.4 Updated statistics and dates

Dated research updates to existing records:

| Tracker | Field | Old | New | Updated |
| --- | --- | ---: | ---: | --- |
| AvistaZ | Users / Torrents / Peers | 88,849 / 129,601 / 1,000,423 | 88,380 / 127,402 / 982,702 | 2026-02-27 |
| BTSCHOOL | Users / Peers | 40,764 / 2,014,746 | 40,390 / 2,013,083 | 2025-12-31 |
| C411 | Users / Torrents / Peers | 370,002 / 191,582 / 4,051,022 | 399,256 / 231,403 / 7,856,887 | 2026-11-15 |
| CarPT | Users / Torrents | 12,948 / 117,076 | 23,272 / 200,000 | 2026-10-01 |
| DigitalCore | Users / Torrents / Peers | 21,739 / 2,154,264 / 1,339,916 | 23,135 / 2,767,893 / 1,718,249 | 2026-12-10 |
| HD-Torrents | Users / Torrents | 19,640 / 395,428 | 20,000 / 419,000 | 2026-04-26 |
| Orpheus | Users / Torrents / Peers | 20,002 / 2,071,453 / 7,476,727 | 20,154 / 2,270,411 / 8,515,483 | 2026-04-22 |
| Redacted | Torrents | 3,694,333 | 4,000,000 | 2026-04-30 |
| SceneTime | Users / Torrents / Peers | - / 122,400 / - | 30,252 / 290,876 / 350,531 | 2026-06-30 |
| SpeedApp | Users / Torrents / Peers | 349,328 / 105,568 / 292,459 | 336,000 / 113,198 / 400,259 | 2026-10-16 |
| Torrenteros | Users / Torrents / Peers | 1,133 / 6,051 / 11,300 | 4,762 / 13,432 / 17,707 | 2026-11-22 |
| TorrentLeech | Torrents | 1,762,557 | 2,275,204 | 2026-11-21 |

### 1.5 Join-policy updates and data corrections

- **Join methods:** DarkPeers and Libble added Open; DesiTorrents added Open; OnlyEncodes+ added Application. V3X retained its dated September 2026 snapshot with a conflict note (TrackerSignup 29 Nov 2026 claims higher figures; SdediKool 12 Dec 2026 cites the older snapshot).
- **Difficulty vocabulary:** PTerClub `Hard` → `Tough`; all join difficulty values now use `Easy`, `Moderate`, `Tough`, `Unreasonable`, or `-`.
- **Number/format corrections:** BrSociety `9366` → `9,366`; DICMusic `3076` → `3,076`; HeBits `114,46` → `11,446`; MojBlink peers `5000` → `5,000`, ratio difficulty `Yes` → `-`, join trailing comma removed; RacingForMe torrents/peers formatted; Torrentleech.pl, Unwalled, and World-of-Tomorrow users formatted with commas.
- **Observatory grades:** normalized to the letter scale (`A +` → `A+`, blank-like values to `-`, etc.).
- **Codebases:** normalized (Hawke-UNO `Custom UNIT3D Fork` → `UNIT3D`; MojBlink/RevolutionTT → `TBDev`; Xbtmusic → `Custom`).

### 1.6 Unverifiable information

- Three curated records have no publicly verifiable users, torrents, or peers: **BrasilTracker, OurBits, PolishTracker**. Values remain `-`.
- 27 records have unknown users; 3 have unknown torrents; 43 have unknown peers. These are excluded from sums, not estimated.
- 153 records still have statistics older than 365 days; these are flagged in the UI freshness indicators and filterable.
- The four `Unreasonable` join-difficulty warnings (Bibliotik, Le Saloon, MusicVids, MySpleen) are intentional values, not validation failures.

---

## 2. Category and schema standardisation

- New schema version 2 with preserved original field names plus `Categories`, `Languages`, `Regions`, `Sources`, `Verified`, optional `Notes`, and top-level `meta`.
- Controlled taxonomy of 17 categories: Movies, TV, Anime, Music, Games, Software, Books, Audiobooks, Comics, Magazines, Education, Sports, Adult, General, Other, Theatre, Radio.
- Languages and regions are stored separately from content categories (for example V3X keeps category General and language French).
- Legacy free-text `Type` tokens were mapped centrally in `config/categories.json`; no unmapped legacy tokens remain.
- Category counts after migration: General 103, Movies 67, TV 64, Music 32, Games 16, Anime 13, Books 12, Adult 12, Software 9, Sports 9, Education 8, Audiobooks 7, Comics 2, Radio 2, Other 2, Magazines 1, Theatre 1.
- Every record has at least one source (`216/216`); 43 records carry more than one source, with 273 source entries in total.
- `trackers2.json` is now explicitly a generated catalogue with `status` (`matched` / `candidate` / `excluded`), `mainTracker`, `aliases`, `rawCategories`, and a `meta` block. It no longer duplicates the curated statistics schema.

---

## 3. Jackett reconciliation

Source commit: `8a05c8639af879fa9dd71b9f602b7c00e3951ba6`.

| Metric | Value |
| --- | ---: |
| YAML/C# definitions parsed | 592 |
| C# indexers parsed | 86 |
| Unique Jackett private trackers | 446 |
| Matched to curated records | 185 |
| Candidates pending review | 2 |
| Excluded (unverified / no public stats) | 259 |
| API/2FA/cookie/alias duplicates merged | 47 |
| Unmapped categories | 0 |
| Parse/fetch errors | 0 |

- Fixed C# parser to read `Name =>`, `Description =>`, `Type =>` syntax and `AddCategoryMapping` calls. This raised matched curated trackers from 152 to 185.
- Canonical display names now prefer curated names and strip `(API)`, `(OneURL)`, `2FA`, and `Cookie` suffixes.
- Removed stale ignore rules so legitimate matches (BeyondHD, HDBits, Empornium, Racing4Everyone, SnowPT, The Geeks, The Place, The Vault, ToTheGlory, XWTorrents, etc.) reconcile normally. Added aliases for Insane Tracker → iNSANE, M-Team - TP/MTEAMTP2FA → M-Team, MNV → Max New Vision, NOBS → Nuclear Order Bit Syndicate, ADBT → Anime Datenbank Tracker, DocsPedia → DocsPedia.world, XWTorrents/XWT → XtremeWrestlingTorrents.
- **Candidates left out of the public directory:** bitGAMER, CHDBits. **HD-Only** is also pending review for current statistics. These have no verified current figures, so they remain excluded from `trackers.json`.
- **7 definitions had no category mappings:** Across The Tasman, Aussierul.es, LosslessClub, ToTheGlory, TranceTraffic, YemaPT, plus the merged `ToTheGlory2FA` alias. They are reported in `reports/jackett-sync-report.json`.
- 39 curated trackers have no Jackett counterpart (removed/renamed upstream or absent from Jackett); they stay in the public directory with their researched data and sources.

---

## 4. Website redesign

Rewritten as a dependency-free vanilla HTML/CSS/JS application:

- **Global search** across name, abbreviation, categories, languages, regions, software, join methods, and notes, with `⌘K`/`Ctrl+K` focus and clear action.
- **Multi-category filter** with OR within categories and AND across all other filters; active-filter chips with individual removal and Reset all.
- **Additional filters:** software/codebase, join method, language or region, ratio required, freeleech, bonus points, hit & run, ratio difficulty, join difficulty, and data freshness.
- **Reliable sorting** on every column; numeric parsing handles comma-formatted counts; missing values always sort last.
- **Compare up to four trackers** in a side-by-side modal with add/remove controls.
- **Detail drawer** per tracker with categories, all statistics/policies, research notes, source links, and add-to-compare action.
- **Freshness indicators** in the table and detail view (≤180 days, ≤365 days, older, unknown) plus freshness filter and summary.
- **Insights dashboard:** category mix, software/codebase mix, freshness distribution, largest libraries, Jackett reconciliation summary, and access/join snapshot, all computed from the loaded data.
- **Theme support:** dark/light toggle plus five accent colors, persisted in `localStorage`; respects `prefers-reduced-motion` and `prefers-color-scheme` initially.
- **Responsive and accessible:** skip link, semantic landmarks, labelled controls, `aria-live` result counts, focus-visible styles, keyboard Escape/arrow handling in overlays, off-canvas filter panel on mobile, horizontal table scroll, no horizontal overflow at 390px.
- **Data loading:** fetches `trackers.json` and `trackers2.json` once; no framework runtime or build step.

### Browser verification performed

- Local server served `/`, `trackers.json`, `trackers2.json`, JS, and CSS with HTTP 200.
- Initial load rendered 216 of 216 trackers; no console errors or failed requests.
- Search `redacted` narrowed to 1 of 216 and opened the Redacted detail drawer with 4 sections and 3 source links.
- Category filter Movies narrowed to 67 of 216 with 1 active filter.
- Users sort switched to descending and reordered the table; missing values sort last by design.
- Compare modal opened for 0DayFiles and Abnormal with side-by-side rows.
- Mobile viewport 390×844: `clientWidth`/`scrollWidth` 375 (no horizontal overflow), filters presented as off-canvas panel.
- Visual check of desktop dark theme, detail drawer, compare modal, and mobile layout.

---

## 5. Automation and tooling

- `read.js` rewritten: read-only access to `trackers.json`; alias lookup; GitHub tree + YAML/C# parsing; central category mapping; merging; safety checks that refuse to overwrite `trackers2.json` on suspicious size drops or errors; writes `trackers2.json` and `reports/jackett-sync-report.json`.
- Added `config/categories.json`, `config/tracker-aliases.json`, `lib/category-normalize.js`, `lib/tracker-normalize.js`, `scripts/migrate.js`, `scripts/validate.js`.
- `package.json` scripts: `update:jackett`, `validate`, `normalize`, `dev`, `start`.
- `.github/workflows/update-jackett.yml`: validates before and after sync, runs on schedule/manual dispatch with concurrency guard, and commits only `trackers2.json` and `reports/jackett-sync-report.json`.
- `README.md` updated with data model, schema, commands, research rules, and contribution process.

---

## 6. Validation results

```
trackers.json: 216 trackers, 216 with sources, 575 numeric stats fields
trackers2.json: 446 unique entries (185 matched, 2 candidate, 259 excluded)
WARN: trackers.json: Bibliotik: join difficulty is Unreasonable
WARN: trackers.json: Le Saloon: join difficulty is Unreasonable
WARN: trackers.json: MusicVids: join difficulty is Unreasonable
WARN: trackers.json: MySpleen: join difficulty is Unreasonable
Validation passed.
```

Checks cover schema, required fields, controlled category values, dates, numeric formatting, duplicates, aliases, sources, and Jackett output consistency. The 4 warnings are intentional `Unreasonable` join ratings. JS syntax check (`node --check assets/js/app.js`) passed.

---

## 7. Remaining gaps

- 153 curated records have statistics older than one year; they are visible and filterable by freshness but need fresh public sources to update.
- bitGAMER and CHDBits remain candidates; HD-Only is tracked in candidate review. None has verified current public statistics yet.
- 39 curated trackers are not currently matched in Jackett (upstream removals/renames or absent definitions); they are listed in the sync report context and remain in the curated directory.
- Public statistics remain unknown for BrasilTracker, OurBits, and PolishTracker, and for individual fields marked `-`.
