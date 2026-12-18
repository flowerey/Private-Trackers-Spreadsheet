'use strict';

/**
 * One-time, repeatable migration script for trackers.json.
 * Applies removals, research updates, additions, category normalization,
 * and source references. Run with: bun run scripts/migrate.js
 */

const fs = require('fs');
const path = require('path');
const { normalizeTracker, canonicalKey } = require('../lib/tracker-normalize');
const { normalizeLegacyType, formatType, sortCategories } = require('../lib/category-normalize');
const aliases = require('../config/tracker-aliases.json');

const ROOT = path.join(__dirname, '..');
const TRACKERS_PATH = path.join(ROOT, 'trackers.json');
const REPORT_PATH = path.join(ROOT, 'reports', 'migration-report.json');
const VERIFIED_DATE = '2026-12-18';
const BASELINE_SOURCE = {
  url: 'https://github.com/HDVinnie/Private-Trackers-Spreadsheet',
  label: 'HDVinnie Private Trackers Spreadsheet',
  note: 'Baseline community statistics snapshot.'
};

function source(url, label, date, note) {
  const s = { url, label, date };
  if (note) s.note = note;
  return s;
}

const researchSources = {
  'C411': [
    source('https://trackersignup.org/posts/324-c411', 'TrackerSignup C411 statistics post', '2026-11-15'),
    source('https://sdedikool.fr/guides/trackers-prives-francais', 'SdediKool French private trackers status guide', '2026-12-12')
  ],
  'DigitalCore': [
    source('https://trackersignup.org/posts/356-digitalcore', 'TrackerSignup DigitalCore statistics post', '2026-12-10'),
    source('https://www.reddit.com/r/OpenSignups/comments/1yh37n6/digitalcoreclub/', 'r/OpenSignups DigitalCore post', '2026-12-10')
  ],
  'Orpheus': [
    source('https://discuss.erk.gg/t/ops-orpheus-network/14', 'Orpheus Network community statistics post', '2026-04-22')
  ],
  'Redacted': [
    source('https://discuss.erk.gg/t/red-redacted-the-music-torrent-tracker-explained/13', 'Redacted community overview', '2026-04-30'),
    source('https://discuss.erk.gg/t/ops-orpheus-network/14', 'Orpheus Network community statistics post', '2026-04-22')
  ],
  'SpeedApp': [
    source('https://www.reddit.com/r/OpenSignups/new', 'r/OpenSignups SpeedApp post', '2026-10-16')
  ],
  'CarPT': [
    source('https://www.reddit.com/r/OpenSignups/comments/1wq2q3t/carpt_chinese_general_tracker_opensignups_until/', 'r/OpenSignups CarPT post', '2026-10-01')
  ],
  'AvistaZ': [
    source('https://trackersignup.org/posts/154-avistaz', 'TrackerSignup AvistaZ statistics post', '2026-02-27')
  ],
  'HD-Torrents': [
    source('https://trackersignup.org/posts/217-hd-torrents', 'TrackerSignup HD-Torrents statistics post', '2026-04-26')
  ],
  'TorrentLeech': [
    source('https://www.reddit.com/r/OpenSignups/comments/1vha34l/torrentleechorg_opens_signups/', 'r/OpenSignups TorrentLeech post', '2026-11-21')
  ],
  'BTSCHOOL': [
    source('https://opensignup.xyz/posts/81-btschool', 'OpenSignup BTSCHOOL statistics post', '2025-12-31')
  ],
  'Torrenteros': [
    source('https://opensignup.xyz/posts/219-torrenteros', 'OpenSignup Torrenteros statistics post', '2026-04-28'),
    source('https://www.reddit.com/r/trackers/comments/1xl63jo/november_2026_tracker_events_master_list/', 'r/trackers November 2026 tracker events list', '2026-11-22')
  ],
  'SceneTime': [
    source('https://www.reddit.com/r/OpenSignups/comments/1s4yi7r/scene_timecom_signups_now_open/', 'r/OpenSignups SceneTime post', '2026-06-30')
  ],
  'V3X': [
    source('https://sdedikool.fr/trackers/v3x', 'SdediKool V3X tracker page', '2026-12-12'),
    source('https://trackersignup.org/posts/346-v3x', 'TrackerSignup V3X statistics post (conflicting figures)', '2026-11-29')
  ],
  'DesiTorrents': [
    source('https://www.reddit.com/r/trackers/comments/1xl63jo/november_2026_tracker_events_master_list/', 'r/trackers November 2026 tracker events list', '2026-11-22')
  ],
  'Libble': [
    source('https://www.reddit.com/r/trackers/comments/1xl63jo/november_2026_tracker_events_master_list/', 'r/trackers November 2026 tracker events list', '2026-11-22')
  ],
  'OnlyEncodes+': [
    source('https://trackersignup.org/', 'TrackerSignup open application listing', '2026-12-18')
  ],
  'DarkPeers': [
    source('https://www.reddit.com/r/trackers/comments/1pp66kv/changes_to_darkpeers_due_to_recent_events', 'r/trackers DarkPeers update', '2026-08-09'),
    source('https://trackersignup.org/trackers/darkpeers', 'TrackerSignup DarkPeers listing', '2026-12-18')
  ],
  'DanishBytes': [
    source('https://www.reddit.com/r/OpenSignups/comments/1rcii7f/danishbytes_open_signups', 'r/OpenSignups DanishBytes post', '2026-02-23')
  ],
  'Unwalled': [
    source('https://www.reddit.com/r/trackers/comments/1yfqeod', 'r/trackers Unwalled update', '2026-12-18')
  ],
  'seedpool': [
    source('https://trackersignup.org/posts/286-seedpool', 'TrackerSignup seedpool statistics post', '2026-08-23'),
    source('https://opentrackers.org/seedpool', 'OpenTrackers seedpool listing', '2026-12-18')
  ],
  'Abnormal': [
    source('https://sdedikool.fr/guides/trackers-prives-francais', 'SdediKool French private trackers status guide', '2026-12-12')
  ],
  'AstraTorrent': [
    source('https://sdedikool.fr/guides/trackers-prives-francais', 'SdediKool French private trackers status guide', '2026-12-12')
  ],
  'Gemini Tracker': [
    source('https://sdedikool.fr/guides/trackers-prives-francais', 'SdediKool French private trackers status guide', '2026-12-12')
  ],
  'Generation Free': [
    source('https://sdedikool.fr/guides/trackers-prives-francais', 'SdediKool French private trackers status guide', '2026-12-12')
  ],
  'HD-Forever': [
    source('https://sdedikool.fr/guides/trackers-prives-francais', 'SdediKool French private trackers status guide', '2026-12-12')
  ],
  'Le Saloon': [
    source('https://sdedikool.fr/guides/trackers-prives-francais', 'SdediKool French private trackers status guide', '2026-12-12')
  ],
  'Nostradamus': [
    source('https://sdedikool.fr/guides/trackers-prives-francais', 'SdediKool French private trackers status guide', '2026-12-12')
  ],
  'The Old School': [
    source('https://sdedikool.fr/guides/trackers-prives-francais', 'SdediKool French private trackers status guide', '2026-12-12')
  ],
  'YggReborn': [
    source('https://sdedikool.fr/guides/trackers-prives-francais', 'SdediKool French private trackers status guide', '2026-12-12')
  ]
};

