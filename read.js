'use strict';

/**
 * Synchronizes Jackett private-tracker metadata into trackers2.json.
 *
 * Responsibilities:
 *  - Read curated tracker data from trackers.json (read-only).
 *  - Fetch current Jackett definitions and C# indexers from upstream.
 *  - Normalize Jackett categories through config/categories.json.
 *  - Merge API/2FA/cookie/name aliases into one entry per tracker.
 *  - Match entries to the curated directory; keep unmatched entries as
 *    explicitly classified records (candidate/excluded) instead of a
 *    public second catalogue.
 *  - Write reports/jackett-sync-report.json and abort on suspicious deletions.
 *
 * Run with: bun run update:jackett
 */

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const { fetch } = require('undici');
const aliases = require('./config/tracker-aliases.json');
const { normalizeJackettCategories, formatType, taxonomy } = require('./lib/category-normalize');
const { canonicalKey, stripJackettSuffix } = require('./lib/tracker-normalize');

const OWNER = 'Jackett';
const REPO = 'Jackett';
const BRANCH = 'master';
const GITHUB_API = 'https://api.github.com';
const RAW_BASE = 'https://raw.githubusercontent.com';
const GITHUB_TOKEN = process.env.GITHUB_TOKEN || '';
const ROOT = __dirname;

const mainData = JSON.parse(fs.readFileSync(path.join(ROOT, 'trackers.json'), 'utf8'));
const mainTrackers = mainData.trackers || [];

const mainByKey = new Map();
for (const t of mainTrackers) {
  mainByKey.set(canonicalKey(t.Name), t.Name);
}
for (const [aliasName, target] of Object.entries(aliases.nameAliases || {})) {
  mainByKey.set(canonicalKey(aliasName), target);
}

const ignoreKeys = new Set((aliases.ignoreJackettNames || []).map(canonicalKey));
const candidateReview = aliases.candidateReview || {};
const candidateReviewKeys = new Map();
for (const [name, reason] of Object.entries(candidateReview)) {
  candidateReviewKeys.set(canonicalKey(name), { name, reason });
}

const errors = [];
const warnings = [];
const ignored = [];
const missingCategoryMappings = [];
const unmappedCategories = new Set();

