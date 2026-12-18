'use strict';

const { config, normalizeCodebase } = require('./category-normalize');

const VALID_GRADES = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'F', '-'];
const JOIN_ORDER = ['Application', 'Donation', 'Interview', 'Invite', 'Open', 'Recruitment', 'Closed'];
const JOIN_ALIASES = {
  Apply: 'Application',
  Apps: 'Application',
  App: 'Application',
  Invites: 'Invite',
  Registered: 'Open',
  Signup: 'Open',
  Signups: 'Open',
  Recruit: 'Recruitment',
  Recruited: 'Recruitment',
  Closed: 'Closed'
};

function stripParentheticals(name) {
  return String(name || '').replace(/\([^)]*\)/g, ' ');
}

function canonicalKey(name) {
  return stripParentheticals(name)
    .toLowerCase()
    .replace(/(2fa|cookie)$/i, '')
    .replace(/\b(api|oneurl|2fa|cookie|r4e)\b/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

function stripJackettSuffix(name) {
  return String(name || '').replace(/\s*\((api|oneurl|r4e)\)$|2fa$|cookie$/i, '').trim();
}

function normalizeTrackerName(name) {
  return String(name || '').replace(/\s+/g, ' ').trim();
}

function normalizeGrade(value) {
  if (!value || value === '-') return '-';
  const normalized = String(value).replace(/\s+/g, '').toUpperCase();
  return VALID_GRADES.includes(normalized) ? normalized : '-';
}

function normalizeNumber(value) {
  if (value === null || value === undefined) return '-';
  const raw = String(value).trim();
  if (!raw || raw === '-' || raw.toLowerCase() === 'n/a' || raw.toLowerCase() === 'unknown') return '-';
  const cleaned = raw.replace(/,/g, '');
  if (!/^\d+$/.test(cleaned)) return '-';
  const n = Number(cleaned);
  if (!Number.isSafeInteger(n)) return '-';
  return n.toLocaleString('en-US');
}

function numericValue(value) {
  if (value === null || value === undefined) return null;
  const cleaned = String(value).replace(/,/g, '').trim();
  if (!/^\d+$/.test(cleaned)) return null;
  return Number(cleaned);
}

function normalizeDate(value) {
  if (!value) return null;
  const raw = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const d = new Date(`${raw}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function normalizeYear(value) {
  if (!value) return '-';
  const raw = String(value).trim();
  if (!/^\d{4}$/.test(raw)) return '-';
  const year = Number(raw);
  const currentYear = new Date().getUTCFullYear();
  if (year < 1990 || year > currentYear) return '-';
  return String(year);
}

function normalizeJoin(value) {
  if (!value || value === '-') return '-';
  const parts = String(value)
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => JOIN_ALIASES[p] || p)
    .filter((p) => JOIN_ORDER.includes(p));
  if (parts.includes('Closed')) return 'Closed';
  const set = new Set(parts);
  return JOIN_ORDER.filter((p) => set.has(p)).join(', ');
}

function normalizeYesNo(value) {
  if (!value) return '-';
  const raw = String(value).trim().toLowerCase();
  if (raw === 'yes' || raw === 'true') return 'Yes';
  if (raw === 'no' || raw === 'false') return 'No';
  if (raw === 'partial') return 'Partial';
  return '-';
}

function normalizeDifficulty(value, kind) {
  if (!value) return '-';
  const raw = String(value).trim();
  const map = { Hard: 'Tough', Difficult: 'Tough', Medium: 'Moderate', Normal: 'Moderate' };
  const normalized = map[raw] || raw;
  const allowed = kind === 'join'
    ? ['Easy', 'Moderate', 'Tough', 'Unreasonable', '-']
    : ['Easy', 'Moderate', 'Tough', '-'];
  return allowed.includes(normalized) ? normalized : '-';
}

function normalizeTracker(tracker) {
  const out = { ...tracker };
  out.Name = normalizeTrackerName(out.Name);
  out.Abbreviation = out.Abbreviation && out.Abbreviation !== '-' ? String(out.Abbreviation).trim() : '-';
  out.Codebase = normalizeCodebase(out.Codebase);
  out['Observatory Grade'] = normalizeGrade(out['Observatory Grade']);
  for (const field of ['Users', 'Torrents', 'Peers']) out[field] = normalizeNumber(out[field]);
  out.Ratio = normalizeYesNo(out.Ratio);
  out['Ratio Diff'] = normalizeDifficulty(out['Ratio Diff'], 'ratio');
  out.Freeleech = normalizeYesNo(out.Freeleech);
  out.Points = normalizeYesNo(out.Points);
  out['Hit & Run'] = normalizeYesNo(out['Hit & Run']);
  out.Birthdate = normalizeYear(out.Birthdate);
  out.Join = normalizeJoin(out.Join);
  out['Join Diff'] = normalizeDifficulty(out['Join Diff'], 'join');
  out.Updated = normalizeDate(out.Updated) || '-';
  out.Verified = normalizeDate(out.Verified) || out.Updated;
  if (!Array.isArray(out.Sources)) out.Sources = [];
  return out;
}

function validateTrackerRecord(tracker) {
  const errors = [];
  const required = [
    'Name', 'Abbreviation', 'Type', 'Codebase', 'Observatory Grade', 'Users', 'Torrents', 'Peers',
    'Ratio', 'Ratio Diff', 'Freeleech', 'Points', 'Hit & Run', 'Birthdate', 'Join', 'Join Diff',
    'Updated', 'Verified', 'Categories', 'Languages', 'Regions', 'Sources'
  ];
  for (const field of required) {
    if (!(field in tracker)) errors.push(`missing field ${field}`);
  }
  if (tracker['Observatory Grade'] && !VALID_GRADES.includes(tracker['Observatory Grade'])) errors.push(`invalid observatory grade ${tracker['Observatory Grade']}`);
  for (const field of ['Updated', 'Verified']) {
    if (tracker[field] !== '-' && !/^\d{4}-\d{2}-\d{2}$/.test(tracker[field])) errors.push(`invalid ${field} date ${tracker[field]}`);
  }
  for (const field of ['Users', 'Torrents', 'Peers']) {
    if (tracker[field] !== '-' && !/^\d{1,3}(,\d{3})*$/.test(tracker[field])) errors.push(`invalid ${field} number ${tracker[field]}`);
  }
  if (tracker.Codebase !== '-' && !config.codebases.includes(tracker.Codebase)) errors.push(`unknown codebase ${tracker.Codebase}`);
  if (!Array.isArray(tracker.Sources) || tracker.Sources.length === 0) errors.push('missing sources');
  return errors;
}

module.exports = {
  VALID_GRADES,
  JOIN_ORDER,
  canonicalKey,
  stripJackettSuffix,
  normalizeTrackerName,
  normalizeGrade,
  normalizeNumber,
  numericValue,
  normalizeDate,
  normalizeYear,
  normalizeJoin,
  normalizeYesNo,
  normalizeDifficulty,
  normalizeTracker,
  validateTrackerRecord
};
