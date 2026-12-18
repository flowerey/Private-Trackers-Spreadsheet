'use strict';

/**
 * Validation for trackers.json, trackers2.json, taxonomy, and automation output.
 * Exits non-zero when a hard rule fails. Run with: bun run validate
 */

const fs = require('fs');
const path = require('path');
const { config: catConfig, taxonomy } = require('../lib/category-normalize');
const { validateTrackerRecord, canonicalKey, numericValue } = require('../lib/tracker-normalize');

const ROOT = path.join(__dirname, '..');
const errors = [];
const warnings = [];

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'));
  } catch (e) {
    errors.push(`${file}: cannot read/parse JSON: ${e.message}`);
    return null;
  }
}

function checkMain() {
  const data = readJson('trackers.json');
  if (!data) return;
  if (!data.meta || data.meta.schemaVersion !== 2) errors.push('trackers.json: missing or invalid meta.schemaVersion');
  if (!Array.isArray(data.trackers)) {
    errors.push('trackers.json: trackers must be an array');
    return;
  }
  if (data.meta && data.meta.trackerCount !== data.trackers.length) {
    errors.push(`trackers.json: meta.trackerCount (${data.meta.trackerCount}) does not match length (${data.trackers.length})`);
  }

  const seenNames = new Map();
  const seenKeys = new Map();
  let withSources = 0;
  let numericCount = 0;

  for (const t of data.trackers) {
    const label = t.Name || '(unnamed)';
    if (t.Name === undefined) {
      errors.push('trackers.json: tracker without Name');
      continue;
    }
    if (seenNames.has(t.Name)) errors.push(`trackers.json: duplicate Name "${t.Name}"`);
    seenNames.set(t.Name, true);
    const key = canonicalKey(t.Name);
    if (seenKeys.has(key)) errors.push(`trackers.json: duplicate canonical key "${key}" (${seenKeys.get(key)} / ${t.Name})`);
    seenKeys.set(key, t.Name);

    for (const issue of validateTrackerRecord(t)) errors.push(`trackers.json: ${label}: ${issue}`);

    if (!Array.isArray(t.Categories) || t.Categories.length === 0) {
      errors.push(`trackers.json: ${label}: missing Categories`);
    } else {
      for (const c of t.Categories) {
        if (!taxonomy.includes(c)) errors.push(`trackers.json: ${label}: category "${c}" is not in the approved taxonomy`);
      }
      if (new Set(t.Categories).size !== t.Categories.length) errors.push(`trackers.json: ${label}: duplicate categories`);
    }
    for (const field of ['Languages', 'Regions']) {
      if (!Array.isArray(t[field])) errors.push(`trackers.json: ${label}: ${field} must be an array`);
    }
    if (t.Type !== [...new Set([...(t.Categories || []), ...(t.Languages || []), ...(t.Regions || [])])].join(', ') &&
        [...new Set([...(t.Categories || []), ...(t.Languages || []), ...(t.Regions || [])])].length !== t.Type.split(',').length) {
      // Only warn: ordering may differ but the set should match.
      const expected = new Set([...(t.Categories || []), ...(t.Languages || []), ...(t.Regions || [])]);
      const actual = new Set(String(t.Type).split(',').map((s) => s.trim()));
      const missing = [...expected].filter((x) => !actual.has(x));
      if (missing.length) errors.push(`trackers.json: ${label}: Type is missing ${missing.join(', ')}`);
    }
    if (!t.Sources || !t.Sources.length) {
      errors.push(`trackers.json: ${label}: no source references`);
    } else {
      withSources++;
      for (const s of t.Sources) {
        if (!s.url || !/^https?:\/\//.test(s.url)) errors.push(`trackers.json: ${label}: invalid source URL`);
        if (!s.date || !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) errors.push(`trackers.json: ${label}: source missing/invalid date`);
      }
    }
    for (const field of ['Users', 'Torrents', 'Peers']) {
      if (t[field] !== '-') numericCount++;
    }
    if (t['Join Diff'] === 'Unreasonable') warnings.push(`trackers.json: ${label}: join difficulty is Unreasonable`);
    if (t.Birthdate !== '-' && Number(t.Birthdate) > new Date().getUTCFullYear()) {
      errors.push(`trackers.json: ${label}: Birthdate in the future`);
    }
    if (t.Updated !== '-' && t.Verified !== '-' && t.Verified < t.Updated) {
      warnings.push(`trackers.json: ${label}: Verified (${t.Verified}) is earlier than Updated (${t.Updated})`);
    }
    if (t.Updated !== '-' && t.Updated > '2026-12-18') {
      errors.push(`trackers.json: ${label}: Updated date is in the future`);
    }
  }
  console.log(`trackers.json: ${data.trackers.length} trackers, ${withSources} with sources, ${numericCount} numeric stats fields`);
}

function checkJackett() {
  const data = readJson('trackers2.json');
  if (!data) return;
  if (!Array.isArray(data.trackers)) {
    errors.push('trackers2.json: trackers must be an array');
    return;
  }
  const seenKeys = new Map();
  const statuses = { matched: 0, candidate: 0, excluded: 0 };
  for (const t of data.trackers) {
    const label = t.name || '(unnamed)';
    if (!t.name) errors.push('trackers2.json: entry without name');
    if (!Array.isArray(t.categories) || t.categories.length === 0) {
      errors.push(`trackers2.json: ${label}: missing normalized categories`);
    } else {
      for (const c of t.categories) {
        if (!taxonomy.includes(c)) errors.push(`trackers2.json: ${label}: category "${c}" is not in the approved taxonomy`);
      }
    }
    if (!Array.isArray(t.aliases) || t.aliases.length === 0) errors.push(`trackers2.json: ${label}: missing aliases`);
    const key = canonicalKey(t.name);
    if (seenKeys.has(key)) errors.push(`trackers2.json: duplicate canonical entry "${key}" (${seenKeys.get(key)} / ${t.name})`);
    seenKeys.set(key, t.name);
    if (!['matched', 'candidate', 'excluded'].includes(t.status)) {
      errors.push(`trackers2.json: ${label}: invalid status "${t.status}"`);
    } else {
      statuses[t.status]++;
    }
    if (t.status === 'matched' && !t.mainTracker) errors.push(`trackers2.json: ${label}: matched entry missing mainTracker`);
  }
  console.log(`trackers2.json: ${data.trackers.length} unique entries (${statuses.matched} matched, ${statuses.candidate} candidate, ${statuses.excluded} excluded)`);
}

function checkConfig() {
  if (!Array.isArray(catConfig.taxonomy) || catConfig.taxonomy.length < 10) errors.push('config/categories.json: invalid taxonomy');
  if (!catConfig.jackettCategoryMap) errors.push('config/categories.json: missing jackettCategoryMap');
  for (const [k, v] of Object.entries(catConfig.jackettCategoryMap || {})) {
    if (!taxonomy.includes(v)) errors.push(`config/categories.json: mapped category "${v}" for "${k}" is not in taxonomy`);
  }
  const aliases = readJson('config/tracker-aliases.json');
  if (aliases) {
    if (!aliases.nameAliases || typeof aliases.nameAliases !== 'object') errors.push('config/tracker-aliases.json: missing nameAliases');
    if (!aliases.removedTrackers || typeof aliases.removedTrackers !== 'object') errors.push('config/tracker-aliases.json: missing removedTrackers');
  }
}

function checkReconciliation() {
  const main = readJson('trackers.json');
  const aliases = readJson('config/tracker-aliases.json');
  if (!main || !aliases) return;
  const names = new Set(main.trackers.map((t) => t.Name));
  for (const [name, reason] of Object.entries(aliases.removedTrackers || {})) {
    if (names.has(name)) errors.push(`reconciliation: removed tracker "${name}" is still present in trackers.json`);
    if (!reason) errors.push(`reconciliation: removed tracker "${name}" has no reason`);
  }
  // Ensure every curated tracker has at least one non-baseline or dated source.
  const noDate = main.trackers.filter((t) => t.Updated === '-');
  if (noDate.length) warnings.push(`trackers.json: ${noDate.length} tracker(s) have no Updated date: ${noDate.map((t) => t.Name).join(', ')}`);
}

function main() {
  checkConfig();
  checkMain();
  checkJackett();
  checkReconciliation();

  for (const w of warnings) console.log(`WARN: ${w}`);
  if (errors.length) {
    for (const e of errors) console.error(`ERROR: ${e}`);
    console.error(`Validation failed with ${errors.length} error(s).`);
    process.exitCode = 1;
  } else {
    console.log('Validation passed.');
  }
}

main();