function authHeaders(extra) {
  const headers = {
    'User-Agent': 'private-trackers-spreadsheet/2.0',
    Accept: 'application/vnd.github+json'
  };
  if (GITHUB_TOKEN) headers.Authorization = `Bearer ${GITHUB_TOKEN}`;
  return Object.assign(headers, extra || {});
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(url, options = {}, maxAttempts = 6) {
  let attempt = 0;
  let lastError;
  while (attempt < maxAttempts) {
    attempt++;
    let res;
    try {
      res = await fetch(url, options);
    } catch (e) {
      lastError = e;
      await sleep(Math.min(30000, 500 * Math.pow(2, attempt)));
      continue;
    }
    if (res.ok) return res;
    const status = res.status;
    const body = await res.text();
    const retryAfter = parseInt(res.headers.get('retry-after') || '0', 10);
    if (status === 429 || status === 502 || status === 503 || status === 504 || (status === 403 && /rate limit|abuse/i.test(body))) {
      const baseDelay = retryAfter > 0 ? retryAfter * 1000 : Math.min(60000, 500 * Math.pow(2, attempt));
      await sleep(baseDelay + Math.floor(Math.random() * 250));
      continue;
    }
    lastError = new Error(`HTTP ${status}: ${body.slice(0, 300)}`);
    break;
  }
  throw lastError || new Error('Max retry attempts exceeded');
}

async function githubJson(url) {
  const res = await fetchWithRetry(url, { headers: authHeaders() });
  return res.json();
}

async function githubRawByPath(filePath) {
  const url = `${RAW_BASE}/${OWNER}/${REPO}/${BRANCH}/${filePath}`;
  const res = await fetchWithRetry(url, { headers: { 'User-Agent': 'private-trackers-spreadsheet/2.0' } });
  return res.text();
}

async function getRepoTree() {
  const branch = await githubJson(`${GITHUB_API}/repos/${OWNER}/${REPO}/branches/${encodeURIComponent(BRANCH)}`);
  if (!branch || !branch.commit || !branch.commit.sha) throw new Error('Invalid branch response from GitHub');
  const sha = branch.commit.sha;
  const tree = await githubJson(`${GITHUB_API}/repos/${OWNER}/${REPO}/git/trees/${sha}?recursive=1`);
  if (!tree || !tree.tree) throw new Error('Invalid tree response from GitHub');
  return { sha, tree: tree.tree };
}

async function mapWithConcurrency(items, limit, mapper) {
  const results = new Array(items.length);
  let index = 0;
  let active = 0;
  return new Promise((resolve, reject) => {
    const next = () => {
      if (index >= items.length && active === 0) return resolve(results);
      while (active < limit && index < items.length) {
        const current = index++;
        active++;
        Promise.resolve()
          .then(() => mapper(items[current], current))
          .then((value) => { results[current] = value; })
          .catch(reject)
          .finally(() => { active--; next(); });
      }
    };
    next();
  });
}

function categoriesFromDescription(description) {
  const text = String(description || '').toUpperCase();
  const found = [];
  const keywords = [
    [/\bMOVIES?\b|\bFILMS?\b/, 'Movies'],
    [/\bTV\b|\bTELEVISION\b/, 'TV'],
    [/\bANIME\b/, 'Anime'],
    [/\bMUSIC\b|\bAUDIO\b/, 'Music'],
    [/\bGAMES?\b|\bCONSOLE\b/, 'Games'],
    [/\bSOFTWARE\b|\bAPPS?\b/, 'Software'],
    [/\bBOOKS?\b|\bEBOOKS?\b/, 'Books'],
    [/\bAUDIOBOOKS?\b/, 'Audiobooks'],
    [/\bCOMICS?\b/, 'Comics'],
    [/\bMAGAZINES?\b/, 'Magazines'],
    [/\bE-LEARNING\b|\bEDUCATION\b|\bCOURSES?\b/, 'Education'],
    [/\bSPORTS?\b/, 'Sports'],
    [/\bXXX\b|\bADULT\b|\bPORN\b/, 'Adult'],
    [/\bGENERAL\b|\b0DAY\b/, 'General']
  ];
  for (const [re, cat] of keywords) if (re.test(text)) found.push(cat);
  return normalizeJackettCategories(found, '', unmappedCategories);
}

function buildEntry(name, description, rawCategories, origin) {
  const cleanName = String(name || '').replace(/\s+/g, ' ').trim();
  if (!cleanName) return null;
  let key = canonicalKey(cleanName);
  if (!key) return null;

  if (ignoreKeys.has(key)) {
    ignored.push(cleanName);
    return null;
  }

  // Resolve aliases to the curated tracker's canonical key so API/2FA/name
  // variants merge into a single record.
  const matchedMain = mainByKey.get(key);
  if (matchedMain) key = canonicalKey(matchedMain);

  let categories = normalizeJackettCategories(rawCategories, description, unmappedCategories);
  if (!rawCategories || rawCategories.length === 0) {
    missingCategoryMappings.push({ name: cleanName, origin });
    categories = categoriesFromDescription(description);
  }
  if (categories.length === 0) categories = ['Other'];

  return {
    key,
    name: cleanName,
    description: String(description || '').trim(),
    rawCategories: Array.from(new Set(rawCategories || [])),
    categories,
    origins: [origin]
  };
}

function pickDisplayName(names) {
  const clean = names.filter((n) => stripJackettSuffix(n) === n);
  if (clean.length) return [...clean].sort((a, b) => a.length - b.length || a.localeCompare(b))[0];
  return stripJackettSuffix(names[0]) || names[0];
}

function mergeEntry(map, entry) {
  if (!entry) return;
  const existing = map.get(entry.key);
  if (!existing) {
    map.set(entry.key, {
      ...entry,
      aliases: [entry.name]
    });
    return;
  }
  existing.aliases = Array.from(new Set([...existing.aliases, entry.name]));
  existing.name = pickDisplayName(existing.aliases);
  if (entry.description.length > existing.description.length) existing.description = entry.description;
  existing.rawCategories = Array.from(new Set([...existing.rawCategories, ...entry.rawCategories]));
  existing.categories = normalizeJackettCategories(existing.rawCategories, existing.description, unmappedCategories);
  if (existing.categories.length === 0) existing.categories = ['Other'];
  existing.origins = Array.from(new Set([...existing.origins, ...entry.origins]));
}

function parseDefinitionYaml(content, filePath) {
  const data = yaml.safeLoad(content, { skipInvalid: true, json: true });
  if (!data || String(data.type || '').toLowerCase() !== 'private') return null;
  const rawCategories = [];
  const mappings = (data.caps && data.caps.categorymappings) || [];
  if (Array.isArray(mappings)) {
    for (const mapping of mappings) {
      if (!mapping) continue;
      if (typeof mapping === 'string') rawCategories.push(mapping);
      else if (mapping.cat) rawCategories.push(mapping.cat);
    }
  }
  return buildEntry(data.name, data.description, rawCategories, filePath);
}

function parseIndexerCSharp(content, filePath) {
  const isPrivate = /Type\s*=>?\s*(?:"private"|TrackerType\.Private)/i.test(content) || /AvistazTracker/i.test(content);
  if (!isPrivate) return null;

  let name = '';
  let description = '';
  const nameMatch = content.match(/override\s+string\s+Name\s*=>\s*"([^"]+)"/) || content.match(/\bName\s*=>\s*"([^"]+)"/) || content.match(/\bName\s*=\s*"([^"]+)"/);
  if (nameMatch) name = nameMatch[1];
  const descMatch = content.match(/override\s+string\s+Description\s*=>\s*"([^"]+)"/) || content.match(/\bDescription\s*=>\s*"([^"]+)"/) || content.match(/\bDescription\s*=\s*"([^"]+)"/);
  if (descMatch) description = descMatch[1];
  if (!name) {
    const baseMatch = content.match(/base\s*\(\s*"([^"]+)"\s*(?:,\s*"([^"]*)")?/s);
    if (baseMatch) {
      name = baseMatch[1];
      if (!description) description = baseMatch[2] || '';
    }
  }

  const rawCategories = [];
  const regex = /AddCategoryMapping\([^;]*?TorznabCatType\.([A-Za-z0-9_]+)/g;
  let match;
  while ((match = regex.exec(content)) !== null) rawCategories.push(match[1]);

  return buildEntry(name, description, rawCategories, filePath);
}

