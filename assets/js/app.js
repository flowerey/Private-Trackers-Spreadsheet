(() => {
  'use strict';

  const TAXONOMY = [
    'Movies', 'TV', 'Anime', 'Music', 'Games', 'Software', 'Books', 'Audiobooks',
    'Comics', 'Magazines', 'Education', 'Sports', 'Adult', 'General', 'Other', 'Theatre', 'Radio'
  ];
  const GRADE_RANK = { 'A+': 1, 'A': 2, 'A-': 3, 'B+': 4, 'B': 5, 'B-': 6, 'C+': 7, 'C': 8, 'C-': 9, 'D+': 10, 'D': 11, 'D-': 12, 'F': 13 };
  const ACCENTS = {
    teal: { value: '#5eead4', rgb: '94, 234, 212' },
    sky: { value: '#7dd3fc', rgb: '125, 211, 252' },
    violet: { value: '#c4b5fd', rgb: '196, 181, 253' },
    amber: { value: '#fcd34d', rgb: '252, 211, 77' },
    rose: { value: '#fda4af', rgb: '253, 164, 175' }
  };
  const COLUMNS = [
    { id: 'name', label: 'Tracker', sort: 'Name', title: 'Tracker name and abbreviation', always: true },
    { id: 'categories', label: 'Categories', sort: 'Categories', title: 'Normalized content categories' },
    { id: 'codebase', label: 'Software', sort: 'Codebase', title: 'Tracker software or codebase' },
    { id: 'grade', label: 'Moz', sort: 'Observatory Grade', title: 'Mozilla Observatory security grade' },
    { id: 'users', label: 'Users', sort: 'Users', title: 'Registered users where publicly reported', numeric: true },
    { id: 'torrents', label: 'Torrents', sort: 'Torrents', title: 'Reported torrent count', numeric: true },
    { id: 'peers', label: 'Peers', sort: 'Peers', title: 'Reported peer count', numeric: true },
    { id: 'ratio', label: 'Ratio', sort: 'Ratio', title: 'Whether a ratio requirement exists' },
    { id: 'ratioDiff', label: 'Ratio diff', sort: 'Ratio Diff', title: 'Ratio difficulty' },
    { id: 'freeleech', label: 'Freeleech', sort: 'Freeleech', title: 'Freeleech availability' },
    { id: 'points', label: 'Points', sort: 'Points', title: 'Bonus points system' },
    { id: 'hr', label: 'H&R', sort: 'Hit & Run', title: 'Hit and run rules' },
    { id: 'birthdate', label: 'Born', sort: 'Birthdate', title: 'Founding year' },
    { id: 'join', label: 'Join', sort: 'Join', title: 'Joining methods' },
    { id: 'joinDiff', label: 'Join diff', sort: 'Join Diff', title: 'Joining difficulty' },
    { id: 'updated', label: 'Updated', sort: 'Updated', title: 'Date the statistics were last verified or updated' },
    { id: 'details', label: '', sort: null, title: 'Open details', details: true }
  ];

  const state = {
    trackers: [],
    meta: {},
    jackett: null,
    search: '',
    categories: new Set(),
    filters: {
      codebase: '', join: '', region: '', ratio: '', freeleech: '', points: '',
      hr: '', ratioDiff: '', joinDiff: '', freshness: ''
    },
    sortKey: 'Name',
    sortDir: 'asc',
    compare: [],
    lastFocus: null
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const fmtExact = new Intl.NumberFormat('en-US');
  const fmtCompact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function numeric(value) {
    if (value === null || value === undefined) return null;
    const raw = String(value).replace(/,/g, '').trim();
    if (!/^\d+$/.test(raw)) return null;
    const n = Number(raw);
    return Number.isSafeInteger(n) ? n : null;
  }

  function compact(value) {
    return value === null ? '—' : fmtCompact.format(value);
  }

  function exact(value) {
    return value === null ? '—' : fmtExact.format(value);
  }

  function todayUtc() {
    const now = new Date();
    return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  }

  function daysSince(dateStr) {
    if (!dateStr || dateStr === '-') return null;
    const d = new Date(`${dateStr}T00:00:00Z`);
    if (Number.isNaN(d.getTime())) return null;
    return Math.max(0, Math.floor((todayUtc() - d.getTime()) / 86400000));
  }

  function freshnessInfo(tracker) {
    const days = daysSince(tracker.Updated);
    if (days === null) return { bucket: 'unknown', days: null, label: 'No update date' };
    if (days <= 180) return { bucket: 'fresh', days, label: `Updated ${days} day${days === 1 ? '' : 's'} ago` };
    if (days <= 365) return { bucket: 'warn', days, label: `Updated ${days} days ago` };
    return { bucket: 'stale', days, label: `Updated ${days} days ago` };
  }

  function parseTrackers(raw) {
    return (raw.trackers || []).map((t) => {
      const categories = Array.isArray(t.Categories) ? t.Categories : [];
      const languages = Array.isArray(t.Languages) ? t.Languages : [];
      const regions = Array.isArray(t.Regions) ? t.Regions : [];
      const sources = Array.isArray(t.Sources) ? t.Sources : [];
      const searchParts = [
        t.Name, t.Abbreviation, t.Type, t.Codebase, t['Observatory Grade'], t.Join,
        t.Notes || '', ...categories, ...languages, ...regions,
        ...sources.map((s) => s.label || '')
      ];
      return {
        ...t,
        Categories: categories,
        Languages: languages,
        Regions: regions,
        Sources: sources,
        _search: searchParts.join(' ').toLowerCase()
      };
    });
  }

  /* ---------- Theme ---------- */

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const btn = $('#themeToggle');
    if (btn) {
      const isDark = theme === 'dark';
      btn.setAttribute('aria-label', isDark ? 'Switch to light theme' : 'Switch to dark theme');
      btn.title = isDark ? 'Switch to light theme' : 'Switch to dark theme';
    }
  }

  function setupTheme() {
    let theme = 'dark';
    let accent = 'teal';
    try {
      const savedTheme = localStorage.getItem('pti-theme');
      if (savedTheme === 'light' || savedTheme === 'dark') theme = savedTheme;
      const savedAccent = localStorage.getItem('pti-accent');
      if (savedAccent && ACCENTS[savedAccent]) accent = savedAccent;
    } catch {}
    applyTheme(theme);
    applyAccent(accent);

    const toggle = $('#themeToggle');
    if (toggle) {
      toggle.addEventListener('click', () => {
        const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        try { localStorage.setItem('pti-theme', next); } catch {}
      });
    }
    $$('.accent-dot').forEach((dot) => {
      dot.addEventListener('click', () => {
        const key = dot.dataset.accent;
        if (!ACCENTS[key]) return;
        applyAccent(key);
        try { localStorage.setItem('pti-accent', key); } catch {}
      });
    });
  }

  function applyAccent(key) {
    const chosen = ACCENTS[key] || ACCENTS.teal;
    document.documentElement.style.setProperty('--accent', chosen.value);
    document.documentElement.style.setProperty('--accent-rgb', chosen.rgb);
    $$('.accent-dot').forEach((dot) => {
      const active = dot.dataset.accent === key;
      dot.classList.toggle('is-active', active);
      dot.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  /* ---------- Hero and insights ---------- */

  function renderHero() {
    const trackers = state.trackers;
    const withSources = trackers.filter((t) => t.Sources.length > 1).length;
    const verified = trackers.map((t) => t.Verified).filter((d) => d && d !== '-').sort().pop() || '—';

    const sum = (field) => trackers.reduce((acc, t) => acc + (numeric(t[field]) || 0), 0);
    const users = sum('Users');
    const torrents = sum('Torrents');
    const peers = sum('Peers');

    $('#statTrackers').textContent = fmtExact.format(trackers.length);
    $('#statUsers').textContent = compact(users);
    $('#statTorrents').textContent = compact(torrents);
    $('#statPeers').textContent = compact(peers);
    $('#statUsers').title = `${exact(users)} reported users`;
    $('#statTorrents').title = `${exact(torrents)} reported torrents`;
    $('#statPeers').title = `${exact(peers)} reported peers`;

    $('#heroMeta').textContent = `${trackers.length} curated records · ${withSources} with extra research sources · last research pass ${verified}`;

    const sourcesCount = trackers.reduce((acc, t) => acc + t.Sources.length, 0);
    const schema = state.meta.schemaVersion || 2;
    const taxonomy = state.meta.taxonomyVersion || 1;
    $('#footerMeta').textContent = `trackers.json schema v${schema} · taxonomy v${taxonomy} · ${trackers.length} trackers · ${sourcesCount} source links`;

    const fresh = trackers.filter((t) => freshnessInfo(t).bucket === 'fresh').length;
    const stale = trackers.filter((t) => freshnessInfo(t).bucket === 'stale').length;
    const unknown = trackers.filter((t) => freshnessInfo(t).bucket === 'unknown').length;
    const note = $('#heroMeta');
    note.textContent += ` · ${fresh} updated within 180 days · ${stale} older than a year · ${unknown} unknown`;
  }

  function renderBars(container, rows, options = {}) {
    if (!container) return;
    const max = Math.max(1, ...rows.map((r) => r.value));
    container.innerHTML = rows.map((row) => `
      <div class="bar-row${row.muted ? ' bar-row--muted' : ''}">
        <span class="bar-row__label" title="${esc(row.label)}">${esc(row.label)}</span>
        <span class="bar-row__value">${esc(row.display ?? row.value)}</span>
        <span class="bar-row__track"><span class="bar-row__fill" style="width:${Math.max(2, Math.round((row.value / max) * 100))}%"></span></span>
      </div>
    `).join('');
  }

  function renderInsights() {
    const trackers = state.trackers;
    if (!trackers.length) return;

    const categoryCounts = TAXONOMY.map((cat) => ({
      label: cat,
      value: trackers.filter((t) => t.Categories.includes(cat)).length
    })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value || TAXONOMY.indexOf(a.label) - TAXONOMY.indexOf(b.label));
    renderBars($('#categoryBars'), categoryCounts.slice(0, 9));

    const codebaseCounts = {};
    for (const t of trackers) {
      const key = t.Codebase === '-' ? 'Unknown' : t.Codebase;
      codebaseCounts[key] = (codebaseCounts[key] || 0) + 1;
    }
    const codebaseRows = Object.entries(codebaseCounts)
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label))
      .slice(0, 9);
    renderBars($('#codebaseBars'), codebaseRows);

    const buckets = { fresh: 0, warn: 0, stale: 0, unknown: 0 };
    for (const t of trackers) buckets[freshnessInfo(t).bucket]++;
    renderBars($('#freshnessBars'), [
      { label: 'Updated within 180 days', value: buckets.fresh },
      { label: 'Updated 181–365 days ago', value: buckets.warn },
      { label: 'Older than 365 days', value: buckets.stale },
      { label: 'No update date', value: buckets.unknown, muted: true }
    ]);

    const top = trackers
      .map((t) => ({ name: t.Name, value: numeric(t.Torrents) }))
      .filter((t) => t.value !== null)
      .sort((a, b) => b.value - a.value)
      .slice(0, 8);
    $('#topTorrents').innerHTML = top.map((t, i) => `
      <li>
        <span class="rank-list__num">${String(i + 1).padStart(2, '0')}</span>
        <span class="rank-list__name">${esc(t.name)}</span>
        <span class="rank-list__value">${esc(fmtCompact.format(t.value))}</span>
      </li>
    `).join('');

    const joinMethods = ['Application', 'Donation', 'Interview', 'Invite', 'Open', 'Recruitment', 'Closed'];
    const joinRows = joinMethods.map((method) => ({
      label: method,
      value: trackers.filter((t) => String(t.Join).split(',').map((s) => s.trim()).includes(method)).length
    })).filter((r) => r.value > 0);
    renderBars($('#joinBars'), joinRows);

    renderJackettSummary();
  }

  function renderJackettSummary() {
    const container = $('#jackettSummary');
    if (!container) return;
    if (!state.jackett || !state.jackett.meta || !state.jackett.trackers) {
      container.innerHTML = '<p class="muted">Jackett metadata is not available in this build. The curated directory above is still complete.</p>';
      return;
    }
    const stats = state.jackett.meta.stats || {};
    const commit = String(state.jackett.meta.sourceCommit || '').slice(0, 7) || 'unknown';
    const unique = stats.uniqueTrackers ?? state.jackett.trackers.length;
    const matched = stats.matched ?? state.jackett.trackers.filter((t) => t.status === 'matched').length;
    const candidates = stats.candidates ?? state.jackett.trackers.filter((t) => t.status === 'candidate').length;
    const excluded = stats.excluded ?? state.jackett.trackers.filter((t) => t.status === 'excluded').length;
    const merged = stats.duplicatesMerged ?? 0;
    container.innerHTML = `
      <div class="recon-stat"><strong>${esc(matched)}</strong><span>matched to curated records</span></div>
      <div class="recon-stat"><strong>${esc(candidates)}</strong><span>established candidates pending review</span></div>
      <div class="recon-stat"><strong>${esc(excluded)}</strong><span>unverified indexers kept out of public directory</span></div>
      <div class="recon-stat"><strong>${esc(merged)}</strong><span>API / 2FA / alias duplicates merged</span></div>
      <p class="recon-note">${esc(unique)} unique trackers were parsed from Jackett commit <code>${esc(commit)}</code>. Unmatched entries remain recorded in <code>trackers2.json</code> with a status and reason, but they are not shown as a second public catalogue.</p>
    `;
  }

  /* ---------- Filters ---------- */

  const FILTER_LABELS = {
    codebase: 'Software', join: 'Join', region: 'Language / region', ratio: 'Ratio',
    freeleech: 'Freeleech', points: 'Points', hr: 'H&R', ratioDiff: 'Ratio difficulty',
    joinDiff: 'Join difficulty', freshness: 'Freshness'
  };
  const FRESHNESS_LABELS = {
    recent: 'Updated ≤180d', year: 'Updated ≤365d', stale: 'Updated >365d',
    verified: 'Verified ≤90d', unknown: 'No update date'
  };
  const FILTER_IDS = {
    codebaseFilter: 'codebase', joinFilter: 'join', regionFilter: 'region', ratioFilter: 'ratio',
    freeleechFilter: 'freeleech', pointsFilter: 'points', hrFilter: 'hr', ratioDiffFilter: 'ratioDiff',
    joinDiffFilter: 'joinDiff', freshnessFilter: 'freshness'
  };

  function setupFilters() {
    const categoryCounts = {};
    for (const t of state.trackers) {
      for (const c of t.Categories) categoryCounts[c] = (categoryCounts[c] || 0) + 1;
    }
    const catContainer = $('#categoryFilter');
    if (catContainer) {
      catContainer.innerHTML = TAXONOMY.filter((c) => categoryCounts[c]).map((c) => `
        <label class="chip-check">
          <input type="checkbox" value="${esc(c)}">
          <span>${esc(c)} <em>${categoryCounts[c]}</em></span>
        </label>
      `).join('');
    }

    const codebaseSelect = $('#codebaseFilter');
    if (codebaseSelect) {
      const codebases = Array.from(new Set(state.trackers.map((t) => t.Codebase).filter(Boolean))).sort((a, b) => {
        if (a === '-') return 1;
        if (b === '-') return -1;
        return a.localeCompare(b);
      });
      codebaseSelect.insertAdjacentHTML('beforeend', codebases.map((c) => `<option value="${esc(c)}">${c === '-' ? 'Unknown' : esc(c)}</option>`).join(''));
    }

    const regionSelect = $('#regionFilter');
    if (regionSelect) {
      const places = new Set();
      for (const t of state.trackers) {
        t.Languages.forEach((l) => places.add(l));
        t.Regions.forEach((r) => places.add(r));
      }
      regionSelect.insertAdjacentHTML('beforeend', Array.from(places).sort().map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join(''));
    }
  }

  function renderTableHead() {
    const row = $('#tableHeadRow');
    if (!row) return;
    row.innerHTML = COLUMNS.map((col) => {
      if (!col.sort) return `<th scope="col" class="th-details"><span class="sr-only">Details</span></th>`;
      return `<th scope="col" data-sort="${esc(col.sort)}" aria-sort="none" title="${esc(col.title || '')}"><button type="button" class="sort-btn" data-sort="${esc(col.sort)}" title="${esc(col.title || '')}">${esc(col.label)} <span class="sort-icon" aria-hidden="true">↕</span></button></th>`;
    }).join('');
  }

  function updateSortIndicators() {
    $$('#tableHeadRow th').forEach((th) => {
      const sort = th.dataset.sort;
      const btn = th.querySelector('.sort-btn');
      if (!sort || !btn) return;
      const active = state.sortKey === sort;
      const direction = active ? (state.sortDir === 'asc' ? 'ascending' : 'descending') : 'none';
      th.setAttribute('aria-sort', direction);
      btn.setAttribute('aria-label', `${btn.textContent.replace(/[↑↓↕]/g, '').trim()}, sort ${direction === 'none' ? 'none' : direction}`);
      const icon = btn.querySelector('.sort-icon');
      if (icon) icon.textContent = active ? (state.sortDir === 'asc' ? '↑' : '↓') : '↕';
    });
  }

  function matchesFreshness(t, mode) {
    const updatedDays = daysSince(t.Updated);
    const verifiedDays = daysSince(t.Verified);
    if (mode === 'recent') return updatedDays !== null && updatedDays <= 180;
    if (mode === 'year') return updatedDays !== null && updatedDays <= 365;
    if (mode === 'stale') return updatedDays !== null && updatedDays > 365;
    if (mode === 'verified') return verifiedDays !== null && verifiedDays <= 90;
    if (mode === 'unknown') return updatedDays === null;
    return true;
  }

  function compareValues(a, b, key) {
    const av = key === 'Categories' ? a.Categories.join(', ') : a[key];
    const bv = key === 'Categories' ? b.Categories.join(', ') : b[key];
    const aEmpty = av === undefined || av === null || av === '' || av === '-';
    const bEmpty = bv === undefined || bv === null || bv === '' || bv === '-';
    if (aEmpty && bEmpty) return a.Name.localeCompare(b.Name);
    if (aEmpty) return 1;
    if (bEmpty) return -1;
    if (['Users', 'Torrents', 'Peers'].includes(key)) {
      return (numeric(av) || 0) - (numeric(bv) || 0);
    }
    if (key === 'Observatory Grade') {
      return (GRADE_RANK[av] || 99) - (GRADE_RANK[bv] || 99);
    }
    return String(av).localeCompare(String(bv), 'en', { numeric: true, sensitivity: 'base' });
  }

  function sortList(list) {
    const key = state.sortKey;
    const dir = state.sortDir === 'asc' ? 1 : -1;
    return list.sort((a, b) => {
      const av = key === 'Categories' ? a.Categories.join(', ') : a[key];
      const bv = key === 'Categories' ? b.Categories.join(', ') : b[key];
      const aEmpty = av === undefined || av === null || av === '' || av === '-';
      const bEmpty = bv === undefined || bv === null || bv === '' || bv === '-';
      if (aEmpty || bEmpty) return compareValues(a, b, key);
      return compareValues(a, b, key) * dir;
    });
  }

  function filteredList() {
    let list = state.trackers;
    const query = state.search.trim().toLowerCase();
    if (query) {
      const tokens = query.split(/\s+/).filter(Boolean);
      list = list.filter((t) => tokens.every((token) => t._search.includes(token)));
    }
    if (state.categories.size) {
      list = list.filter((t) => t.Categories.some((c) => state.categories.has(c)));
    }
    const f = state.filters;
    if (f.codebase) list = list.filter((t) => t.Codebase === f.codebase);
    if (f.join) list = list.filter((t) => String(t.Join).split(',').map((s) => s.trim()).includes(f.join));
    if (f.region) list = list.filter((t) => t.Languages.includes(f.region) || t.Regions.includes(f.region));
    const simple = [
      ['ratio', 'Ratio'], ['freeleech', 'Freeleech'], ['points', 'Points'], ['hr', 'Hit & Run'],
      ['ratioDiff', 'Ratio Diff'], ['joinDiff', 'Join Diff']
    ];
    for (const [filterKey, field] of simple) {
      if (f[filterKey]) list = list.filter((t) => t[field] === f[filterKey]);
    }
    if (f.freshness) list = list.filter((t) => matchesFreshness(t, f.freshness));
    return sortList([...list]);
  }

  function activeFilterCount() {
    let count = state.categories.size;
    for (const value of Object.values(state.filters)) if (value) count++;
    return count;
  }

  function renderActiveFilters() {
    const container = $('#activeFilters');
    if (!container) return;
    const tags = [];
    for (const cat of state.categories) {
      tags.push(`<span class="filter-tag">${esc(cat)} <button type="button" data-remove-category="${esc(cat)}" aria-label="Remove ${esc(cat)} filter">×</button></span>`);
    }
    for (const [key, value] of Object.entries(state.filters)) {
      if (!value) continue;
      const display = key === 'codebase' && value === '-' ? 'Unknown' : (key === 'freshness' ? FRESHNESS_LABELS[value] : value);
      tags.push(`<span class="filter-tag">${esc(FILTER_LABELS[key] || key)}: ${esc(display)} <button type="button" data-remove-filter="${esc(key)}" aria-label="Remove ${esc(FILTER_LABELS[key] || key)} filter">×</button></span>`);
    }
    container.innerHTML = tags.join('');
  }

  function gradeClass(grade) {
    if (!grade || grade === '-') return 'grade--none';
    if (grade.startsWith('A')) return 'grade--a';
    if (grade.startsWith('B')) return 'grade--b';
    if (grade.startsWith('C')) return 'grade--c';
    if (grade.startsWith('D')) return 'grade--d';
    if (grade.startsWith('F')) return 'grade--f';
    return 'grade--none';
  }

  function gradeBadge(grade) {
    const value = grade && grade !== '-' ? grade : '—';
    return `<span class="grade ${gradeClass(grade)}" title="Mozilla Observatory grade">${esc(value)}</span>`;
  }

  function yesNoPill(value) {
    if (!value || value === '-') return '<span class="pill pill--none">—</span>';
    const cls = value === 'Yes' ? 'pill--yes' : value === 'No' ? 'pill--no' : value === 'Partial' ? 'pill--partial' : '';
    return `<span class="pill ${cls}">${esc(value)}</span>`;
  }

  function difficultyPill(value) {
    if (!value || value === '-') return '<span class="pill pill--none">—</span>';
    const cls = value === 'Easy' ? 'pill--easy' : value === 'Moderate' ? 'pill--moderate' : value === 'Tough' ? 'pill--tough' : value === 'Unreasonable' ? 'pill--unreasonable' : '';
    return `<span class="pill ${cls}">${esc(value)}</span>`;
  }

  function numCell(value, strong) {
    const empty = !value || value === '-';
    return `<span class="num ${empty ? 'num--empty' : ''} ${strong && !empty ? 'num--strong' : ''}">${esc(empty ? '—' : value)}</span>`;
  }

  function renderTable(list) {
    const tbody = $('#tableBody');
    if (!tbody) return;
    if (!list.length) {
      tbody.innerHTML = `<tr><td class="empty-cell" colspan="${COLUMNS.length}"><strong>No trackers match these filters</strong>Try a broader search or reset the filters.<br><button type="button" class="btn btn--ghost" id="emptyResetBtn" style="margin-top:14px">Reset filters</button></td></tr>`;
      const reset = $('#emptyResetBtn');
      if (reset) reset.addEventListener('click', resetFilters);
      return;
    }
    tbody.innerHTML = list.map((t) => {
      const selected = state.compare.includes(t.Name);
      const disabled = !selected && state.compare.length >= 4;
      const fresh = freshnessInfo(t);
      const cats = t.Categories.slice(0, 3).map((c) => `<span class="cat-tag">${esc(c)}</span>`).join('');
      const more = t.Categories.length > 3 ? `<span class="cat-tag cat-tag--more" title="${esc(t.Categories.slice(3).join(', '))}">+${t.Categories.length - 3}</span>` : '';
      const languages = [...t.Languages, ...t.Regions];
      return `<tr data-name="${esc(t.Name)}" class="${selected ? 'is-selected' : ''}" tabindex="0">
        <td>
          <div class="name-cell">
            <input type="checkbox" class="compare-check" data-compare="${esc(t.Name)}" aria-label="Select ${esc(t.Name)} for comparison" ${selected ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
            <button type="button" class="name-btn" data-open-details="${esc(t.Name)}">
              <span class="name-btn__name">${esc(t.Name)}</span>
              <span class="name-btn__abbr">${esc(t.Abbreviation !== '-' ? t.Abbreviation : 'no abbreviation')}${languages.length ? ` · ${esc(languages.join(', '))}` : ''}</span>
            </button>
          </div>
        </td>
        <td><div class="cat-tags">${cats}${more}</div></td>
        <td><span class="code-chip">${esc(t.Codebase === '-' ? 'Unknown' : t.Codebase)}</span></td>
        <td>${gradeBadge(t['Observatory Grade'])}</td>
        <td>${numCell(t.Users, true)}</td>
        <td>${numCell(t.Torrents, true)}</td>
        <td>${numCell(t.Peers)}</td>
        <td>${yesNoPill(t.Ratio)}</td>
        <td>${difficultyPill(t['Ratio Diff'])}</td>
        <td>${yesNoPill(t.Freeleech)}</td>
        <td>${yesNoPill(t.Points)}</td>
        <td>${yesNoPill(t['Hit & Run'])}</td>
        <td><span class="num ${t.Birthdate === '-' ? 'num--empty' : ''}">${esc(t.Birthdate)}</span></td>
        <td>${esc(t.Join)}</td>
        <td>${difficultyPill(t['Join Diff'])}</td>
        <td><span class="fresh-cell" title="${esc(fresh.label)}. Verified ${esc(t.Verified)}."><i class="dot dot--${fresh.bucket}"></i>${esc(t.Updated === '-' ? '—' : t.Updated)}</span></td>
        <td><button type="button" class="details-btn" data-open-details="${esc(t.Name)}">View</button></td>
      </tr>`;
    }).join('');
  }

  function updateCompareUi() {
    const count = state.compare.length;
    const countEl = $('#compareCount');
    const openBtn = $('#openCompareBtn');
    if (countEl) countEl.textContent = String(count);
    if (openBtn) openBtn.disabled = count < 2;
    const filterCount = activeFilterCount();
    const badge = $('#activeFilterCount');
    if (badge) {
      badge.textContent = String(filterCount);
      badge.hidden = filterCount === 0;
    }
  }

  function refreshCompareRows() {
    $$('#tableBody tr[data-name]').forEach((tr) => {
      const selected = state.compare.includes(tr.dataset.name);
      tr.classList.toggle('is-selected', selected);
      const cb = tr.querySelector('.compare-check');
      if (cb) {
        cb.checked = selected;
        cb.disabled = !selected && state.compare.length >= 4;
      }
    });
    updateCompareUi();
  }

  function applyFilters() {
    const list = filteredList();
    renderTable(list);
    renderActiveFilters();
    updateSortIndicators();
    const count = $('#resultCount');
    if (count) {
      const total = state.trackers.length;
      const active = activeFilterCount();
      count.textContent = `${list.length} of ${total} trackers shown${active ? ` · ${active} filter${active === 1 ? '' : 's'} active` : ''}`;
    }
    updateCompareUi();
  }

  function resetFilters() {
    state.search = '';
    state.categories.clear();
    for (const key of Object.keys(state.filters)) state.filters[key] = '';
    const search = $('#searchInput');
    if (search) search.value = '';
    $$('#categoryFilter input').forEach((input) => { input.checked = false; });
    for (const id of Object.keys(FILTER_IDS)) {
      const el = $('#' + id);
      if (el) el.value = '';
    }
    applyFilters();
  }

  /* ---------- Detail drawer ---------- */

  function openDrawer(name) {
    const t = state.trackers.find((x) => x.Name === name);
    if (!t) return;
    state.lastFocus = document.activeElement;
    const drawer = $('#detailDrawer');
    const backdrop = $('#filterBackdrop');
    const fresh = freshnessInfo(t);
    const selected = state.compare.includes(t.Name);
    const allPlaces = [...t.Languages, ...t.Regions];
    const detail = (label, value, mono) => `<div class="detail-item"><span class="detail-item__label">${esc(label)}</span><span class="detail-item__value ${mono ? 'num' : ''}">${esc(value)}</span></div>`;

    $('#drawerEyebrow').textContent = `${t.Abbreviation !== '-' ? t.Abbreviation + ' · ' : ''}${t.Type || 'Tracker record'}`;
    $('#drawerTitle').textContent = t.Name;
    $('#drawerBody').innerHTML = `
      <div class="drawer-hero">
        ${gradeBadge(t['Observatory Grade'])}
        <span class="pill ${fresh.bucket === 'fresh' ? 'pill--yes' : fresh.bucket === 'warn' ? 'pill--partial' : fresh.bucket === 'stale' ? 'pill--no' : 'pill--none'}"><i class="dot dot--${fresh.bucket}"></i>${esc(fresh.label)}</span>
        ${t.Join === 'Closed' ? '<span class="pill pill--no">Closed</span>' : `<span class="pill ${t['Join Diff'] === 'Easy' ? 'pill--yes' : t['Join Diff'] === 'Moderate' ? 'pill--partial' : t['Join Diff'] === 'Tough' || t['Join Diff'] === 'Unreasonable' ? 'pill--no' : 'pill--none'}">Join: ${esc(t['Join Diff'])}</span>`}
        ${allPlaces.map((p) => `<span class="cat-tag">${esc(p)}</span>`).join('')}
      </div>
      <div class="drawer-section">
        <h3>Content categories</h3>
        <div class="cat-tags">${t.Categories.map((c) => `<span class="cat-tag">${esc(c)}</span>`).join('')}</div>
      </div>
      <div class="drawer-section">
        <h3>Statistics &amp; policies</h3>
        <div class="detail-grid">
          ${detail('Users', t.Users === '-' ? '—' : t.Users, true)}
          ${detail('Torrents', t.Torrents === '-' ? '—' : t.Torrents, true)}
          ${detail('Peers', t.Peers === '-' ? '—' : t.Peers, true)}
          ${detail('Software', t.Codebase === '-' ? 'Unknown' : t.Codebase)}
          ${detail('Observatory grade', t['Observatory Grade'] === '-' ? '—' : t['Observatory Grade'])}
          ${detail('Ratio required', t.Ratio === '-' ? '—' : t.Ratio)}
          ${detail('Ratio difficulty', t['Ratio Diff'] === '-' ? '—' : t['Ratio Diff'])}
          ${detail('Freeleech', t.Freeleech === '-' ? '—' : t.Freeleech)}
          ${detail('Bonus points', t.Points === '-' ? '—' : t.Points)}
          ${detail('Hit & Run', t['Hit & Run'] === '-' ? '—' : t['Hit & Run'])}
          ${detail('Founded', t.Birthdate === '-' ? '—' : t.Birthdate)}
          ${detail('Join methods', t.Join === '-' ? '—' : t.Join)}
          ${detail('Join difficulty', t['Join Diff'] === '-' ? '—' : t['Join Diff'])}
          ${detail('Stats updated', t.Updated === '-' ? '—' : t.Updated, true)}
          ${detail('Record verified', t.Verified === '-' ? '—' : t.Verified, true)}
          ${detail('Source links', String(t.Sources.length), true)}
        </div>
      </div>
      ${t.Notes ? `<div class="drawer-section"><h3>Research note</h3><p class="drawer-note">${esc(t.Notes)}</p></div>` : ''}
      <div class="drawer-section">
        <h3>Sources</h3>
        <ul class="source-list">
          ${t.Sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.label || s.url)}</a><span>${esc(s.date || 'undated')}${s.note ? ` · ${esc(s.note)}` : ''}</span></li>`).join('')}
        </ul>
      </div>
      <div class="drawer-actions">
        <button type="button" class="btn btn--primary" data-drawer-compare="${esc(t.Name)}" ${!selected && state.compare.length >= 4 ? 'disabled' : ''}>${selected ? 'Remove from compare' : 'Add to compare'}</button>
        <button type="button" class="btn btn--ghost" data-close-drawer>Close</button>
      </div>`;
    drawer.hidden = false;
    backdrop.hidden = false;
    requestAnimationFrame(() => drawer.classList.add('is-open'));
    document.body.classList.add('overlay-open');
    const closeBtn = $('#closeDrawerBtn');
    if (closeBtn) closeBtn.focus();
  }

  function closeDrawer() {
    const drawer = $('#detailDrawer');
    if (!drawer || drawer.hidden) return;
    drawer.classList.remove('is-open');
    $('#filterBackdrop').hidden = true;
    document.body.classList.remove('overlay-open');
    window.setTimeout(() => { drawer.hidden = true; }, 260);
    if (state.lastFocus && typeof state.lastFocus.focus === 'function') state.lastFocus.focus();
  }

  /* ---------- Compare modal ---------- */

  function toggleCompare(name) {
    if (state.compare.includes(name)) {
      state.compare = state.compare.filter((n) => n !== name);
    } else if (state.compare.length >= 4) {
      showToast('You can compare up to four trackers at once.');
      return;
    } else {
      state.compare = [...state.compare, name];
    }
    refreshCompareRows();
    if (!$('#detailDrawer').hidden) openDrawer(name);
  }

  function openCompare() {
    if (state.compare.length < 2) return;
    state.lastFocus = document.activeElement;
    renderCompare();
    const modal = $('#compareModal');
    modal.hidden = false;
    document.body.classList.add('overlay-open');
    const close = $('#closeCompareBtn');
    if (close) close.focus();
  }

  function closeCompare() {
    const modal = $('#compareModal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.classList.remove('overlay-open');
    if (state.lastFocus && typeof state.lastFocus.focus === 'function') state.lastFocus.focus();
  }

  const COMPARE_ROWS = [
    ['Abbreviation', (t) => t.Abbreviation],
    ['Categories', (t) => t.Categories.join(', ')],
    ['Languages', (t) => t.Languages.join(', ') || '—'],
    ['Regions', (t) => t.Regions.join(', ') || '—'],
    ['Software', (t) => t.Codebase === '-' ? 'Unknown' : t.Codebase],
    ['Observatory grade', (t) => t['Observatory Grade']],
    ['Users', (t) => t.Users],
    ['Torrents', (t) => t.Torrents],
    ['Peers', (t) => t.Peers],
    ['Ratio required', (t) => t.Ratio],
    ['Ratio difficulty', (t) => t['Ratio Diff']],
    ['Freeleech', (t) => t.Freeleech],
    ['Bonus points', (t) => t.Points],
    ['Hit & Run', (t) => t['Hit & Run']],
    ['Founded', (t) => t.Birthdate],
    ['Join methods', (t) => t.Join],
    ['Join difficulty', (t) => t['Join Diff']],
    ['Stats updated', (t) => t.Updated],
    ['Record verified', (t) => t.Verified],
    ['Research note', (t) => t.Notes || '—'],
    ['Sources', (t) => `${t.Sources.length} reference${t.Sources.length === 1 ? '' : 's'}`]
  ];

  function renderCompare() {
    const body = $('#compareBody');
    if (!body) return;
    const chosen = state.compare.map((name) => state.trackers.find((t) => t.Name === name)).filter(Boolean);
    if (chosen.length < 2) {
      body.innerHTML = '<div class="compare-empty"><strong>Select at least two trackers</strong>Use the checkboxes in the tracker table to add up to four trackers.</div>';
      return;
    }
    const header = chosen.map((t) => `<th scope="col">${esc(t.Name)}<button type="button" class="remove-compare" data-remove-compare="${esc(t.Name)}" aria-label="Remove ${esc(t.Name)} from comparison">×</button><div class="name-btn__abbr">${esc(t.Abbreviation !== '-' ? t.Abbreviation : 'no abbreviation')}</div></th>`).join('');
    const rows = COMPARE_ROWS.map(([label, getter]) => {
      const values = chosen.map((t) => String(getter(t) ?? '—'));
      const allSame = values.every((v) => v === values[0]);
      const cells = values.map((v) => `<td class="${allSame ? '' : 'is-diff'}">${esc(v)}</td>`).join('');
      return `<tr><th scope="row">${esc(label)}</th>${cells}</tr>`;
    }).join('');
    body.innerHTML = `<div class="compare-table-wrap"><table class="compare-table"><thead><tr><th scope="col">Property</th>${header}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }

  function removeCompare(name) {
    state.compare = state.compare.filter((n) => n !== name);
    if (state.compare.length < 2) {
      closeCompare();
      showToast('Comparison needs at least two trackers.');
    } else {
      renderCompare();
    }
    refreshCompareRows();
  }

  /* ---------- Toast ---------- */

  let toastTimer = null;
  function showToast(message) {
    const toast = $('#toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('is-visible');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2600);
  }

  /* ---------- Mobile filters ---------- */

  function openFilters() {
    const panel = $('#filtersPanel');
    const backdrop = $('#filterBackdrop');
    if (!panel) return;
    panel.classList.add('is-open');
    if (backdrop) backdrop.hidden = false;
    document.body.classList.add('overlay-open');
    const close = $('#closeFiltersBtn');
    if (close) close.focus();
  }

  function closeFilters() {
    const panel = $('#filtersPanel');
    const backdrop = $('#filterBackdrop');
    if (!panel || !panel.classList.contains('is-open')) return;
    panel.classList.remove('is-open');
    if (backdrop) backdrop.hidden = true;
    document.body.classList.remove('overlay-open');
  }

  /* ---------- Events ---------- */

  function bindEvents() {
    const search = $('#searchInput');
    if (search) {
      search.addEventListener('input', () => {
        state.search = search.value;
        applyFilters();
      });
    }

    const categoryFilter = $('#categoryFilter');
    if (categoryFilter) {
      categoryFilter.addEventListener('change', (e) => {
        const input = e.target.closest('input[type="checkbox"]');
        if (!input) return;
        if (input.checked) state.categories.add(input.value);
        else state.categories.delete(input.value);
        applyFilters();
      });
    }

    for (const [id, key] of Object.entries(FILTER_IDS)) {
      const el = $('#' + id);
      if (!el) continue;
      el.addEventListener('change', () => {
        state.filters[key] = el.value;
        applyFilters();
      });
    }

    const resetTop = $('#resetFiltersTop');
    if (resetTop) resetTop.addEventListener('click', resetFilters);
    const clearBtn = $('#clearFiltersBtn');
    if (clearBtn) clearBtn.addEventListener('click', resetFilters);

    const activeFilters = $('#activeFilters');
    if (activeFilters) {
      activeFilters.addEventListener('click', (e) => {
        const catBtn = e.target.closest('[data-remove-category]');
        if (catBtn) {
          const cat = catBtn.dataset.removeCategory;
          state.categories.delete(cat);
          $$('#categoryFilter input').forEach((input) => { if (input.value === cat) input.checked = false; });
          applyFilters();
          return;
        }
        const filterBtn = e.target.closest('[data-remove-filter]');
        if (filterBtn) {
          const key = filterBtn.dataset.removeFilter;
          state.filters[key] = '';
          const id = Object.keys(FILTER_IDS).find((k) => FILTER_IDS[k] === key);
          if (id) {
            const el = $('#' + id);
            if (el) el.value = '';
          }
          applyFilters();
        }
      });
    }

    const headRow = $('#tableHeadRow');
    if (headRow) {
      headRow.addEventListener('click', (e) => {
        const btn = e.target.closest('.sort-btn');
        if (!btn) return;
        const key = btn.dataset.sort;
        if (state.sortKey === key) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
        else { state.sortKey = key; state.sortDir = 'asc'; }
        applyFilters();
      });
    }

    const tbody = $('#tableBody');
    if (tbody) {
      tbody.addEventListener('click', (e) => {
        const cb = e.target.closest('.compare-check');
        if (cb) {
          e.stopPropagation();
          return;
        }
        const openBtn = e.target.closest('[data-open-details]');
        if (openBtn) {
          e.stopPropagation();
          openDrawer(openBtn.dataset.openDetails);
          return;
        }
        const row = e.target.closest('tr[data-name]');
        if (row) openDrawer(row.dataset.name);
      });
      tbody.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (e.target.closest('input, button')) return;
        const row = e.target.closest('tr[data-name]');
        if (row) {
          e.preventDefault();
          openDrawer(row.dataset.name);
        }
      });
      tbody.addEventListener('change', (e) => {
        const cb = e.target.closest('.compare-check');
        if (cb) {
          e.stopPropagation();
          toggleCompare(cb.dataset.compare);
        }
      });
    }

    const closeDrawerBtn = $('#closeDrawerBtn');
    if (closeDrawerBtn) closeDrawerBtn.addEventListener('click', closeDrawer);
    const drawerBody = $('#drawerBody');
    if (drawerBody) {
      drawerBody.addEventListener('click', (e) => {
        const compareBtn = e.target.closest('[data-drawer-compare]');
        if (compareBtn) {
          toggleCompare(compareBtn.dataset.drawerCompare);
          return;
        }
        if (e.target.closest('[data-close-drawer]')) closeDrawer();
      });
    }

    const openCompareBtn = $('#openCompareBtn');
    if (openCompareBtn) openCompareBtn.addEventListener('click', openCompare);
    const closeCompareBtn = $('#closeCompareBtn');
    if (closeCompareBtn) closeCompareBtn.addEventListener('click', closeCompare);
    $$('[data-close-compare]').forEach((el) => el.addEventListener('click', closeCompare));
    const compareBody = $('#compareBody');
    if (compareBody) {
      compareBody.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-remove-compare]');
        if (btn) removeCompare(btn.dataset.removeCompare);
      });
    }

    const openFiltersBtn = $('#openFiltersBtn');
    if (openFiltersBtn) openFiltersBtn.addEventListener('click', openFilters);
    const closeFiltersBtn = $('#closeFiltersBtn');
    if (closeFiltersBtn) closeFiltersBtn.addEventListener('click', closeFilters);
    const filterBackdrop = $('#filterBackdrop');
    if (filterBackdrop) {
      filterBackdrop.addEventListener('click', () => {
        if ($('#filtersPanel').classList.contains('is-open')) closeFilters();
        else closeDrawer();
      });
    }

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!$('#compareModal').hidden) closeCompare();
        else if (!$('#detailDrawer').hidden) closeDrawer();
        else closeFilters();
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (search) search.focus();
      }
    });
  }

  /* ---------- Boot ---------- */

  async function init() {
    setupTheme();
    let trackersData;
    try {
      const res = await fetch('./trackers.json');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      trackersData = await res.json();
    } catch (err) {
      const tbody = $('#tableBody');
      if (tbody) tbody.innerHTML = '<tr><td class="empty-cell" colspan="16"><strong>Could not load tracker data</strong>Serve this folder over HTTP and reload. The page cannot read trackers.json from a file:// URL in most browsers.</td></tr>';
      const count = $('#resultCount');
      if (count) count.textContent = 'Dataset failed to load.';
      console.error('Failed to load trackers.json:', err);
      return;
    }

    state.meta = trackersData.meta || {};
    state.trackers = parseTrackers(trackersData);

    try {
      const jres = await fetch('./trackers2.json');
      if (jres.ok) state.jackett = await jres.json();
    } catch {}

    setupFilters();
    renderTableHead();
    renderHero();
    renderInsights();
    bindEvents();
    applyFilters();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