// Metadata updates (stats, join methods, notes, verification dates).
const updates = {
  'DigitalCore': {
    Users: '23,135', Torrents: '2,767,893', Peers: '1,718,249', Updated: '2026-12-10',
    Notes: 'Torrent count includes 549,193 active torrents; 23,135 registered accounts.'
  },
  'Orpheus': {
    Users: '20,154', Torrents: '2,270,411', Peers: '8,515,483', Updated: '2026-04-22',
    Notes: '20,154 enabled accounts against a 20,000 user cap; 8,504,925 seeders and 10,558 leechers.'
  },
  'Redacted': {
    Torrents: '4,000,000', Updated: '2026-04-30',
    Notes: 'Torrent count is approximate (~4M releases, nearly 2M releases) from April 2026. User and peer counts are earlier snapshots.'
  },
  'SpeedApp': {
    Users: '336,000', Torrents: '113,198', Peers: '400,259', Updated: '2026-10-16',
    Notes: '336,000 registered and 38,973 active accounts; 84,079 active torrents of 113,198 total.'
  },
  'CarPT': {
    Users: '23,272', Torrents: '200,000', Peers: '-', Updated: '2026-10-01',
    Notes: 'Torrent count is approximate (~200,000). 198,490 seeders reported; total peers not published.'
  },
  'AvistaZ': {
    Users: '88,380', Torrents: '127,402', Peers: '982,702', Updated: '2026-02-27',
    Notes: '971,677 seeders and 11,025 leechers.'
  },
  'HD-Torrents': {
    Users: '20,000', Torrents: '419,000', Updated: '2026-04-26',
    Notes: 'User and torrent counts from April 2026; peer count is from the November 2025 snapshot.'
  },
  'TorrentLeech': {
    Torrents: '2,275,204', Updated: '2026-11-21',
    Notes: '2,275,204 total torrents (928,740 active, 1,346,464 dead). User count is from the May 2025 snapshot.'
  },
  'BTSCHOOL': {
    Users: '40,390', Peers: '2,013,083', Updated: '2025-12-31',
    Notes: '40,390 of 45,000 account cap; peer figure from December 2025. Torrent count is from the November 2025 snapshot.'
  },
  'Torrenteros': {
    Users: '4,762', Torrents: '13,432', Peers: '17,707', Updated: '2026-11-22',
    Notes: 'Torrent count is the sum of November 2026 category totals (Movies 8,627; TV 3,973; Music 795; Concerts 37). Users and peers are from April 2026.'
  },
  'SceneTime': {
    Users: '30,252', Torrents: '290,876', Peers: '350,531', Updated: '2026-06-30',
    Notes: 'Figures from a spring 2026 open-signup post; exact observation date not published.'
  },
  'C411': {
    Users: '399,256', Torrents: '231,403', Peers: '7,856,887', Updated: '2026-11-15',
    Notes: '7,789,621 seeders and 67,266 leechers. Largest active French general tracker in December 2026.'
  },
  'V3X': {
    Notes: 'Conflicting community figures exist: TrackerSignup (29 Nov 2026) claims 19,000 users / 195,000 torrents, while SdediKool (12 Dec 2026) cites this September 2026 snapshot. Retained the dated snapshot.'
  },
  'DesiTorrents': {
    Join: 'Invite, Open', Notes: 'Open applications ran until 15 November 2026.'
  },
  'Libble': {
    Join: 'Invite, Open, Recruitment', Notes: 'Open registration windows ran in November 2026.'
  },
  'OnlyEncodes+': {
    Join: 'Application, Invite, Recruitment', Notes: 'Open application window closed 31 December 2026.'
  },
  'DarkPeers': {
    Join: 'Application, Invite, Open, Recruitment', Notes: 'Periodic open signup windows; applications open year-round.'
  },
  'DanishBytes': {
    Notes: 'Open signup window 23-28 February 2026 described by the tracker as likely its last.'
  },
  'Unwalled': {
    Notes: 'Moved to unwalled.me in late 2026; recruits from several trackers.'
  }
};

