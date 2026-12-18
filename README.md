# Private Tracker Index

A curated, research-backed directory of private BitTorrent tracker statistics. The static site lets you search, filter, sort, compare, and inspect tracker policies, software, categories, sources, and verification dates.

- **Live site:** https://hdvinnie.github.io/Private-Trackers-Spreadsheet/
- **Main dataset:** [`trackers.json`](trackers.json)
- **Jackett metadata:** [`trackers2.json`](trackers2.json)
- **Reconciliation report:** [`AUDIT.md`](AUDIT.md)

## Data model

The project keeps curated statistics separate from Jackett metadata on purpose.

| File | Responsibility |
| --- | --- |
| `trackers.json` | Public, curated tracker records. Edited by researchers and contributors. |
| `trackers2.json` | Generated Jackett snapshot. Never contains curated statistics and never overwrites `trackers.json`. |
| `config/categories.json` | Approved category taxonomy plus Jackett and legacy category mappings. |
| `config/tracker-aliases.json` | Name aliases, duplicate rules, candidates, and removed trackers. |
| `reports/jackett-sync-report.json` | Machine-readable sync output: merges, ignored names, missing mappings, errors. |
| `reports/migration-report.json` | Record of the 2026 migration pass. |

### `trackers.json` schema

Top level:

```json
{
  "meta": {
    "schemaVersion": 2,
    "taxonomyVersion": 1,
    "curated": true,
    "lastMigration": "2026-12-18",
    "trackerCount": 216
  },
  "trackers": []
}
```

Each tracker record keeps the original spreadsheet fields and adds explicit, normalized fields:

| Field | Notes |
| --- | --- |
| `Name`, `Abbreviation` | Canonical display name and short name. |
| `Type` | Display string derived from `Categories`, `Languages`, and `Regions`. |
| `Codebase` | Normalized software name, or `-` when unknown. |
| `Observatory Grade` | Normalized letter grade (`A+` … `F`) or `-`. |
| `Users`, `Torrents`, `Peers` | Comma-formatted integer string, or `-` when not publicly verifiable. |
| `Ratio`, `Ratio Diff`, `Freeleech`, `Points`, `Hit & Run` | `Yes` / `No` / `Partial` / `-`; difficulty uses `Easy`, `Moderate`, `Tough`, or `Unreasonable` (join only). |
| `Birthdate` | Four-digit founding year, or `-`. |
| `Join`, `Join Diff` | Normalized join methods in fixed order, plus joining difficulty. |
| `Updated` | Date the statistics were last updated or verified against a dated source. |
| `Verified` | Date the whole record was last checked. |
| `Categories` | Array of values from the controlled taxonomy. |
| `Languages`, `Regions` | Arrays kept separate from content categories. |
| `Sources` | Array of `{ url, label, date, note? }` references. |
| `Notes` | Optional note for approximations, conflicts, or source caveats. |

### Controlled category taxonomy

`Movies`, `TV`, `Anime`, `Music`, `Games`, `Software`, `Books`, `Audiobooks`, `Comics`, `Magazines`, `Education`, `Sports`, `Adult`, `General`, `Other`, `Theatre`, `Radio`.

Languages and regions are stored in separate fields. Jackett categories are mapped centrally in `config/categories.json`; unmapped categories are reported by the sync script instead of being silently discarded.

## Local development

```bash
# Install Bun: https://bun.sh
bun install
bun run dev
# Open http://127.0.0.1:3000
```

The site is dependency-free vanilla HTML, CSS, and JavaScript. It needs no build step. Open it through the local server, not `file://`, because browsers block `fetch()` on local files.

### Commands

| Command | Purpose |
| --- | --- |
| `bun run dev` | Serve the site at `http://127.0.0.1:3000`. |
| `bun run validate` | Validate schemas, taxonomy, dates, numbers, duplicates, aliases, sources, and Jackett output. |
| `bun run update:jackett` | Fetch upstream Jackett definitions, normalize and deduplicate them, and write `trackers2.json` plus the sync report. |
| `bun run normalize` | Repeatable data migration/normalization script for `trackers.json`. |

Set `GITHUB_TOKEN` when running the Jackett sync to raise GitHub API limits:

```bash
export GITHUB_TOKEN=ghp_yourtoken
bun run update:jackett
```

## Jackett synchronization

`read.js`:

1. Reads `trackers.json` read-only and builds an alias lookup from `config/tracker-aliases.json`.
2. Downloads the current Jackett repository tree, YAML definitions, and C# indexers.
3. Keeps only private trackers.
4. Maps every Torznab category through `config/categories.json`.
5. Merges API, 2FA, cookie, and known-name aliases into one record.
6. Marks each unique Jackett tracker as:
   - `matched` — linked to a curated record in `trackers.json`;
   - `candidate` — established tracker pending more research;
   - `excluded` — no independently verifiable public statistics; kept as an internal record only.
7. Refuses to overwrite `trackers2.json` if the result is suspiciously smaller than the previous file or if too many fetch/parse errors occur.

Public pages do **not** render excluded Jackett indexers as a second directory.

## Research rules

- Prefer official tracker announcements, tracker stat posts, dated community monitors, and dated reviews.
- Record the date the figures were observed. If only a publication period is known, say so in `Notes` or `Sources`.
- Never estimate a missing figure. Use `-` and explain only when useful.
- Approximate counts must be labeled as approximate.
- Where sources disagree, keep the dated snapshot and document the conflict.
- Every updated or added record needs at least one source URL with a date.
- Closed trackers are removed from `trackers.json` and recorded in `config/tracker-aliases.json` under `removedTrackers`.

## Automation

`.github/workflows/update-jackett.yml` runs weekly and on demand:

1. Validate the existing data.
2. Run `bun run update:jackett`.
3. Validate again.
4. Commit only `trackers2.json` and `reports/jackett-sync-report.json` when they change.

The workflow never edits `trackers.json`.

## Contributing

1. Fork the repository and create a branch.
2. Edit `trackers.json` for curated records or `config/` for taxonomy/alias changes.
3. Run `bun run validate`.
4. For a new tracker, include `Categories`, `Languages`, `Regions`, `Sources`, `Updated`, and `Verified`.
5. Open a pull request describing the source of each changed figure.

If you own a listed tracker and want it removed, email hdinnovations@protonmail.com instead of using the issue tracker.