async function main() {
  try {
    console.log('Fetching Jackett repository tree...');
    const { sha, tree } = await getRepoTree();

    const definitions = tree.filter((t) => t.type === 'blob' &&
      t.path.startsWith('src/Jackett.Common/Definitions/') &&
      (t.path.endsWith('.yml') || t.path.endsWith('.yaml')));
    const indexers = tree.filter((t) => t.type === 'blob' &&
      t.path.startsWith('src/Jackett.Common/Indexers/') &&
      t.path.endsWith('.cs'));

    console.log(`Found ${definitions.length} definitions and ${indexers.length} indexers (${sha.slice(0, 7)})`);

    const entries = new Map();
    let defProcessed = 0;
    await mapWithConcurrency(definitions, 6, async (entry) => {
      try {
        const content = await githubRawByPath(entry.path);
        const parsed = parseDefinitionYaml(content, entry.path);
        if (parsed) mergeEntry(entries, parsed);
      } catch (err) {
        errors.push({ file: entry.path, message: String(err.message || err) });
      } finally {
        defProcessed++;
        if (defProcessed % 50 === 0 || defProcessed === definitions.length) {
          console.log(`Definitions processed: ${defProcessed}/${definitions.length}`);
        }
      }
    });

    let idxProcessed = 0;
    await mapWithConcurrency(indexers, 4, async (entry) => {
      try {
        const content = await githubRawByPath(entry.path);
        const parsed = parseIndexerCSharp(content, entry.path);
        if (parsed) mergeEntry(entries, parsed);
      } catch (err) {
        errors.push({ file: entry.path, message: String(err.message || err) });
      } finally {
        idxProcessed++;
        if (idxProcessed % 25 === 0 || idxProcessed === indexers.length) {
          console.log(`Indexers processed: ${idxProcessed}/${indexers.length}`);
        }
      }
    });

    const duplicatesMerged = [];
    const trackers = [];
    const statusCounts = { matched: 0, candidate: 0, excluded: 0 };

    for (const e of entries.values()) {
      const matchedName = mainByKey.get(e.key) || null;
      let status;
      let reason = '';
      if (matchedName) {
        status = 'matched';
        reason = 'Matched to curated tracker record in trackers.json.';
      } else {
        const review = candidateReviewKeys.get(e.key);
        if (review) {
          status = 'candidate';
          reason = review.reason;
        } else {
          status = 'excluded';
          reason = 'No independently verifiable public statistics; kept out of the curated public directory.';
        }
      }
      statusCounts[status]++;
      const displayName = matchedName || pickDisplayName(e.aliases);
      if (e.aliases.length > 1) {
        duplicatesMerged.push({ canonicalName: displayName, aliases: e.aliases.sort() });
      }
      trackers.push({
        name: displayName,
        aliases: Array.from(new Set([...e.aliases, ...(matchedName ? [matchedName] : [])])).sort((a, b) => a.localeCompare(b)),
        description: e.description,
        categories: e.categories,
        type: formatType(e.categories, [], []),
        rawCategories: e.rawCategories.sort(),
        inMain: status === 'matched',
        mainTracker: matchedName,
        status,
        reason
      });
    }

    trackers.sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));

    const output = {
      meta: {
        schemaVersion: 2,
        generatedAt: new Date().toISOString(),
        source: 'Jackett/Jackett',
        sourceBranch: BRANCH,
        sourceCommit: sha,
        taxonomyVersion: 1,
        stats: {
          definitions: definitions.length,
          indexers: indexers.length,
          uniqueTrackers: trackers.length,
          matched: statusCounts.matched,
          candidates: statusCounts.candidate,
          excluded: statusCounts.excluded,
          ignored: ignored.length,
          duplicatesMerged: duplicatesMerged.length,
          errors: errors.length,
          unmappedCategories: [...unmappedCategories].sort()
        }
      },
      trackers
    };

    // Safety guard: avoid overwriting good data with a suspiciously small result.
    const outPath = path.join(ROOT, 'trackers2.json');
    let oldCount = 0;
    try {
      const old = JSON.parse(fs.readFileSync(outPath, 'utf8'));
      oldCount = Array.isArray(old.trackers) ? old.trackers.length : 0;
    } catch {}
    if (oldCount > 0 && trackers.length < oldCount * 0.8) {
      throw new Error(`Refusing to overwrite trackers2.json: new unique count ${trackers.length} is below 80% of previous ${oldCount}`);
    }
    if (errors.length > 25) {
      throw new Error(`Refusing to overwrite trackers2.json: ${errors.length} fetch/parse errors exceeded the safety threshold`);
    }

    fs.writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n', 'utf8');

    const report = {
      generatedAt: output.meta.generatedAt,
      sourceCommit: sha,
      counts: output.meta.stats,
      ignored: Array.from(new Set(ignored)).sort(),
      duplicatesMerged,
      missingCategoryMappings,
      unmappedCategories: [...unmappedCategories].sort(),
      errors,
      warnings
    };
    fs.mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
    fs.writeFileSync(path.join(ROOT, 'reports', 'jackett-sync-report.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');

    console.log(`Unique Jackett trackers: ${trackers.length} (matched ${statusCounts.matched}, candidates ${statusCounts.candidate}, excluded ${statusCounts.excluded})`);
    console.log(`Duplicate aliases merged: ${duplicatesMerged.length}; ignored: ${ignored.length}; errors: ${errors.length}`);
    if (unmappedCategories.size) console.warn('Unmapped Jackett categories:', [...unmappedCategories].join(', '));
    if (missingCategoryMappings.length) console.warn(`Definitions without category mappings: ${missingCategoryMappings.length}`);
    if (errors.length) console.warn(`Encountered ${errors.length} fetch/parse error(s); see reports/jackett-sync-report.json`);
    console.log('Wrote trackers2.json and reports/jackett-sync-report.json');
  } catch (e) {
    console.error('Jackett sync failed:', e.message);
    if (!GITHUB_TOKEN) console.error('Hint: set GITHUB_TOKEN to increase GitHub API rate limits.');
    process.exitCode = 1;
  }
}

main();
