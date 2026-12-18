'use strict';

const fs = require('fs');
const path = require('path');

const config = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'config', 'categories.json'), 'utf8'));
const taxonomy = config.taxonomy;
const taxonomyIndex = new Map(taxonomy.map((c, i) => [c, i]));

function sortCategories(list) {
  return Array.from(new Set(list.filter(Boolean))).sort((a, b) => {
    const ai = taxonomyIndex.has(a) ? taxonomyIndex.get(a) : 999;
    const bi = taxonomyIndex.has(b) ? taxonomyIndex.get(b) : 999;
    return ai - bi || a.localeCompare(b);
  });
}

function normalizeCategoryName(value) {
  if (!value) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  if (taxonomy.includes(raw)) return raw;
  if (config.jackettCategoryMap[raw]) return config.jackettCategoryMap[raw];
  // Handle case differences and whitespace.
  const lower = raw.toLowerCase();
  for (const [key, mapped] of Object.entries(config.jackettCategoryMap)) {
    if (key.toLowerCase() === lower) return mapped;
  }
  return null;
}

function normalizeJackettCategories(rawCategories, description, unmapped) {
  const categories = [];
  for (const raw of rawCategories || []) {
    if (!raw) continue;
    const mapped = normalizeCategoryName(raw);
    if (mapped) categories.push(mapped);
    else if (unmapped) unmapped.add(String(raw));
  }
  if (description && /\b(GENERAL|0DAY)\b/i.test(description)) {
    categories.push('General');
  }
  return sortCategories(categories);
}

function normalizeLegacyType(typeString, unmappedTokens) {
  const categories = [];
  const languages = [];
  const regions = [];
  const tokens = String(typeString || '')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  for (const token of tokens) {
    if (taxonomy.includes(token)) {
      categories.push(token);
      continue;
    }
    const rule = config.legacyTokenMap[token] ||
      Object.entries(config.legacyTokenMap).find(([k]) => k.toLowerCase() === token.toLowerCase())?.[1];
    if (!rule) {
      if (unmappedTokens) unmappedTokens.add(token);
      continue;
    }
    if (rule.ignore) continue;
    if (rule.category) categories.push(rule.category);
    if (rule.language) languages.push(rule.language);
    if (rule.region) regions.push(rule.region);
  }

  return {
    categories: sortCategories(categories),
    languages: Array.from(new Set(languages)).sort(),
    regions: Array.from(new Set(regions)).sort()
  };
}

function normalizeCodebase(value) {
  if (!value || value === '-') return '-';
  if (config.codebaseMap[value]) return config.codebaseMap[value];
  if (config.codebases.includes(value)) return value;
  const lower = value.toLowerCase();
  const match = config.codebases.find((c) => c.toLowerCase() === lower);
  return match || value;
}

function formatType(categories, languages, regions) {
  return [...sortCategories(categories), ...Array.from(new Set(languages || [])).sort(), ...Array.from(new Set(regions || [])).sort()].join(', ');
}

module.exports = {
  config,
  taxonomy,
  sortCategories,
  normalizeCategoryName,
  normalizeJackettCategories,
  normalizeLegacyType,
  normalizeCodebase,
  formatType
};