// New trackers with independently verifiable public figures.
const additions = [
  {
    Name: 'SeedCore', Abbreviation: 'SC', Codebase: 'UNIT3D', 'Observatory Grade': '-',
    Users: '17,342', Torrents: '45,422', Peers: '-', Ratio: '-', 'Ratio Diff': '-', Freeleech: 'Yes',
    Points: '-', 'Hit & Run': 'Yes', Birthdate: '-', Join: 'Application, Invite, Open', 'Join Diff': 'Easy',
    Updated: '2026-11-22', Verified: VERIFIED_DATE,
    Categories: ['Movies', 'TV', 'Music', 'Games', 'Adult', 'General'],
    Languages: ['Romanian', 'English'], Regions: ['Romania'],
    Notes: '15,928 active users out of 17,342 registered; 154,000+ active seeders. Relaunched as SeedCore in 2026; predecessor RoTorrent.info accounts remain valid. Freeleech includes automatic large-file freeleech, daily Happy Hour, and 24h personal freeleech for new accounts.',
    Sources: [
      source('https://trackersignup.org/posts/327-seedcore', 'TrackerSignup SeedCore statistics post', '2026-10-31'),
      source('https://www.reddit.com/r/OpenSignups/comments/1y6cqm4/seedcorenet_is_opening_registrations_until/', 'r/OpenSignups SeedCore announcement', '2026-11-22'),
      source('https://github.com/Jackett/Jackett/issues/16512', 'Jackett SeedCore indexer issue', '2026-01-23')
    ]
  },
  {
    Name: 'NightBloom', Abbreviation: 'NB', Codebase: 'UNIT3D', 'Observatory Grade': '-',
    Users: '1,100', Torrents: '10,150', Peers: '17,000', Ratio: '-', 'Ratio Diff': '-', Freeleech: '-',
    Points: '-', 'Hit & Run': 'Yes', Birthdate: '2026', Join: 'Invite, Open', 'Join Diff': 'Easy',
    Updated: '2026-12-03', Verified: VERIFIED_DATE,
    Categories: ['Movies', 'TV', 'Anime', 'Music', 'Games', 'Software', 'General'],
    Languages: ['English'], Regions: [],
    Notes: 'Peer count reported as active seeders. A later user comment claimed 1,420 users and 14,042 uploads (unverified). Open registration closed at the end of December 2026; minimum seed time 7 days.',
    Sources: [
      source('https://trackersignup.org/posts/353-nightbloom', 'TrackerSignup NightBloom statistics post', '2026-12-03'),
      source('https://www.invitehawk.com/topic/180880-open-nightbloom-general', 'InviteHawk NightBloom open registration post', '2026-11-18'),
      source('https://github.com/Jackett/Jackett/issues/17269', 'Jackett NightBloom indexer issue', '2026-11-14')
    ]
  },
  {
    Name: 'PolishTorrent', Abbreviation: 'PTT', Codebase: 'UNIT3D', 'Observatory Grade': '-',
    Users: '-', Torrents: '27,000', Peers: '-', Ratio: 'Yes', 'Ratio Diff': '-', Freeleech: 'Yes',
    Points: 'Yes', 'Hit & Run': 'Yes', Birthdate: '2025', Join: 'Invite, Open', 'Join Diff': 'Easy',
    Updated: '2026-11-15', Verified: VERIFIED_DATE,
    Categories: ['Movies', 'TV', 'General'], Languages: ['Polish'], Regions: ['Poland'],
    Notes: 'Torrent count is approximate from a November 2026 community post. A February 2025 review reported 2,000 users and 2,000 torrents; current user count is not published.',
    Sources: [
      source('https://www.reddit.com/r/trackers/comments/1xl63jo/november_2026_tracker_events_master_list/', 'r/trackers November 2026 tracker events list', '2026-11-22'),
      source('https://trackersignup.org/posts/361-polishtorrent', 'TrackerSignup PolishTorrent post', '2026-12-16'),
      source('https://www.invitehawk.com/topic/175030-polishtorrent-ptt-general-2025-review', 'InviteHawk PolishTorrent 2025 review', '2025-02-05')
    ]
  },
  {
    Name: 'Red Angel', Abbreviation: 'RA', Codebase: '-', 'Observatory Grade': '-',
    Users: '291', Torrents: '264', Peers: '608', Ratio: '-', 'Ratio Diff': '-', Freeleech: '-',
    Points: 'Yes', 'Hit & Run': 'Yes', Birthdate: '2026', Join: 'Open', 'Join Diff': 'Easy',
    Updated: '2026-11-12', Verified: VERIFIED_DATE,
    Categories: ['Movies', 'TV', 'Music', 'Games', 'Software', 'Books', 'Adult', 'General'],
    Languages: ['Hungarian', 'English'], Regions: ['Hungary'],
    Notes: '264 approved torrents; 608 active seeding peers and 1 leecher. Seed 24 cumulative hours within 7 days after download.',
    Sources: [
      source('https://www.reddit.com/r/OpenedSignups/comments/1xubll8/red_angel_hungarian_english_general_open/', 'r/OpenedSignups Red Angel post', '2026-11-12'),
      source('https://github.com/Jackett/Jackett/issues/17250', 'Jackett Red Angel indexer issue', '2026-11-02')
    ]
  },
  {
    Name: 'CzTeam', Abbreviation: 'CZT', Codebase: 'Custom', 'Observatory Grade': '-',
    Users: '8,034', Torrents: '16,879', Peers: '35,167', Ratio: 'Yes', 'Ratio Diff': 'Easy', Freeleech: '-',
    Points: 'Yes', 'Hit & Run': 'Yes', Birthdate: '2026', Join: 'Invite, Open', 'Join Diff': 'Easy',
    Updated: '2026-10-24', Verified: VERIFIED_DATE,
    Categories: ['Movies', 'TV', 'Games', 'General'], Languages: ['Romanian', 'English'], Regions: ['Romania'],
    Notes: 'Peer count reported as seeders. Minimum ratio 0.5; 72-hour seed requirement; H&R rules apply. Relaunch/successor of CZone.',
    Sources: [
      source('https://www.reddit.com/r/OpenSignups/comments/1xe6y4m/open_signup_czteam_general_private_tracker/', 'r/OpenSignups CzTeam post', '2026-10-24'),
      source('https://www.reddit.com/r/OpenSignups/comments/1x3agr9/romanian_tracker_czteam_movies_tv_shows_4k_join_us/', 'r/OpenSignups CzTeam launch post', '2026-10-11'),
      source('https://czteam.me/faq.php', 'CzTeam FAQ', '2026-10-24')
    ]
  },
  {
    Name: 'RetroMoviesClub', Abbreviation: 'RMC', Codebase: 'UNIT3D', 'Observatory Grade': '-',
    Users: '8,000', Torrents: '41,000', Peers: '135,000', Ratio: 'Yes', 'Ratio Diff': 'Easy', Freeleech: '-',
    Points: '-', 'Hit & Run': 'Yes', Birthdate: '2026', Join: 'Application', 'Join Diff': 'Easy',
    Updated: '2026-12-10', Verified: VERIFIED_DATE,
    Categories: ['Movies'], Languages: ['English'], Regions: [],
    Notes: 'Approximate figures from a December 2026 announcement. Classic movies released before 2000 only; global ratio 0.4; minimum seed time 48 hours.',
    Sources: [
      source('https://www.reddit.com/r/OpenSignups/comments/1ym9ach/retro_movies_club_rmc_open_application/', 'r/OpenSignups RetroMoviesClub post', '2026-12-10'),
      source('https://opensignup.xyz/posts/195-retro-movies-club', 'OpenSignup RetroMoviesClub early post', '2026-03-30'),
      source('https://github.com/Jackett/Jackett/issues/16720', 'Jackett RetroMoviesClub indexer issue', '2026-03-30')
    ]
  },
  {
    Name: 'Luminarr', Abbreviation: 'LUME', Codebase: 'UNIT3D', 'Observatory Grade': '-',
    Users: '4,218', Torrents: '62,534', Peers: '307,563', Ratio: 'Yes', 'Ratio Diff': 'Easy', Freeleech: 'Yes',
    Points: 'Yes', 'Hit & Run': 'Yes', Birthdate: '2026', Join: 'Application, Invite', 'Join Diff': 'Easy',
    Updated: '2026-06-14', Verified: VERIFIED_DATE,
    Categories: ['Movies', 'TV'], Languages: ['English'], Regions: [],
    Notes: '307,234 seeders and 329 leechers. First public listing in January 2026; exact launch date unknown. Global ratio 0.6; minimum seed time 72 hours.',
    Sources: [
      source('https://opensignup.xyz/posts/258-luminarr', 'OpenSignup Luminarr statistics post', '2026-06-14'),
      source('https://github.com/Jackett/Jackett/issues/16509', 'Jackett Luminarr indexer issue', '2026-01-22')
    ]
  },
  {
    Name: 'DreadVault', Abbreviation: 'DV', Codebase: 'UNIT3D', 'Observatory Grade': '-',
    Users: '287', Torrents: '143', Peers: '-', Ratio: '-', 'Ratio Diff': '-', Freeleech: 'Yes',
    Points: 'Yes', 'Hit & Run': 'Yes', Birthdate: '2026', Join: 'Open', 'Join Diff': 'Easy',
    Updated: '2026-08-23', Verified: VERIFIED_DATE,
    Categories: ['Movies', 'TV', 'Anime', 'Music', 'Books', 'Audiobooks'], Languages: ['English'], Regions: [],
    Notes: 'Horror-focused tracker with 143 torrents / 1.64 TiB at the August 2026 snapshot. 5-day seed requirement; global freeleech ran 24-31 December 2026.',
    Sources: [
      source('https://opensignup.xyz/posts/287-dreadvault', 'OpenSignup DreadVault statistics post', '2026-08-23'),
      source('https://www.reddit.com/r/OpenedSignups/comments/1wamhsy/dreadvault_horror_based_tracker_open_signup/', 'r/OpenedSignups DreadVault post', '2026-08-23'),
      source('https://www.reddit.com/r/Filelist_Invites/comments/1yj3bby', 'Reddit DreadVault update', '2026-12-18')
    ]
  },
  {
    Name: '0DayFiles', Abbreviation: '0DF', Codebase: 'UNIT3D', 'Observatory Grade': '-',
    Users: '3,000', Torrents: '31,500', Peers: '-', Ratio: 'Yes', 'Ratio Diff': 'Easy', Freeleech: 'Yes',
    Points: 'Yes', 'Hit & Run': 'Yes', Birthdate: '2026', Join: 'Invite, Open', 'Join Diff': 'Easy',
    Updated: '2026-10-15', Verified: VERIFIED_DATE,
    Categories: ['Movies', 'TV', 'Anime', 'Music', 'Games', 'Software', 'Books', 'General'],
    Languages: ['English'], Regions: [],
    Notes: 'Figures are approximate (3,000+ members, 31,500+ torrents) from an October 2026 announcement. Minimum seed time 7 days or ratio 1:1.',
    Sources: [
      source('https://www.reddit.com/r/OpenedSignups/comments/1wqtdv4/0dayfiles/', 'r/OpenedSignups 0DayFiles post', '2026-10-15'),
      source('https://www.invitehawk.com/topic/180485-0dayfiles-general-0day-release-tracker-open-registration', 'InviteHawk 0DayFiles post', '2026-09-26')
    ]
  },
  {
    Name: 'VietMediaF', Abbreviation: 'VMF', Codebase: 'UNIT3D', 'Observatory Grade': '-',
    Users: '434', Torrents: '7,604', Peers: '6,338', Ratio: 'Yes', 'Ratio Diff': 'Easy', Freeleech: '-',
    Points: 'Yes', 'Hit & Run': 'Yes', Birthdate: '2026', Join: 'Application, Invite', 'Join Diff': 'Easy',
    Updated: '2026-07-24', Verified: VERIFIED_DATE,
    Categories: ['Movies', 'TV', 'Music', 'Comics', 'General'], Languages: ['Vietnamese'], Regions: ['Vietnam'],
    Notes: '6,327 seeders and 11 leechers. Minimum ratio 0.4; minimum seed time 7 days; open registration ended 24 July 2026.',
    Sources: [
      source('https://www.invitehawk.com/topic/179917-open-vietmediaf-general', 'InviteHawk VietMediaF post', '2026-07-11'),
      source('https://github.com/Jackett/Jackett/issues/16629', 'Jackett VietMediaF indexer issue', '2026-02-27')
    ]
  },
  {
    Name: 'Zenith', Abbreviation: 'ZNTH', Codebase: 'UNIT3D', 'Observatory Grade': '-',
    Users: '248', Torrents: '46,957', Peers: '75,656', Ratio: 'Yes', 'Ratio Diff': 'Easy', Freeleech: '-',
    Points: '-', 'Hit & Run': 'Yes', Birthdate: '2026', Join: 'Application, Invite', 'Join Diff': 'Easy',
    Updated: '2026-06-26', Verified: VERIFIED_DATE,
    Categories: ['Movies', 'TV', 'Music', 'Books', 'Audiobooks', 'Games', 'Software', 'General'],
    Languages: ['English'], Regions: [],
    Notes: '75,403 seeders and 253 leechers. Global ratio 0.69; minimum seed time 3 days.',
    Sources: [
      source('https://www.reddit.com/r/trackers/comments/1xl63jo/november_2026_tracker_events_master_list/', 'r/trackers tracker events list (Zenith events)', '2026-11-22'),
      source('https://znth.cx/events/6', 'Zenith events page', '2026-11-22')
    ]
  },
  {
    Name: 'TmGHuB', Abbreviation: 'TH', Codebase: '-', 'Observatory Grade': '-',
    Users: '1,827', Torrents: '6,976', Peers: '12,412', Ratio: '-', 'Ratio Diff': '-', Freeleech: '-',
    Points: '-', 'Hit & Run': '-', Birthdate: '-', Join: 'Application', 'Join Diff': 'Easy',
    Updated: '2026-11-22', Verified: VERIFIED_DATE,
    Categories: ['Movies', 'TV', 'Music', 'General'], Languages: ['English'], Regions: ['India'],
    Notes: '12,257 seeders and 155 leechers; seed size 31.33 TiB. Open applications in November 2026.',
    Sources: [
      source('https://www.reddit.com/r/trackers/comments/1xl63jo/november_2026_tracker_events_master_list/', 'r/trackers November 2026 tracker events list', '2026-11-22'),
      source('https://tmghub.org/index?page=apply', 'TmGHuB application page', '2026-11-22')
    ]
  },
  {
    Name: 'TeamFlix', Abbreviation: 'TF', Codebase: 'UNIT3D', 'Observatory Grade': '-',
    Users: '-', Torrents: '730', Peers: '-', Ratio: 'Yes', 'Ratio Diff': '-', Freeleech: '-',
    Points: 'Yes', 'Hit & Run': 'Yes', Birthdate: '2026', Join: 'Invite', 'Join Diff': 'Moderate',
    Updated: '2026-03-16', Verified: VERIFIED_DATE,
    Categories: ['Movies', 'TV', 'Anime', 'Music', 'Games', 'Software', 'Sports', 'General'],
    Languages: ['French'], Regions: ['France'],
    Notes: 'Early-stage snapshot: 730 torrents / 7.82 TiB in March 2026. Minimum seed time reported as 100 hours.',
    Sources: [
      source('https://opensignup.xyz/posts/181-teamflix', 'OpenSignup TeamFlix statistics post', '2026-03-16'),
      source('https://github.com/Jackett/Jackett/issues/16677', 'Jackett TeamFlix indexer issue', '2026-03-16'),
      source('https://www.invitehawk.com/topic/179487-teamflix-general-2026-review', 'InviteHawk TeamFlix review', '2026-05-02')
    ]
  },
  {
    Name: 'HDSky', Abbreviation: 'HDSky', Codebase: 'NexusPHP', 'Observatory Grade': '-',
    Users: '39,000', Torrents: '244,000', Peers: '-', Ratio: 'Yes', 'Ratio Diff': '-', Freeleech: '-',
    Points: '-', 'Hit & Run': '-', Birthdate: '-', Join: 'Invite', 'Join Diff': 'Tough',
    Updated: VERIFIED_DATE, Verified: VERIFIED_DATE,
    Categories: ['Movies', 'TV'], Languages: ['Chinese'], Regions: ['China'],
    Notes: 'Figures from a January 2026 public review; exact observation date not published. Established Chinese HD tracker.',
    Sources: [
      source('https://t0rrentinvites.com/showthread.php?tid=13288', 'Public HDSky review (January 2026)', '2026-01-15')
    ]
  },
  {
    Name: 'Cinemageddon', Abbreviation: 'CG', Codebase: '-', 'Observatory Grade': '-',
    Users: '28,500', Torrents: '203,000', Peers: '-', Ratio: 'Yes', 'Ratio Diff': '-', Freeleech: '-',
    Points: '-', 'Hit & Run': '-', Birthdate: '-', Join: 'Invite', 'Join Diff': 'Tough',
    Updated: VERIFIED_DATE, Verified: VERIFIED_DATE,
    Categories: ['Movies'], Languages: ['English'], Regions: [],
    Notes: 'Figures from a 2026 public review; exact observation date not published. Cult, B-movie and obscure film tracker.',
    Sources: [
      source('https://www.invitehawk.com/topic/178311-cinemageddon-cg-movies-2026-review', 'InviteHawk Cinemageddon 2026 review', '2026-06-30')
    ]
  },
  {
    Name: 'LosslessClub', Abbreviation: '-', Codebase: '-', 'Observatory Grade': '-',
    Users: '20,772', Torrents: '60,632', Peers: '121,111', Ratio: 'Yes', 'Ratio Diff': '-', Freeleech: '-',
    Points: '-', 'Hit & Run': '-', Birthdate: '-', Join: 'Invite', 'Join Diff': 'Tough',
    Updated: VERIFIED_DATE, Verified: VERIFIED_DATE,
    Categories: ['Music'], Languages: ['Russian'], Regions: ['Russia'],
    Notes: 'Official homepage statistics: 20,772 registered users, 60,632 releases, and 121,111 active connections.',
    Sources: [
      source('http://losslessclub.com/', 'LosslessClub official homepage statistics', '2026-12-18')
    ]
  },
  {
    Name: 'AsianDVDClub', Abbreviation: 'ADC', Codebase: '-', 'Observatory Grade': '-',
    Users: '7,996', Torrents: '5,058', Peers: '-', Ratio: 'Yes', 'Ratio Diff': '-', Freeleech: '-',
    Points: '-', 'Hit & Run': '-', Birthdate: '-', Join: 'Invite', 'Join Diff': 'Tough',
    Updated: VERIFIED_DATE, Verified: VERIFIED_DATE,
    Categories: ['Movies'], Languages: ['English'], Regions: ['Asia'],
    Notes: 'Figures from a 2026 public review; exact observation date not published. Relaunched tracker; a 2019 review reported 89,923 torrents.',
    Sources: [
      source('https://www.invitehawk.com/topic/178381-asiandvdclub-adc-dvd-bd-2026-review', 'InviteHawk AsianDVDClub 2026 review', '2026-06-30'),
      source('https://www.invitehawk.com/topic/104962-asiandvdclub-adc-dvdbd-2019-review', 'InviteHawk AsianDVDClub 2019 review', '2019-06-30')
    ]
  },
  {
    Name: 'PThome', Abbreviation: 'PTH', Codebase: 'NexusPHP', 'Observatory Grade': '-',
    Users: '20,000', Torrents: '40,000', Peers: '-', Ratio: 'Yes', 'Ratio Diff': '-', Freeleech: '-',
    Points: '-', 'Hit & Run': '-', Birthdate: '-', Join: 'Invite', 'Join Diff': 'Tough',
    Updated: VERIFIED_DATE, Verified: VERIFIED_DATE,
    Categories: ['Movies', 'TV', 'General'], Languages: ['Chinese'], Regions: ['China'],
    Notes: 'Figures from a 2025 public review; exact observation date not published.',
    Sources: [
      source('https://www.invitehawk.com/topic/174926-pthome-pth-general-2025-review', 'InviteHawk PThome 2025 review', '2025-06-30')
    ]
  }
];

function main() {
  const raw = JSON.parse(fs.readFileSync(TRACKERS_PATH, 'utf8'));
  const input = raw.trackers || [];
  const removed = [];
  const renamed = [];
  const unmappedTokens = new Set();

  // Remove closed/dead trackers and normalize a few legacy names.
  const active = [];
  for (const original of input) {
    if (aliases.removedTrackers[original.Name]) {
      removed.push({ Name: original.Name, reason: aliases.removedTrackers[original.Name] });
      continue;
    }
    const t = { ...original };
    if (t.Name === 'ClearJAV (API)') { t.Name = 'ClearJAV'; renamed.push('ClearJAV (API) -> ClearJAV'); }
    if (t.Name === 'NordicQuality (API)') { t.Name = 'NordicQuality'; renamed.push('NordicQuality (API) -> NordicQuality'); }
    active.push(t);
  }

  const byName = new Map(active.map((t) => [t.Name, t]));
  const updatedTrackers = [];

  // Apply research updates to existing records.
  for (const [name, fields] of Object.entries(updates)) {
    const t = byName.get(name);
    if (!t) continue;
    Object.assign(t, fields);
    t.Verified = VERIFIED_DATE;
    updatedTrackers.push(name);
  }

  // Attach research sources to every tracker that has them, even when only
  // status/join metadata (not statistics) was re-verified.
  for (const [name, sources] of Object.entries(researchSources)) {
    const t = byName.get(name);
    if (!t) continue;
    t.Verified = VERIFIED_DATE;
    const baselineDate = originalUpdated(t, input);
    const existing = Array.isArray(t.Sources) ? t.Sources : [];
    const urls = new Set(sources.map((s) => s.url));
    t.Sources = [
      { ...BASELINE_SOURCE, date: baselineDate },
      ...sources,
      ...existing.filter((s) => s.url !== BASELINE_SOURCE.url && !urls.has(s.url))
    ];
    if (!updatedTrackers.includes(name)) updatedTrackers.push(name);
  }

  // Add newly researched trackers if not already present.
  const added = [];
  for (const entry of additions) {
    if (byName.has(entry.Name)) continue;
    byName.set(entry.Name, { ...entry });
    added.push(entry.Name);
  }

  // Merge all records through normalization.
  const result = [];
  for (const t of byName.values()) {
    let normalized = { ...t };

    // Build categories/languages/regions from Type if not already present.
    if (!Array.isArray(normalized.Categories) || normalized.Categories.length === 0) {
      const parsed = normalizeLegacyType(normalized.Type, unmappedTokens);
      normalized.Categories = parsed.categories;
      normalized.Languages = Array.from(new Set([...(normalized.Languages || []), ...parsed.languages]));
      normalized.Regions = Array.from(new Set([...(normalized.Regions || []), ...parsed.regions]));
    }
    if (normalized.Categories.length === 0) normalized.Categories = ['Other'];
    normalized.Categories = sortCategories(normalized.Categories);

    // Ensure sources exist for every record.
    if (!Array.isArray(normalized.Sources) || normalized.Sources.length === 0) {
      normalized.Sources = [{ ...BASELINE_SOURCE, date: normalized.Updated || '-' }];
    }

    normalized.Type = formatType(normalized.Categories, normalized.Languages, normalized.Regions);
    normalized = normalizeTracker(normalized);
    // Rebuild Type after normalization (languages/regions/categories already sorted).
    normalized.Type = formatType(normalized.Categories, normalized.Languages, normalized.Regions);

    // Drop empty optional values for clean, consistent output.
    if (!normalized.Notes) delete normalized.Notes;
    if (!Array.isArray(normalized.Languages)) normalized.Languages = [];
    if (!Array.isArray(normalized.Regions)) normalized.Regions = [];
    result.push(normalized);
  }

  result.sort((a, b) => a.Name.localeCompare(b.Name, 'en', { sensitivity: 'base' }));

  const output = {
    meta: {
      schemaVersion: 2,
      taxonomyVersion: 1,
      curated: true,
      lastMigration: VERIFIED_DATE,
      trackerCount: result.length,
      source: 'Curated research dataset. Jackett metadata is stored separately in trackers2.json.'
    },
    trackers: result
  };

  fs.writeFileSync(TRACKERS_PATH, JSON.stringify(output, null, 2) + '\n', 'utf8');
  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, JSON.stringify({
    generatedAt: new Date().toISOString(),
    verifiedDate: VERIFIED_DATE,
    inputCount: input.length,
    outputCount: result.length,
    removed,
    renamed,
    updated: updatedTrackers.sort(),
    added: added.sort(),
    unmappedLegacyTokens: [...unmappedTokens].sort()
  }, null, 2) + '\n', 'utf8');

  console.log(`trackers.json: ${input.length} -> ${result.length}`);
  console.log(`removed: ${removed.length}, updated: ${updatedTrackers.length}, added: ${added.length}`);
  if (unmappedTokens.size) console.log('Unmapped legacy tokens:', [...unmappedTokens].join(', '));
}

function originalUpdated(updatedTracker, input) {
  const original = input.find((t) => t.Name === updatedTracker.Name);
  return original ? original.Updated : updatedTracker.Updated;
}

main();
