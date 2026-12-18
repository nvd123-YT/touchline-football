import fs from 'node:fs';
import { getJson, getText, pMap, withCache } from './http.mjs';
import { getLeagueNews, getNews, getNewsForSearch } from './news.mjs';

const SITE = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const WEB = 'https://site.web.api.espn.com/apis';
const CORE = 'https://sports.core.api.espn.com/v2/sports/soccer';
const CORE_V3 = 'https://sports.core.api.espn.com/v3/sports/soccer';

const LEAGUES = JSON.parse(
  fs.readFileSync(new URL('./data/leagues.json', import.meta.url), 'utf8'),
);
const LEAGUE_MAP = new Map(LEAGUES.map((league) => [league.slug, league]));

// Homepage order: the competitions most people open first.
const TOP_SLUGS = [
  'eng.1',
  'esp.1',
  'ita.1',
  'ger.1',
  'fra.1',
  'uefa.champions',
  'uefa.europa',
  'uefa.europa.conf',
  'eng.2',
  'eng.league_cup',
  'eng.fa',
  'esp.copa_del_rey',
  'ita.coppa_italia',
  'ger.dfb_pokal',
  'ned.1',
  'por.1',
  'bra.1',
  'bra.2',
  'arg.1',
  'usa.1',
  'mex.1',
  'ksa.1',
  'jpn.1',
  'tur.1',
  'sco.1',
  'bel.1',
  'aus.1',
  'eng.w.1',
  'esp.2',
  'ita.2',
  'ger.2',
  'fra.2',
  'uefa.wchampions',
  'conmebol.libertadores',
  'afc.champions',
  'caf.champions',
];
const TOP_INDEX = new Map(TOP_SLUGS.map((slug, index) => [slug, index]));

const SLUG_RE = /^[a-z0-9_.-]+$/i;
const ID_RE = /^[a-z0-9_-]+$/i;

/* ---------------------------------- dates --------------------------------- */

function todayYMD() {
  return new Date().toISOString().slice(0, 10).replace(/-/g, '');
}

function currentYear() {
  return new Date().getUTCFullYear();
}

function isValidYMD(value) {
  if (!/^\d{8}$/.test(String(value || ''))) return false;
  const year = Number(String(value).slice(0, 4));
  const month = Number(String(value).slice(4, 6));
  const day = Number(String(value).slice(6, 8));
  if (year < 1950 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function ymdToDash(ymd) {
  return `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
}

function shiftYMD(ymd, delta) {
  const year = Number(ymd.slice(0, 4));
  const month = Number(ymd.slice(4, 6));
  const day = Number(ymd.slice(6, 8));
  const date = new Date(Date.UTC(year, month - 1, day + delta));
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}${String(
    date.getUTCDate(),
  ).padStart(2, '0')}`;
}

/* --------------------------------- helpers -------------------------------- */

function bestLogo(logos) {
  if (!Array.isArray(logos) || !logos.length) return null;
  const preferred =
    logos.find((logo) => Array.isArray(logo.rel) && logo.rel.includes('default')) ||
    logos.find((logo) => Array.isArray(logo.rel) && logo.rel.includes('full')) ||
    logos[0];
  const href = preferred?.href || preferred?.url || null;
  return href ? String(href).replace(/^http:\/\//, 'https://') : null;
}

function hexColor(value) {
  if (!value) return null;
  const clean = String(value).replace('#', '').trim();
  return /^[0-9a-f]{3,8}$/i.test(clean) ? `#${clean}` : null;
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function uniqueBy(list, getKey) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const key = getKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

function fallbackLeague(slug) {
  const prettify = slug
    .split('.')
    .map((part) => part.replace(/[_-]+/g, ' '))
    .join(' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
  return {
    slug,
    name: prettify || slug,
    shortName: prettify || slug,
    abbreviation: '',
    isTournament: false,
    country: '',
    countryAbbr: '',
    flag: null,
    logo: null,
    season: null,
    seasonName: '',
  };
}

function getLeague(slug) {
  return LEAGUE_MAP.get(slug) || fallbackLeague(slug);
}

function seasonOptions(current) {
  const years = [];
  for (let offset = 0; offset < 10; offset += 1) years.push(current - offset);
  return years;
}

function seasonRange(year) {
  return `${year}-${String((Number(year) + 1) % 100).padStart(2, '0')}`;
}

function slugFromRef(ref) {
  const match = String(ref || '').match(/\/leagues\/([^/?]+)/);
  return match ? decodeURIComponent(match[1]) : null;
}

async function safeGetJson(url, options) {
  try {
    return await getJson(url, options);
  } catch {
    return null;
  }
}

function teamLogoUrl(id) {
  return id ? `https://a.espncdn.com/i/teamlogos/soccer/500/${id}.png` : null;
}

/* ------------------------------- normalizers ------------------------------ */

function normTeam(team) {
  const tm = team || {};
  return {
    id: String(tm.id ?? ''),
    name: tm.displayName || tm.name || tm.shortDisplayName || 'Unknown team',
    shortName: tm.shortDisplayName || tm.name || tm.displayName || 'Unknown',
    location: tm.location || '',
    nickname: tm.nickname || '',
    abbreviation: tm.abbreviation || '',
    logo: bestLogo(tm.logos) || (typeof tm.logo === 'string' ? tm.logo : null) || teamLogoUrl(tm.id),
    color: hexColor(tm.color),
    alternateColor: hexColor(tm.alternateColor),
  };
}

const STAGE_LABELS = {
  'group-stage': 'Group stage',
  'league-phase': 'League phase',
  'knockout-round-playoffs': 'Knockout round playoffs',
  'round-of-128': 'Round of 128',
  'round-of-64': 'Round of 64',
  'round-of-32': 'Round of 32',
  'round-of-16': 'Round of 16',
  quarterfinals: 'Quarter-finals',
  semifinals: 'Semi-finals',
  'third-place-match': 'Third-place match',
  '3rd-place-match': 'Third-place match',
  final: 'Final',
  'preliminary-round': 'Preliminary round',
  'qualifying-round': 'Qualifying round',
  'first-round': 'First round',
  'second-round': 'Second round',
  'third-round': 'Third round',
  'fourth-round': 'Fourth round',
  'fifth-round': 'Fifth round',
  'sixth-round': 'Sixth round',
  'seventh-round': 'Seventh round',
  'eighth-round': 'Eighth round',
  'opening-round': 'Opening round',
  'closing-round': 'Closing round',
};

const STAGE_ORDER = [
  'qualifying-round',
  'preliminary-round',
  'opening-round',
  'first-round',
  'second-round',
  'third-round',
  'fourth-round',
  'fifth-round',
  'sixth-round',
  'seventh-round',
  'eighth-round',
  'round-of-128',
  'round-of-64',
  'round-of-32',
  'knockout-round-playoffs',
  'round-of-16',
  'quarterfinals',
  'semifinals',
  'third-place-match',
  '3rd-place-match',
  'final',
];

function stageLabel(stage) {
  if (!stage) return null;
  if (STAGE_LABELS[stage]) return STAGE_LABELS[stage];
  return String(stage)
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function isKnockoutStage(stage) {
  if (!stage) return false;
  return !/group|league|regular|qualif|prelim|friendly|opening|closing|championship|relegation|split|playoff-round|apertura|clausura/i.test(stage);
}

function normStatus(status) {
  const type = status?.type || {};
  const rawState = type.state === 'in' ? 'in' : type.state === 'post' ? 'post' : 'pre';
  return {
    state: rawState,
    description: type.description || '',
    detail: type.detail || type.shortDetail || '',
    shortDetail: type.shortDetail || type.detail || '',
    clock: status?.displayClock || null,
    period: status?.period || null,
    completed: Boolean(type.completed),
  };
}

function scoreNumber(raw) {
  if (raw === undefined || raw === null || raw === '') return null;
  const value = typeof raw === 'object' ? (raw.value ?? raw.displayValue) : raw;
  if (value === undefined || value === null || value === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normCompetitor(competitor, state) {
  const c = competitor || {};
  const tm = normTeam(c.team);
  const score = state !== 'pre' ? scoreNumber(c.score) : null;
  const shootoutScore = scoreNumber(c.shootoutScore);
  return {
    ...tm,
    score,
    shootoutScore,
    winner: Boolean(c.winner),
    linescores: (c.linescores || []).map((line) => line.displayValue ?? String(line.value ?? '')),
  };
}

function matchLeague(ev, fallback) {
  const raw = ev?.league;
  if (raw && typeof raw === 'object' && typeof raw.slug === 'string' && typeof raw.name === 'string') {
    const catalog = LEAGUE_MAP.get(raw.slug);
    if (catalog) return catalog;
    return {
      ...fallback,
      slug: raw.slug,
      name: raw.name,
      shortName: raw.shortName || raw.name,
      logo: bestLogo(raw.logos) || fallback.logo,
    };
  }
  return fallback;
}

function normalizeMatch(ev, leagueFallback) {
  const competition = ev?.competitions?.[0] || {};
  const status = normStatus(competition.status || ev?.status);
  const league = matchLeague(ev, leagueFallback);
  const rawCompetitors = competition.competitors || [];
  const homeRaw =
    rawCompetitors.find((item) => item.homeAway === 'home') || rawCompetitors[0] || {};
  const awayRaw =
    rawCompetitors.find((item) => item.homeAway === 'away') || rawCompetitors[1] || {};
  const note =
    competition.notes?.[0]?.text ||
    competition.notes?.[0]?.headline ||
    ev?.notes?.[0]?.text ||
    null;
  const aggregate = competition.aggregate || null;
  const stage = ev?.season?.slug || null;
  return {
    id: String(ev?.id ?? competition.id ?? ''),
    stage,
    stageLabel: stageLabel(stage),
    leg: /2nd leg/i.test(note || '')
      ? '2nd Leg'
      : /1st leg/i.test(note || '')
        ? '1st Leg'
        : null,
    leagueSlug: league.slug,
    leagueName: league.name,
    leagueShortName: league.shortName || league.name,
    leagueLogo: league.logo || null,
    leagueCountry: league.country || '',
    date: ev?.date || competition.date || new Date().toISOString(),
    status,
    venue: competition.venue?.fullName || ev?.location || null,
    note,
    aggregate: aggregate
      ? {
          home: aggregate.home?.score ?? null,
          away: aggregate.away?.score ?? null,
        }
      : null,
    home: normCompetitor(homeRaw, status.state),
    away: normCompetitor(awayRaw, status.state),
  };
}

function standingsTeam(team) {
  return normTeam(team);
}

function normStandingEntry(entry, index) {
  const statMap = {};
  for (const stat of entry.stats || []) {
    if (stat && stat.name) statMap[stat.name] = stat.value;
  }
  const pick = (...keys) => {
    for (const key of keys) {
      if (statMap[key] !== undefined && statMap[key] !== null) {
        const value = Number(statMap[key]);
        if (Number.isFinite(value)) return value;
      }
    }
    return null;
  };
  const played = pick('gamesPlayed', 'games', 'gp', 'played') ?? 0;
  const wins = pick('wins', 'w') ?? 0;
  const draws = pick('ties', 'draws', 'd') ?? 0;
  const losses = pick('losses', 'l') ?? 0;
  const goalsFor = pick('pointsFor', 'goalsFor', 'gf') ?? 0;
  const goalsAgainst = pick('pointsAgainst', 'goalsAgainst', 'ga') ?? 0;
  const goalDifference =
    pick('pointDifferential', 'goalDifference', 'gd') ?? goalsFor - goalsAgainst;
  const points = pick('points', 'pts') ?? wins * 3 + draws;
  const rank = pick('rank', 'position') ?? index + 1;
  let form = statMap.form;
  if (typeof form === 'string') {
    form = form
      .toUpperCase()
      .replace(/[^WDL]/g, '')
      .split('');
  } else if (!Array.isArray(form)) {
    form = [];
  }
  const note = entry.note
    ? {
        description: entry.note.description || '',
        color: entry.note.color || null,
      }
    : null;
  const deductions = pick('deductions', 'pointDeduction') ?? 0;
  return {
    rank: Number(rank) || index + 1,
    team: standingsTeam(entry.team),
    played: Number(played) || 0,
    wins: Number(wins) || 0,
    draws: Number(draws) || 0,
    losses: Number(losses) || 0,
    goalsFor: Number(goalsFor) || 0,
    goalsAgainst: Number(goalsAgainst) || 0,
    goalDifference: Number(goalDifference) || 0,
    points: Number(points) || 0,
    form: form.slice(0, 5),
    note,
    deductions: Number(deductions) || 0,
  };
}

function normalizeStandings(data) {
  const groups = [];
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    const entries = node.standings?.entries;
    if (Array.isArray(entries) && entries.length) {
      groups.push({
        id: String(node.id ?? groups.length),
        name: node.name || node.standings?.displayName || '',
        abbreviation: node.abbreviation || '',
        entries: entries.map((entry, index) => ({
          ...normStandingEntry(entry, index),
          rank: index + 1,
        })),
      });
    }
    if (Array.isArray(node.children)) node.children.forEach(visit);
  };
  visit(data);
  const merged = uniqueBy(
    groups.filter((group) => group.entries.length),
    (group) => `${group.id}:${group.entries.map((entry) => entry.team.id).join(',')}`,
  );
  return merged;
}

function normLeaders(rawLeaders, statName) {
  return (rawLeaders || []).slice(0, 25).map((leader, index) => {
    const athlete = leader.athlete || {};
    let teamName = null;
    let teamLogo = null;
    if (typeof athlete.team === 'string') {
      teamName = athlete.team;
    } else if (athlete.team && typeof athlete.team === 'object') {
      teamName = athlete.team.displayName || athlete.team.name || null;
      teamLogo = bestLogo(athlete.team.logos);
    }
    if (!teamName) teamName = athlete.teamName || null;
    const displayValue = leader.displayValue || '';
    const matchesMatch = displayValue.match(/Matches:\s*(\d+)/i);
    const statMatch = displayValue.match(/(Goals|Assists):\s*(\d+)/i);
    return {
      rank: index + 1,
      athleteId: String(athlete.id ?? ''),
      name: athlete.displayName || athlete.shortName || 'Player',
      shortName: athlete.shortName || athlete.displayName || 'Player',
      teamName,
      teamLogo,
      position:
        athlete.position?.abbreviation || athlete.position?.name || athlete.position || null,
      jersey: athlete.jersey || null,
      value: Number(leader.value) || 0,
      displayValue,
      matches: matchesMatch ? Number(matchesMatch[1]) : null,
      statValue: statMatch && !Number.isNaN(Number(statMatch[2])) ? Number(statMatch[2]) : Number(leader.value) || 0,
      statName,
    };
  });
}

function statPriority(name = '', label = '') {
  const s = `${name} ${label}`.toLowerCase();
  const tests = [
    [/points against|goals conceded|goalsagainst|pointsagainst/, 12],
    [/points for|goals scored|goalsfor|pointsfor/, 10],
    [/goal difference|pointdifferential|goaldifference/, 11],
    [/\bpoints\b|position|\brank\b/, 1],
    [/games|appearances|played/, 2],
    [/\bwins?\b/, 3],
    [/draws|\bties\b/, 4],
    [/\blosses?\b/, 5],
    [/clean.?sheet/, 13],
    [/total goals|\bgoals?\b/, 8],
    [/assists?/, 9],
    [/minutes|time started|time ended/, 14],
    [/shots? on target|shotsontarget/, 15],
    [/total shots|\bshots?\b/, 16],
    [/possession/, 17],
    [/pass/, 18],
    [/saves|save pct/, 19],
    [/yellow/, 20],
    [/red/, 21],
    [/fouls/, 22],
    [/tackles|interceptions|clearances|blocked/, 23],
  ];
  for (const [regex, priority] of tests) {
    if (regex.test(s)) return priority;
  }
  return 50;
}

const PLAYER_STAT_SKIP =
  /avgRating|^dnp$|didNotPlay|handBall|shootOut|partialCleenSheet|penaltyKickSavePct|penaltyKicksFaced|timeEnded|timeStarted|goalDifference|subIns|subOut|redCards?$/i;

function normalizePlayerSummaryStats(statsSummary) {
  const stats = (statsSummary?.statistics || [])
    .filter((stat) => stat && !/avgRating/i.test(stat.name || ''))
    .map((stat) => ({
      name: stat.name || '',
      label: stat.displayName || stat.shortDisplayName || stat.name || '',
      value: Number(stat.value) || 0,
      displayValue: String(stat.displayValue ?? stat.value ?? ''),
    }))
    .filter(
      (stat) =>
        stat.displayValue !== '' &&
        (stat.value !== 0 ||
          /appearance|start|goal|assist|shot|save|clean|card|minute|sub/i.test(stat.name)),
    )
    .sort((a, b) => statPriority(a.name, a.label) - statPriority(b.name, b.label));
  return uniqueBy(stats, (stat) => stat.name).slice(0, 10);
}

const PLAYER_KEEP_ZERO =
  /appearances|goals|assists|minutes|cleanSheet|yellowCards|redCards/i;

function normalizePlayerCareerStats(coreStats, positionAbbr) {
  const categories = coreStats?.splits?.categories || [];
  const labels = {
    general: 'General',
    offensive: 'Attacking',
    defensive: 'Defending',
    goalKeeping: 'Goalkeeping',
  };
  const isKeeper = /^G|GK/i.test(positionAbbr || '');
  return categories
    .filter((category) => isKeeper || category.name !== 'goalKeeping')
    .map((category) => {
      const stats = (category.stats || [])
        .filter((stat) => stat && !PLAYER_STAT_SKIP.test(stat.name || ''))
        .map((stat) => ({
          name: stat.name || '',
          label: stat.displayName || stat.shortDisplayName || stat.name || '',
          value: Number(stat.value) || 0,
          displayValue: String(stat.displayValue ?? stat.value ?? ''),
        }))
        .filter(
          (stat) =>
            stat.displayValue !== '' &&
            (stat.value !== 0 || PLAYER_KEEP_ZERO.test(stat.name || '')),
        )
        .sort((a, b) => statPriority(a.name, a.label) - statPriority(b.name, b.label));
      const unique = uniqueBy(stats, (stat) => stat.name);
      return {
        name: category.name,
        displayName: labels[category.name] || category.displayName || category.name,
        stats: unique.slice(0, 18),
      };
    })
    .filter((category) => category.stats.length);
}

/* ------------------------- player photos and history ----------------------- */

const TSDB_KEY = '123';
const TSDB_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function normalizeName(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function getPlayerPhoto(name, teamName) {
  const key = `photo:${normalizeName(name)}:${normalizeName(teamName)}`;
  return withCache(key, 7 * 24 * 3600 * 1000, async () => {
    try {
      const text = await getText(
        `https://www.thesportsdb.com/api/v1/json/${TSDB_KEY}/searchplayers.php?p=${encodeURIComponent(name)}`,
        { ttl: 7 * 24 * 3600 * 1000, timeout: 7000, userAgent: TSDB_UA },
      );
      const parsed = JSON.parse(text);
      const list = Array.isArray(parsed?.player) ? parsed.player : [];
      const target = normalizeName(name);
      const team = normalizeName(teamName);
      const score = (player) => {
        const pn = normalizeName(player.strPlayer);
        let points = 0;
        if (pn === target) points += 100;
        else if (pn.includes(target) || target.includes(pn)) points += 60;
        else {
          const tokens = target.split(' ').filter(Boolean);
          const last = tokens[tokens.length - 1] || '';
          if (tokens.length > 1 && tokens.every((token) => pn.includes(token))) points += 50;
          else if (last.length > 3 && pn.includes(last)) points += 25;
          else return -1;
        }
        if (team) {
          const pt = normalizeName(player.strTeam);
          if (pt && pt === team) points += 40;
          else if (pt && (pt.includes(team) || team.includes(pt))) points += 20;
        }
        return points;
      };
      const best = list
        .map((player) => ({ player, points: score(player) }))
        .filter((item) => item.points > 0)
        .sort((a, b) => b.points - a.points)[0]?.player;
      if (!best) return null;
      return best.strCutout || best.strRender || best.strThumb || null;
    } catch {
      return null;
    }
  });
}

function flattenCoreStats(coreStats) {
  const map = new Map();
  for (const category of coreStats?.splits?.categories || []) {
    for (const stat of category.stats || []) {
      if (stat?.name) map.set(stat.name, stat);
    }
  }
  return map;
}

function coreStatNumber(map, name) {
  const stat = map.get(name);
  if (!stat) return null;
  const value = Number(stat.value ?? stat.displayValue);
  return Number.isFinite(value) ? value : null;
}

function coreStatText(map, name) {
  const stat = map.get(name);
  if (!stat) return null;
  return String(stat.displayValue ?? stat.value ?? '');
}

async function getPlayerSeasonHistory(slug, athleteId, currentSeason) {
  return withCache(`player-history:${slug}:${athleteId}`, 1800000, async () => {
    let seasons = [];
    try {
      const list = await getJson(
        `${CORE}/leagues/${slug}/athletes/${athleteId}/seasons?limit=50`,
        { ttl: 21600000, timeout: 10000 },
      );
      seasons = (list.items || [])
        .map((item) => {
          const match = String(item.$ref || '').match(/seasons\/(\d{4})/);
          return match ? Number(match[1]) : null;
        })
        .filter(Boolean);
    } catch {
      seasons = [];
    }
    if (!seasons.length) {
      for (let offset = 0; offset < 8; offset += 1) seasons.push(currentSeason - offset);
    }
    seasons = [...new Set(seasons)].sort((a, b) => b - a).slice(0, 16);

    const rows = await pMap(seasons, 6, async (year) => {
      const coreStats = await safeGetJson(
        `${CORE}/leagues/${slug}/seasons/${year}/types/1/athletes/${athleteId}/statistics`,
        { ttl: 1800000, timeout: 13000 },
      );
      const map = flattenCoreStats(coreStats);
      if (!map.size) return null;
      const num = (name) => coreStatNumber(map, name);
      const values = [
        { name: 'appearances', label: 'Appearances', value: num('appearances'), displayValue: coreStatText(map, 'appearances') },
        { name: 'starts', label: 'Starts', value: num('starts'), displayValue: coreStatText(map, 'starts') },
        { name: 'totalGoals', label: 'Goals', value: num('totalGoals'), displayValue: coreStatText(map, 'totalGoals') },
        { name: 'goalAssists', label: 'Assists', value: num('goalAssists'), displayValue: coreStatText(map, 'goalAssists') },
        { name: 'minutes', label: 'Minutes', value: num('minutes'), displayValue: coreStatText(map, 'minutes') },
        { name: 'yellowCards', label: 'Yellow cards', value: num('yellowCards'), displayValue: coreStatText(map, 'yellowCards') },
        { name: 'redCards', label: 'Red cards', value: num('redCards'), displayValue: coreStatText(map, 'redCards') },
        { name: 'cleanSheet', label: 'Clean sheets', value: num('cleanSheet'), displayValue: coreStatText(map, 'cleanSheet') },
        { name: 'goalsConceded', label: 'Goals conceded', value: num('goalsConceded'), displayValue: coreStatText(map, 'goalsConceded') },
        { name: 'saves', label: 'Saves', value: num('saves'), displayValue: coreStatText(map, 'saves') },
      ];
      const pick = (name) => values.find((item) => item.name === name);
      const clean = (name) => {
        const item = pick(name);
        return item && item.value !== null ? item.value : 0;
      };
      return {
        season: year,
        seasonLabel: seasonRange(year),
        appearances: clean('appearances'),
        starts: clean('starts'),
        goals: clean('totalGoals'),
        assists: clean('goalAssists'),
        minutes: clean('minutes'),
        yellowCards: clean('yellowCards'),
        redCards: clean('redCards'),
        cleanSheets: num('cleanSheet'),
        goalsConceded: num('goalsConceded'),
        saves: num('saves'),
      };
    });

    const history = rows.filter(Boolean).sort((a, b) => b.season - a.season);
    const total = (key) => history.reduce((sum, row) => sum + (Number(row[key]) || 0), 0);
    const best = [...history].sort((a, b) => b.goals - a.goals || b.assists - a.assists)[0] || null;
    return {
      seasons: history,
      summary: {
        seasons: history.length,
        appearances: total('appearances'),
        goals: total('goals'),
        assists: total('assists'),
        minutes: total('minutes'),
        bestSeason: best ? { seasonLabel: best.seasonLabel, goals: best.goals, assists: best.assists } : null,
      },
    };
  });
}

async function getLeagueHistory(slug) {
  return withCache(`league-history:${slug}`, 3600000, async () => {
    const league = getLeague(slug);
    const latest = await getStandings(slug, undefined);
    const current = Number(latest.season) || Number(league.season) || currentYear();
    const seasons = [];
    for (let offset = 1; offset <= 12; offset += 1) seasons.push(current - offset);
    const rows = await pMap(seasons, 5, async (season) => {
      const standings = await getStandings(slug, season);
      const entries = standings.groups?.[0]?.entries || [];
      if (!entries.length) return null;
      const first = entries[0];
      const second = entries[1] || null;
      return {
        season,
        seasonLabel: seasonRange(season),
        champion: first.team,
        points: first.points,
        played: first.played,
        goalDifference: first.goalDifference,
        runnerUp: second?.team || null,
        runnerUpPoints: second?.points ?? null,
      };
    });
    return { league, seasons: rows.filter(Boolean).sort((a, b) => b.season - a.season) };
  });
}

function prettyLabel(label = '') {
  const trimmed = String(label).trim();
  if (!trimmed) return '';
  if (/^xG/i.test(trimmed)) return trimmed;
  return trimmed
    .toLowerCase()
    .replace(/\b[a-z]/g, (char) => char.toUpperCase())
    .replace(/\bXg\b/g, 'xG');
}

const TEAM_STAT_SKIP =
  /avgRating|shootOut|penaltyKickSavePct|penaltyKicksFaced|partialCleenSheet|^dnp$|avgGoalDifferential|avgExpectedGoalDifferential/i;

function normalizeTeamStats(coreStats) {
  const categories = coreStats?.splits?.categories || [];
  const labels = {
    general: 'General',
    offensive: 'Attacking',
    defensive: 'Defending',
    goalKeeping: 'Goalkeeping',
  };
  return categories
    .map((category) => {
      const stats = (category.stats || [])
        .filter(
          (stat) =>
            stat && stat.displayValue !== undefined && stat.displayValue !== null && !TEAM_STAT_SKIP.test(stat.name || ''),
        )
        .map((stat) => ({
          name: stat.name || '',
          label: prettyLabel(stat.displayName || stat.shortDisplayName || stat.name || ''),
          value: Number(stat.value) || 0,
          displayValue: String(stat.displayValue ?? stat.value ?? ''),
        }))
        .sort((a, b) => statPriority(a.name, a.label) - statPriority(b.name, b.label));
      return {
        name: category.name,
        displayName: labels[category.name] || category.displayName || category.name,
        stats: uniqueBy(stats, (stat) => stat.name).slice(0, 18),
      };
    })
    .filter((category) => category.stats.length);
}

/* ------------------------------- league data ------------------------------ */

async function getStandings(slug, season) {
  return withCache(`standings:${slug}:${season}`, 300000, async () => {
    try {
      const query = season ? `?season=${season}` : '';
      const data = await getJson(`${WEB}/v2/sports/soccer/${slug}/standings${query}`, {
        ttl: 300000,
        timeout: 13000,
      });
      const groups = normalizeStandings(data);
      return {
        season: data.season?.year ?? Number(season) ?? null,
        displayName: data.season?.displayName || groups[0]?.name || '',
        groups,
      };
    } catch {
      return { season: Number(season) || null, displayName: '', groups: [] };
    }
  });
}

async function getLeagueLeaders(slug, season) {
  return withCache(`leaders:${slug}:${season}`, 600000, async () => {
    try {
      const data = await getJson(
        `${WEB}/site/v2/sports/soccer/${slug}/statistics?season=${season}`,
        { ttl: 600000, timeout: 15000 },
      );
      const stats = data.stats || [];
      const goalsStat = stats.find((item) => /goals/i.test(item.name || ''));
      const assistsStat = stats.find((item) => /assists/i.test(item.name || ''));
      return {
        goals: normLeaders(goalsStat?.leaders, 'goals'),
        assists: normLeaders(assistsStat?.leaders, 'assists'),
      };
    } catch {
      return { goals: [], assists: [] };
    }
  });
}

function standingsEntriesById(standings) {
  const map = new Map();
  for (const group of standings?.groups || []) {
    for (const entry of group.entries || []) {
      if (!map.has(entry.team.id)) {
        map.set(entry.team.id, { ...entry, groupName: group.name });
      }
    }
  }
  return map;
}

async function getLeagueTeams(slug, standings) {
  return withCache(`teams:${slug}`, 86400000, async () => {
    try {
      const data = await getJson(`${SITE}/${slug}/teams?limit=500`, {
        ttl: 86400000,
        timeout: 13000,
      });
      const raw =
        data.sports?.[0]?.leagues?.[0]?.teams ||
        data.league?.teams ||
        (Array.isArray(data.teams) ? data.teams : []);
      const rows = standingsEntriesById(standings);
      const teams = raw.map((wrap) => {
        const tm = wrap.team || wrap;
        const row = rows.get(String(tm.id));
        return {
          ...normTeam(tm),
          rank: row?.rank ?? null,
          points: row?.points ?? null,
          played: row?.played ?? null,
          groupName: row?.groupName ?? null,
        };
      });
      return teams.sort((a, b) => {
        const rankA = a.rank ?? 999;
        const rankB = b.rank ?? 999;
        if (rankA !== rankB) return rankA - rankB;
        return a.name.localeCompare(b.name);
      });
    } catch {
      return [];
    }
  });
}

async function getLeagueFixtures(slug, league, season) {
  const currentSeason = Number(league.season) || currentYear();
  const target = Number(season) || currentSeason;
  return withCache(`league-fixtures:${slug}:${target}`, 180000, async () => {
    // ESPN returns every match in a calendar year when we pass a year as dates.
    // Fetch the season year and the next year, then keep only events in the target season.
    const yearLists = await pMap([target, target + 1], 2, async (year) => {
      try {
        const data = await getJson(`${SITE}/${slug}/scoreboard?dates=${year}&limit=500`, {
          ttl: 180000,
          timeout: 15000,
        });
        return data.events || [];
      } catch {
        return [];
      }
    });
    const raw = yearLists.flat();
    const filtered = raw.filter((event) => {
      const year = event?.season?.year;
      return year === undefined || year === null || Number(year) === target;
    });
    let matches = uniqueBy(
      filtered
        .map((event) => normalizeMatch(event, league))
        .filter((match) => match.id && match.home.name !== 'Unknown team' && match.away.name !== 'Unknown team'),
      (match) => match.id,
    );
    if (!matches.length) {
      const today = todayYMD();
      const dates = [];
      for (let offset = -7; offset <= 7; offset += 1) dates.push(shiftYMD(today, offset));
      const lists = await pMap(dates, 8, async (date) => {
        try {
          const data = await getJson(`${SITE}/${slug}/scoreboard?dates=${date}`, {
            ttl: 90000,
            timeout: 9000,
          });
          return (data.events || []).map((event) => normalizeMatch(event, league));
        } catch {
          return [];
        }
      });
      matches = uniqueBy(lists.flat().filter(Boolean), (match) => match.id);
    }
    return matches.sort((a, b) => new Date(a.date) - new Date(b.date));
  });
}

const BRACKET_SLOTS = {
  'round-of-64': 32,
  'round-of-32': 16,
  'knockout-round-playoffs': 8,
  'round-of-16': 8,
  quarterfinals: 4,
  semifinals: 2,
  final: 1,
};

function normalizeBracketRounds(fixtures) {
  const rounds = new Map();
  for (const match of fixtures) {
    const stage = match.stage;
    if (!stage || !isKnockoutStage(stage)) continue;
    if (!rounds.has(stage)) rounds.set(stage, []);
    rounds.get(stage).push(match);
  }
  const orderOf = (stage) => {
    const index = STAGE_ORDER.indexOf(stage);
    return index === -1 ? 50 : index;
  };
  const sorted = [...rounds.entries()]
    .sort((a, b) => orderOf(a[0]) - orderOf(b[0]) || a[0].localeCompare(b[0]))
    .map(([stage, matches]) => ({
      stage,
      label: STAGE_LABELS[stage] || stageLabel(stage) || stage,
      matches: [...matches].sort((a, b) => new Date(a.date) - new Date(b.date)),
    }));
  return sorted;
}

function buildBracket(fixtures, league) {
  if (!league?.isTournament) return { bracket: [], earlyRounds: [] };
  const rounds = normalizeBracketRounds(fixtures);
  const byStage = new Map(rounds.map((round) => [round.stage, round]));
  const twoLegged = rounds.some((round) =>
    round.matches.some((match) => match.leg && /2|second/i.test(match.leg)),
  );
  const stageSets = [
    ['round-of-64', 'round-of-32', 'round-of-16', 'quarterfinals', 'semifinals', 'final'],
    ['round-of-32', 'round-of-16', 'quarterfinals', 'semifinals', 'final'],
    ['knockout-round-playoffs', 'round-of-16', 'quarterfinals', 'semifinals', 'final'],
    ['round-of-16', 'quarterfinals', 'semifinals', 'final'],
    ['quarterfinals', 'semifinals', 'final'],
    ['semifinals', 'final'],
    ['final'],
  ];
  // Pick the largest standard draw that matches the rounds played so far.
  const template = league?.isTournament
    ? stageSets.find((candidate) => byStage.has(candidate[0])) || null
    : null;
  const bracket = [];
  if (template) {
    for (const stage of template) {
      const existing = byStage.get(stage);
      const matches = existing ? existing.matches : [];
      const baseSlots = BRACKET_SLOTS[stage] || 1;
      const slots = twoLegged && stage !== 'final' ? baseSlots * 2 : baseSlots;
      bracket.push({
        stage,
        label: STAGE_LABELS[stage] || stageLabel(stage) || stage,
        matches,
        placeholders: Math.max(0, slots - matches.length),
      });
    }
    const thirdPlace = byStage.get('third-place-match') || byStage.get('3rd-place-match');
    if (thirdPlace) bracket.push({ ...thirdPlace, placeholders: 0 });
  }
  const usedStages = new Set(bracket.map((round) => round.stage));
  const earlyRounds = rounds
    .filter((round) => !usedStages.has(round.stage))
    .map((round) => ({ ...round, placeholders: 0 }));
  return { bracket, earlyRounds };
}

function computeCombinedStandings(groups, fixtures) {
  const teamMap = new Map();
  for (const group of groups) {
    for (const entry of group.entries) {
      if (!teamMap.has(entry.team.id)) teamMap.set(entry.team.id, entry.team);
    }
  }
  if (teamMap.size < 2) return null;
  const table = new Map();
  for (const id of teamMap.keys()) {
    table.set(id, {
      team: teamMap.get(id),
      played: 0,
      wins: 0,
      draws: 0,
      losses: 0,
      goalsFor: 0,
      goalsAgainst: 0,
      form: [],
    });
  }
  const played = fixtures
    .filter(
      (match) =>
        match.status.state === 'post' &&
        match.home.score !== null &&
        match.away.score !== null &&
        table.has(match.home.id) &&
        table.has(match.away.id),
    )
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  if (!played.length) return null;
  for (const match of played) {
    const home = table.get(match.home.id);
    const away = table.get(match.away.id);
    home.played += 1;
    away.played += 1;
    home.goalsFor += match.home.score;
    home.goalsAgainst += match.away.score;
    away.goalsFor += match.away.score;
    away.goalsAgainst += match.home.score;
    if (match.home.score > match.away.score) {
      home.wins += 1;
      away.losses += 1;
      home.form.push('W');
      away.form.push('L');
    } else if (match.home.score < match.away.score) {
      away.wins += 1;
      home.losses += 1;
      away.form.push('W');
      home.form.push('L');
    } else {
      home.draws += 1;
      away.draws += 1;
      home.form.push('D');
      away.form.push('D');
    }
  }
  const entries = [...table.values()]
    .map((row) => ({
      rank: 0,
      team: row.team,
      played: row.played,
      wins: row.wins,
      draws: row.draws,
      losses: row.losses,
      goalsFor: row.goalsFor,
      goalsAgainst: row.goalsAgainst,
      goalDifference: row.goalsFor - row.goalsAgainst,
      points: row.wins * 3 + row.draws,
      form: row.form.slice(-5).reverse(),
      note: null,
      deductions: 0,
    }))
    .sort(
      (a, b) =>
        b.points - a.points ||
        b.goalDifference - a.goalDifference ||
        b.goalsFor - a.goalsFor ||
        a.team.name.localeCompare(b.team.name),
    );
  entries.forEach((entry, index) => {
    entry.rank = index + 1;
  });
  return { id: 'combined', name: 'Combined table', abbreviation: 'Combined', entries };
}

async function getLeagueBundle(slug, seasonParam) {
  const league = getLeague(slug);
  const latest = await getStandings(slug, undefined);
  const current = Number(latest.season) || Number(league.season) || currentYear();
  let season = Number.parseInt(seasonParam, 10);
  if (!Number.isFinite(season) || season < 1990 || season > current + 1) season = current;

  const standings =
    season === current && latest.groups.length ? latest : await getStandings(slug, season);
  const [leaders, teams, fixtures, news] = await Promise.all([
    getLeagueLeaders(slug, season),
    getLeagueTeams(slug, standings),
    getLeagueFixtures(slug, league, season),
    getLeagueNews(slug, 6),
  ]);

  const groups = [...standings.groups];
  if (!league.isTournament && groups.length > 1) {
    const combined = computeCombinedStandings(groups, fixtures);
    if (combined) groups.unshift(combined);
  }

  const { bracket, earlyRounds } = buildBracket(fixtures, league);

  return {
    league,
    season,
    seasonDisplay: standings.displayName || (season === current ? league.seasonName : `${season}`),
    seasonOptions: seasonOptions(current),
    standings: {
      season: standings.season ?? season,
      displayName: standings.displayName || '',
      groups,
    },
    leaders,
    teams,
    fixtures,
    bracket,
    earlyRounds,
    news,
    updatedAt: new Date().toISOString(),
  };
}

async function getLeagueScoreboard(slug, dateParam) {
  const league = getLeague(slug);
  const date = isValidYMD(dateParam) ? dateParam : todayYMD();
  const data = await getJson(`${SITE}/${slug}/scoreboard?dates=${date}`, {
    ttl: 45000,
    timeout: 12000,
  });
  const matches = (data.events || [])
    .map((event) => normalizeMatch(event, league))
    .filter((match) => match.home.name && match.away.name)
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  return { league, date: ymdToDash(date), matches };
}

/* -------------------------------- scores data ------------------------------ */

async function getScores(dateParam, scopeParam) {
  const date = isValidYMD(dateParam) ? dateParam : todayYMD();
  const scope = scopeParam === 'top' ? 'top' : 'all';
  const slugs =
    scope === 'all'
      ? LEAGUES.map((league) => league.slug)
      : TOP_SLUGS.filter((slug) => LEAGUE_MAP.has(slug));

  return withCache(`scores:${scope}:${date}`, scope === 'all' ? 100000 : 35000, async () => {
    const lists = await pMap(slugs, scope === 'all' ? 14 : 10, async (slug) => {
      const league = LEAGUE_MAP.get(slug);
      if (!league) return null;
      try {
        const data = await getJson(`${SITE}/${slug}/scoreboard?dates=${date}`, {
          ttl: scope === 'all' ? 110000 : 40000,
          timeout: 9000,
        });
        const matches = (data.events || [])
          .map((event) => normalizeMatch(event, league))
          .filter((match) => match.home.name && match.away.name);
        return matches.length ? { league, matches } : null;
      } catch {
        return null;
      }
    });

    let groups = lists.filter(Boolean);
    const liveCount = groups.reduce(
      (total, group) => total + group.matches.filter((match) => match.status.state === 'in').length,
      0,
    );
    const totalMatches = groups.reduce((total, group) => total + group.matches.length, 0);

    groups.sort((a, b) => {
      if (scope === 'all') {
        const liveDiff =
          b.matches.filter((match) => match.status.state === 'in').length -
          a.matches.filter((match) => match.status.state === 'in').length;
        if (liveDiff !== 0) return liveDiff;
      }
      const indexA = TOP_INDEX.get(a.league.slug);
      const indexB = TOP_INDEX.get(b.league.slug);
      if (indexA !== undefined || indexB !== undefined) {
        return (indexA ?? 999) - (indexB ?? 999);
      }
      return a.league.name.localeCompare(b.league.name);
    });

    for (const group of groups) {
      group.matches.sort((a, b) => new Date(a.date) - new Date(b.date));
    }

    return {
      date: ymdToDash(date),
      scope,
      today: ymdToDash(todayYMD()),
      leagues: groups,
      totalMatches,
      liveCount,
      scanned: slugs.length,
      loaded: groups.length,
      totalLeagues: LEAGUES.length,
      totalCountries: new Set(LEAGUES.map((league) => league.country).filter(Boolean)).size,
      updatedAt: new Date().toISOString(),
    };
  });
}

/* --------------------------------- team data ------------------------------- */

function resultForTeam(match, teamId) {
  const isHome = match.home.id === teamId;
  const isAway = match.away.id === teamId;
  if (!isHome && !isAway) return null;
  const goalsFor = isHome ? match.home.score : match.away.score;
  const goalsAgainst = isHome ? match.away.score : match.home.score;
  if (goalsFor === null || goalsAgainst === null) return null;
  const result = goalsFor > goalsAgainst ? 'W' : goalsFor === goalsAgainst ? 'D' : 'L';
  return {
    match,
    isHome,
    goalsFor,
    goalsAgainst,
    result,
    opponent: isHome ? match.away : match.home,
    date: match.date,
  };
}

function summarizeResults(results) {
  const summary = { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 };
  for (const item of results) {
    summary.played += 1;
    summary.goalsFor += item.goalsFor;
    summary.goalsAgainst += item.goalsAgainst;
    if (item.result === 'W') summary.wins += 1;
    else if (item.result === 'D') summary.draws += 1;
    else summary.losses += 1;
  }
  return summary;
}

function deriveTeamRecord(schedule, teamId) {
  const finished = schedule
    .filter((match) => match.status.state === 'post')
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  const results = finished.map((match) => resultForTeam(match, teamId)).filter(Boolean);
  const homeResults = results.filter((item) => item.isHome);
  const awayResults = results.filter((item) => !item.isHome);
  const overall = summarizeResults(results);
  const biggestWin = results
    .filter((item) => item.result === 'W')
    .sort((a, b) => b.goalsFor - b.goalsAgainst - (a.goalsFor - a.goalsAgainst))[0];
  const form = results.slice(0, 5);
  return {
    recent: results.slice(0, 16),
    form: form.map((item) => item.result),
    record: {
      ...overall,
      cleanSheets: results.filter((item) => item.goalsAgainst === 0).length,
      failedToScore: results.filter((item) => item.goalsFor === 0).length,
      avgGoalsFor: overall.played
        ? Math.round((overall.goalsFor / overall.played) * 100) / 100
        : 0,
      avgGoalsAgainst: overall.played
        ? Math.round((overall.goalsAgainst / overall.played) * 100) / 100
        : 0,
      biggestWin: biggestWin
        ? {
            score: `${biggestWin.goalsFor}-${biggestWin.goalsAgainst}`,
            opponent: biggestWin.opponent.name,
            date: biggestWin.date,
            home: biggestWin.isHome,
          }
        : null,
    },
    homeRecord: summarizeResults(homeResults),
    awayRecord: summarizeResults(awayResults),
  };
}

function normRosterAthlete(athlete) {
  const position = athlete.position || {};
  const abbr = position.abbreviation || '';
  let group = 'Other';
  if (/^(G|GK)$/i.test(abbr) || /goalkeeper/i.test(position.name || position.displayName || '')) {
    group = 'Goalkeepers';
  } else if (/^(D|DF)$/i.test(abbr) || /defender/i.test(position.name || position.displayName || '')) {
    group = 'Defenders';
  } else if (/^(M|MF)$/i.test(abbr) || /midfielder/i.test(position.name || position.displayName || '')) {
    group = 'Midfielders';
  } else if (/^(F|FW|S)$/i.test(abbr) || /forward|striker|winger/i.test(position.name || position.displayName || '')) {
    group = 'Forwards';
  }
  return {
    id: String(athlete.id ?? ''),
    name: athlete.fullName || athlete.displayName || athlete.shortName || 'Player',
    shortName: athlete.shortName || athlete.displayName || athlete.fullName || 'Player',
    jersey: athlete.jersey || '',
    position: position.displayName || position.name || 'Player',
    positionAbbr: abbr,
    positionGroup: group,
    age: athlete.age ?? null,
    nationality: athlete.flag?.alt || (typeof athlete.citizenship === 'string' ? athlete.citizenship : null) || null,
    flag: athlete.flag?.href || null,
    injured: Boolean(athlete.injuries?.length),
    active: athlete.status ? athlete.status.type === 'active' || !athlete.status.type : true,
  };
}

const TEAM_COMPETITION_SKIP = /friendly|nonfifa|champs_cup|joan_gamper/i;
const TEAM_EURO_COMPETITIONS = /^(uefa\.(champions|europa|europa\.conf)|conmebol\.(libertadores|sudamericana)|afc\.champions|caf\.champions|concacaf\.champions)/i;

async function getTeamContext(slug, teamId) {
  return withCache(`team-context:${teamId}`, 600000, async () => {
    const [coreTeamRes, leaguesRes, detailRes] = await Promise.allSettled([
      getJson(`${CORE}/teams/${teamId}`, { ttl: 21600000, timeout: 13000 }),
      getJson(`${CORE}/teams/${teamId}/leagues?limit=50`, { ttl: 21600000, timeout: 13000 }),
      safeGetJson(`${SITE}/${slug}/teams/${teamId}`, { ttl: 600000, timeout: 13000 }),
    ]);
    const coreTeam = coreTeamRes.status === 'fulfilled' ? coreTeamRes.value || {} : {};
    const detail = detailRes.status === 'fulfilled' ? detailRes.value?.team || {} : {};
    const leagueRefs =
      leaguesRes.status === 'fulfilled' && Array.isArray(leaguesRes.value?.items)
        ? leaguesRes.value.items
        : [];
    const defaultSlug = slugFromRef(coreTeam.defaultLeague?.$ref);
    let primarySlug = defaultSlug && LEAGUE_MAP.has(defaultSlug) ? defaultSlug : slug;
    if (!LEAGUE_MAP.has(primarySlug) && LEAGUE_MAP.has(slug)) primarySlug = slug;
    const candidateSlugs = [];
    const addSlug = (value) => {
      if (
        value &&
        LEAGUE_MAP.has(value) &&
        !TEAM_COMPETITION_SKIP.test(value) &&
        !candidateSlugs.includes(value)
      ) {
        candidateSlugs.push(value);
      }
    };
    addSlug(primarySlug);
    for (const item of leagueRefs) addSlug(slugFromRef(item.$ref));
    addSlug(slug);
    return {
      requestedLeague: getLeague(slug),
      coreTeam,
      detail,
      leagueRefs,
      primarySlug,
      teamSlugs: candidateSlugs.slice(0, 8),
      candidateSlugs,
    };
  });
}

async function fetchTeamCompetitionSchedule(compSlug, compSeason, teamId, fullSeason = false) {
  const compLeague = getLeague(compSlug);
  const requests = [
    safeGetJson(`${SITE}/${compSlug}/teams/${teamId}/schedule`, {
      ttl: 300000,
      timeout: 13000,
    }),
  ];
  if (fullSeason && compSeason) {
    for (const year of [compSeason, compSeason + 1]) {
      requests.push(
        safeGetJson(`${SITE}/${compSlug}/scoreboard?dates=${year}&limit=500`, {
          ttl: 180000,
          timeout: 15000,
        }),
      );
    }
  }
  const [scheduleData, ...yearLists] = await Promise.all(requests);
  const scheduleEvents = Array.isArray(scheduleData?.events) ? scheduleData.events : [];
  const yearEvents = yearLists
    .flatMap((list) => (Array.isArray(list?.events) ? list.events : []))
    .filter((event) => {
      const year = event?.season?.year;
      if (year === undefined || year === null || Number(year) !== compSeason) return false;
      const competitors = event?.competitions?.[0]?.competitors || [];
      return competitors.some(
        (competitor) => String(competitor?.team?.id ?? competitor?.id ?? '') === String(teamId),
      );
    });
  const rawSchedule = uniqueBy([...scheduleEvents, ...yearEvents], (event) => String(event.id));
  const schedule = uniqueBy(
    rawSchedule
      .map((event) => normalizeMatch(event, compLeague))
      .filter((match) => match.id && match.home.name !== 'Unknown team' && match.away.name !== 'Unknown team'),
    (match) => match.id,
  ).sort((a, b) => new Date(b.date) - new Date(a.date));
  const upcoming = schedule
    .filter((match) => match.status.state === 'pre')
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  return { schedule, upcoming, nextMatch: upcoming[0] || null };
}

async function getTeamBundle(slug, teamId, seasonParam) {
  const [ctx, rosterRes] = await Promise.all([
    getTeamContext(slug, teamId),
    safeGetJson(`${SITE}/${slug}/teams/${teamId}/roster`, { ttl: 21600000, timeout: 13000 }),
  ]);
  const { requestedLeague, coreTeam, detail, primarySlug, teamSlugs } = ctx;
  let rosterRaw = Array.isArray(rosterRes?.athletes) ? rosterRes.athletes : [];

  const competitionsRaw = await pMap(teamSlugs, 4, async (compSlug) => {
    const compLeague = getLeague(compSlug);
    const defaultStandings = await getStandings(compSlug, undefined);
    const compSeason =
      Number(defaultStandings.season) || Number(compLeague.season) || currentYear();
    const [standings, statsCore] = await Promise.all([
      defaultStandings.groups.length
        ? Promise.resolve(defaultStandings)
        : getStandings(compSlug, compSeason),
      safeGetJson(`${CORE}/leagues/${compSlug}/seasons/${compSeason}/types/1/teams/${teamId}/statistics`, {
        ttl: 1800000,
        timeout: 13000,
      }),
    ]);
    const { schedule } = await fetchTeamCompetitionSchedule(compSlug, compSeason, teamId, false);

    let standingsRow = null;
    for (const group of standings.groups || []) {
      const found = group.entries.find((entry) => entry.team.id === String(teamId));
      if (found) {
        standingsRow = { ...found, groupName: group.name };
        break;
      }
    }
    const compUpcoming = schedule
      .filter((match) => match.status.state === 'pre')
      .sort((a, b) => new Date(a.date) - new Date(b.date));

    return {
      league: compLeague,
      season: compSeason,
      seasonLabel: standings.displayName || compLeague.seasonName || String(compSeason),
      standingsRow,
      stats: normalizeTeamStats(statsCore),
      schedule,
      upcoming: compUpcoming,
      nextMatch: compUpcoming[0] || null,
      derived: deriveTeamRecord(schedule, String(teamId)),
      isPrimary: compSlug === primarySlug,
    };
  });

  const competitions = competitionsRaw.filter(
    (comp) => comp && (comp.isPrimary || comp.standingsRow || comp.schedule.length || comp.stats.length),
  );
  const primary = competitions.find((comp) => comp.isPrimary) || competitions[0] || null;
  const foundTeam = Boolean(
    coreTeam.id || detail.id || competitions.some((comp) => comp.standingsRow),
  );
  if (!foundTeam) {
    const error = new Error('Team not found');
    error.status = 404;
    throw error;
  }

  if (!rosterRaw.length && primarySlug !== slug) {
    const altRoster = await safeGetJson(`${SITE}/${primarySlug}/teams/${teamId}/roster`, {
      ttl: 21600000,
      timeout: 13000,
    });
    if (Array.isArray(altRoster?.athletes)) rosterRaw = altRoster.athletes;
  }

  const allSchedule = uniqueBy(
    competitions.flatMap((comp) => comp.schedule),
    (match) => match.id,
  ).sort((a, b) => new Date(b.date) - new Date(a.date));
  const upcoming = allSchedule
    .filter((match) => match.status.state === 'pre')
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  const derived = deriveTeamRecord(allSchedule, String(teamId));

  const base = normTeam(detail);
  const venueRaw = coreTeam.venue || detail.venue || {};
  const venue = venueRaw.fullName
    ? {
        name: venueRaw.fullName,
        city: venueRaw.address?.city || '',
        country: venueRaw.address?.country || '',
      }
    : null;

  let coach = null;
  if (coreTeam.coaches?.$ref) {
    try {
      const coachUrl = String(coreTeam.coaches.$ref).replace(/^http:\/\//, 'https://');
      const coachData = await getJson(coachUrl, { ttl: 43200000, timeout: 9000 });
      const first = Array.isArray(coachData) ? coachData[0] : coachData.items?.[0] || coachData;
      if (first && (first.fullName || first.displayName || first.lastName)) {
        coach = {
          id: String(first.id ?? ''),
          name:
            first.fullName ||
            first.displayName ||
            `${first.firstName || ''} ${first.lastName || ''}`.trim(),
        };
      }
    } catch {
      coach = null;
    }
  }

  const primaryLeague = getLeague(primarySlug);
  const primarySeason = Number(primary?.season) || Number(primaryLeague.season) || currentYear();
  const history = [];

  const nextEventsRaw = Array.isArray(detail.nextEvent) ? detail.nextEvent : [];
  const nextEvents = nextEventsRaw
    .map((event) => normalizeMatch(event, primaryLeague))
    .filter((match) => match.id && match.status.state === 'pre');
  const combinedSchedule = uniqueBy(
    [...competitions.flatMap((comp) => comp.schedule), ...nextEvents],
    (match) => match.id,
  ).sort((a, b) => new Date(b.date) - new Date(a.date));
  const combinedUpcoming = combinedSchedule
    .filter((match) => match.status.state === 'pre')
    .sort((a, b) => new Date(a.date) - new Date(b.date));
  const combinedDerived = deriveTeamRecord(combinedSchedule, String(teamId));

  return {
    league: primaryLeague,
    primaryLeagueSlug: primarySlug,
    requestedLeagueSlug: requestedLeague.slug,
    season: primarySeason,
    seasonLabel: primary?.seasonLabel || primaryLeague.seasonName || String(primarySeason),
    seasonOptions: seasonOptions(Number(primaryLeague.season) || currentYear()),
    team: {
      ...base,
      id: base.id || String(teamId),
      name: base.name !== 'Unknown team' ? base.name : coreTeam.displayName || `Team ${teamId}`,
      nickname: base.nickname || coreTeam.nickname || '',
      location: base.location || coreTeam.location || '',
      color: base.color || hexColor(coreTeam.color),
      alternateColor: base.alternateColor || hexColor(coreTeam.alternateColor),
      standingSummary: detail.standingSummary || coreTeam.standingSummary || '',
      venue,
      coach,
    },
    roster: rosterRaw.map(normRosterAthlete).filter((player) => player.id),
    schedule: combinedSchedule,
    upcoming: combinedUpcoming,
    nextMatch: combinedUpcoming[0] || null,
    standingsRow: primary?.standingsRow || null,
    stats: primary?.stats || [],
    derived: combinedDerived,
    competitions,
    history,
    updatedAt: new Date().toISOString(),
  };
}

async function getTeamFixtures(slug, teamId) {
  return withCache(`team-fixtures:${teamId}`, 240000, async () => {
    const ctx = await getTeamContext(slug, teamId);
    const competitionsRaw = await pMap(ctx.teamSlugs, 4, async (compSlug) => {
      const compLeague = getLeague(compSlug);
      const defaultStandings = await getStandings(compSlug, undefined);
      const compSeason =
        Number(defaultStandings.season) || Number(compLeague.season) || currentYear();
      const { schedule, upcoming, nextMatch } = await fetchTeamCompetitionSchedule(
        compSlug,
        compSeason,
        teamId,
        true,
      );
      return {
        league: compLeague,
        season: compSeason,
        seasonLabel:
          (defaultStandings.displayName || compLeague.seasonName || String(compSeason)).trim(),
        schedule,
        upcoming,
        nextMatch,
      };
    });
    return {
      primaryLeagueSlug: ctx.primarySlug,
      requestedLeagueSlug: slug,
      competitions: competitionsRaw.filter(
        (comp) => comp.schedule.length > 0 || comp.league.slug === ctx.primarySlug,
      ),
      updatedAt: new Date().toISOString(),
    };
  });
}

async function getTeamHistory(slug, teamId) {
  return withCache(`team-history:${teamId}`, 1800000, async () => {
    const ctx = await getTeamContext(slug, teamId);
    const primaryLeague = getLeague(ctx.primarySlug);
    const latest = await getStandings(ctx.primarySlug, undefined);
    const primarySeason =
      Number(latest.season) || Number(primaryLeague.season) || currentYear();
    const domestic = ctx.candidateSlugs.filter((candidate) => {
      const league = LEAGUE_MAP.get(candidate);
      return Boolean(league && !league.isTournament);
    });
    const continental = ctx.candidateSlugs.filter((candidate) =>
      TEAM_EURO_COMPETITIONS.test(candidate),
    );
    const historySlugs = uniqueBy([ctx.primarySlug, ...domestic, ...continental], (item) => item).slice(
      0,
      4,
    );
    const tasks = [];
    for (let offset = 1; offset <= 9; offset += 1) {
      for (const histSlug of historySlugs) tasks.push({ year: primarySeason - offset, histSlug });
    }
    const rows = await pMap(tasks, 6, async ({ year, histSlug }) => {
      const standings = await getStandings(histSlug, year);
      if (!standings.groups?.length) return null;
      const histLeague = getLeague(histSlug);
      for (const group of standings.groups) {
        const row = group.entries.find((entry) => entry.team.id === String(teamId));
        if (row) {
          const display = (standings.displayName || '').replace(/\s+/g, ' ').trim();
          const rawGroupName = (group.name || '').replace(/\s+/g, ' ').trim();
          const groupName =
            rawGroupName &&
            rawGroupName !== display &&
            rawGroupName !== histLeague.name &&
            !rawGroupName.includes(histLeague.name) &&
            !/^\d{4}/.test(rawGroupName)
              ? rawGroupName
              : '';
          return {
            season: year,
            seasonLabel: seasonRange(year),
            competition: histLeague.name,
            leagueSlug: histLeague.slug,
            rank: row.rank,
            played: row.played,
            wins: row.wins,
            draws: row.draws,
            losses: row.losses,
            goalsFor: row.goalsFor,
            goalsAgainst: row.goalsAgainst,
            goalDifference: row.goalDifference,
            points: row.points,
            groupName,
          };
        }
      }
      return null;
    });
    const seen = new Set();
    const history = rows
      .filter(Boolean)
      .filter((item) => {
        const key = `${item.season}:${item.leagueSlug}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => b.season - a.season || a.rank - b.rank)
      .slice(0, 16);
    return { league: primaryLeague, history, updatedAt: new Date().toISOString() };
  });
}

/* -------------------------------- player data ------------------------------ */

async function getPlayerBundle(slug, athleteId) {
  const league = getLeague(slug);
  const [overviewResult, coreResult, statsResult] = await Promise.allSettled([
    getJson(`${WEB}/common/v3/sports/soccer/${slug}/athletes/${athleteId}`, {
      ttl: 21600000,
      timeout: 13000,
    }),
    getJson(`${CORE}/leagues/${slug}/athletes/${athleteId}`, {
      ttl: 21600000,
      timeout: 13000,
    }),
    getJson(`${CORE}/leagues/${slug}/athletes/${athleteId}/statistics`, {
      ttl: 600000,
      timeout: 13000,
    }),
  ]);

  const overview = overviewResult.status === 'fulfilled' ? overviewResult.value || {} : {};
  const a = overview.athlete || {};
  const coreAthlete = coreResult.status === 'fulfilled' ? coreResult.value || {} : {};
  const coreStats = statsResult.status === 'fulfilled' ? statsResult.value || {} : null;

  if (!a.id && !coreAthlete.id) {
    const error = new Error('Player not found');
    error.status = 404;
    throw error;
  }

  const teamRaw = a.team || {};
  const team = teamRaw.id
    ? {
        ...normTeam(teamRaw),
        slug: teamRaw.slug || null,
      }
    : null;

  const positionRaw = a.position || coreAthlete.position || {};
  const position = positionRaw.displayName || positionRaw.name || 'Player';
  const positionAbbr = positionRaw.abbreviation || '';
  const jersey = a.jersey || a.displayJersey || coreAthlete.jersey || '';
  const birthPlaceRaw = coreAthlete.birthPlace;
  let birthPlace = '';
  if (typeof birthPlaceRaw === 'string') birthPlace = birthPlaceRaw;
  else if (birthPlaceRaw && typeof birthPlaceRaw === 'object') {
    birthPlace = [birthPlaceRaw.city, birthPlaceRaw.state, birthPlaceRaw.country]
      .filter(Boolean)
      .join(', ');
  }
  const citizenshipRaw = a.citizenship || coreAthlete.citizenship;
  const citizenship =
    typeof citizenshipRaw === 'string'
      ? citizenshipRaw
      : citizenshipRaw?.name || citizenshipRaw?.displayName || a.flag?.alt || '';

  const seasonStats = {
    displayName:
      a.statsSummary?.displayName ||
      overview.season?.displayName ||
      overview.season?.type?.name ||
      league.seasonName ||
      '',
    stats: normalizePlayerSummaryStats(a.statsSummary),
  };

  const playerName = a.displayName || coreAthlete.displayName || a.fullName || 'Player';
  const [photo, history] = await Promise.all([
    getPlayerPhoto(playerName, team?.name || ''),
    getPlayerSeasonHistory(slug, athleteId, Number(league.season) || currentYear()),
  ]);

  return {
    league,
    athlete: {
      id: String(a.id || coreAthlete.id || athleteId),
      name: playerName,
      photo,
      fullName: a.fullName || coreAthlete.fullName || a.displayName || 'Player',
      firstName: a.firstName || coreAthlete.firstName || '',
      lastName: a.lastName || coreAthlete.lastName || '',
      jersey: jersey ? String(jersey) : '',
      position,
      positionAbbr,
      team,
      active: a.active !== undefined ? Boolean(a.active) : true,
      status: a.status?.name || (a.active === false ? 'Inactive' : 'Active'),
      age: a.age ?? coreAthlete.age ?? null,
      dateOfBirth: coreAthlete.dateOfBirth || a.dateOfBirth || null,
      height: a.displayHeight || coreAthlete.displayHeight || null,
      weight: a.displayWeight || coreAthlete.displayWeight || null,
      citizenship,
      birthPlace: birthPlace || null,
      flag: a.flag?.href || coreAthlete.flag?.href || null,
      nationality: a.flag?.alt || citizenship || null,
    },
    seasonLabel: overview.season?.displayName || league.seasonName || '',
    seasonStats,
    careerStats: normalizePlayerCareerStats(coreStats, positionAbbr),
    seasonHistory: history.seasons,
    careerSummary: history.summary,
    updatedAt: new Date().toISOString(),
  };
}

/* --------------------------------- match data ------------------------------ */

function normalizeKeyEvents(summary) {
  const rawEvents = Array.isArray(summary.keyEvents)
    ? summary.keyEvents
    : Array.isArray(summary.scoringPlays)
      ? summary.scoringPlays
      : [];
  const relevant = new Set([
    'goal',
    'goal---header',
    'goal---volley',
    'goal---free-kick',
    'penalty---scored',
    'penalty---missed',
    'own-goal',
    'yellow-card',
    'red-card',
    'second-yellow',
    'substitution',
    'halftime',
    'end-regular-time',
    'end-extra-time',
    'end-penalties',
  ]);
  return rawEvents
    .filter((event) => {
      if (!event) return false;
      const type = event.type?.type || '';
      return (
        event.scoringPlay ||
        relevant.has(type) ||
        /goal|card|substitution|half|end regular|penalt/i.test(event.type?.text || '')
      );
    })
    .slice(0, 90)
    .map((event, index) => ({
      id: String(event.id ?? index),
      order: index,
      minute: event.clock?.displayValue || '',
      clockValue: Number(event.clock?.value) || 0,
      type: event.type?.type || 'event',
      label: event.type?.text || 'Event',
      text: event.text || event.shortText || '',
      scoring: Boolean(event.scoringPlay),
      teamId: event.team?.id ? String(event.team.id) : null,
      teamName: event.team?.displayName || null,
      players: (event.participants || [])
        .map((item) => item.athlete?.displayName || item.athlete?.shortName)
        .filter(Boolean),
    }));
}

function normalizeMatchStats(summary) {
  const teams = summary.boxscore?.teams || [];
  if (teams.length < 2) return [];
  const home = teams.find((team) => team.homeAway === 'home') || teams[0];
  const away = teams.find((team) => team.homeAway === 'away') || teams[1];
  const awayByName = new Map((away.statistics || []).map((stat) => [stat.name, stat]));
  const stats = [];
  const seen = new Set();
  for (const stat of home.statistics || []) {
    if (!stat || seen.has(stat.name)) continue;
    const other = awayByName.get(stat.name);
    if (!other) continue;
    seen.add(stat.name);
    const homeNum = Number.parseFloat(stat.displayValue);
    const awayNum = Number.parseFloat(other.displayValue);
    stats.push({
      name: stat.name,
      label: prettyLabel(stat.label || stat.name || ''),
      home: String(stat.displayValue ?? ''),
      away: String(other.displayValue ?? ''),
      homeNum: Number.isFinite(homeNum) ? homeNum : null,
      awayNum: Number.isFinite(awayNum) ? awayNum : null,
    });
  }
  const priority = (name) => {
    const map = {
      possessionPct: 1,
      totalShots: 2,
      shotsOnTarget: 3,
      wonCorners: 4,
      saves: 5,
      foulsCommitted: 6,
      offsides: 7,
      yellowCards: 8,
      redCards: 9,
      accuratePasses: 10,
      passPct: 11,
      crosses: 12,
      tackles: 13,
    };
    return map[name] ?? 30;
  };
  return stats.sort((a, b) => priority(a.name) - priority(b.name));
}

function normalizeLineups(summary) {
  const sides = Array.isArray(summary.rosters) ? summary.rosters : [];
  return sides.map((side) => {
    const roster = Array.isArray(side.roster) ? side.roster : [];
    const mapPlayer = (item) => ({
      id: String(item.athlete?.id ?? ''),
      name: item.athlete?.displayName || item.athlete?.fullName || 'Player',
      jersey: item.jersey || item.athlete?.jersey || '',
      position:
        item.position?.abbreviation || item.position?.name || item.position?.displayName || '',
      starter: Boolean(item.starter),
      active: item.active !== false,
      subbedIn: Boolean(item.subbedIn),
      subbedOut: Boolean(item.subbedOut),
    });
    const active = roster.filter((item) => item && item.athlete && item.active !== false);
    return {
      homeAway: side.homeAway || '',
      team: {
        ...normTeam(side.team),
        logo: bestLogo(side.team?.logos) || (typeof side.team?.logo === 'string' ? side.team.logo : null),
      },
      formation: side.formation || '',
      starters: active.filter((item) => item.starter).map(mapPlayer),
      substitutes: active.filter((item) => !item.starter).map(mapPlayer),
    };
  });
}

async function getMatchBundle(slug, eventId) {
  const league = getLeague(slug);
  const summary = await getJson(`${SITE}/${slug}/summary?event=${eventId}`, {
    ttl: 30000,
    timeout: 15000,
  });
  const header = summary.header || {};
  const competition = header.competitions?.[0] || {};
  const match = normalizeMatch(
    {
      id: eventId,
      date: competition.date || header.date,
      competitions: [competition],
    },
    league,
  );
  const venueInfo = summary.gameInfo?.venue || {};
  match.venue = venueInfo.fullName || competition.venue?.fullName || match.venue || null;
  const attendance = summary.gameInfo?.attendance ?? competition.attendance ?? null;

  return {
    league,
    match: { ...match, attendance: attendance || null },
    events: normalizeKeyEvents(summary),
    stats: normalizeMatchStats(summary),
    lineups: normalizeLineups(summary),
    updatedAt: new Date().toISOString(),
  };
}

/* ---------------------------------- search --------------------------------- */

async function searchAll(query) {
  const q = String(query || '').trim().slice(0, 80);
  if (q.length < 2) {
    return { query: q, leagues: [], teams: [], players: [], articles: [] };
  }
  return withCache(`search:${q.toLowerCase()}`, 300000, async () => {
    const needle = q.toLowerCase();
    const leagues = LEAGUES.filter((league) => {
      const haystack = `${league.name} ${league.shortName} ${league.country} ${league.slug}`.toLowerCase();
      return haystack.includes(needle);
    })
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(needle) ? 0 : 1;
        const bStarts = b.name.toLowerCase().startsWith(needle) ? 0 : 1;
        return aStarts - bStarts || a.name.localeCompare(b.name);
      })
      .slice(0, 8);

    let teams = [];
    let players = [];
    let articles = [];

    try {
      const data = await getJson(
        `${WEB}/search/v2?query=${encodeURIComponent(q)}&sport=soccer&limit=8`,
        { ttl: 300000, timeout: 9000 },
      );
      for (const group of data.results || []) {
        const contents = Array.isArray(group.contents) ? group.contents : [];
        if (group.type === 'team') {
          teams = contents
            .filter((item) => item.type === 'team')
            .map((item) => {
              const uidId = String(item.uid || '').split('~t:')[1] || '';
              return {
                id: uidId || String(item.id || ''),
                name: item.displayName || 'Team',
                subtitle: item.subtitle || '',
                leagueSlug: item.defaultLeagueSlug || null,
                logo: item.image?.default || item.image?.url || null,
              };
            })
            .filter((item) => item.id && item.leagueSlug)
            .slice(0, 6);
        } else if (group.type === 'player') {
          players = contents
            .map((item) => {
              const uidId = String(item.uid || '').split('~a:')[1] || '';
              return {
                id: uidId || String(item.id || ''),
                name: item.displayName || 'Player',
                teamName: item.subtitle || '',
                leagueSlug: item.defaultLeagueSlug || null,
                description: item.description || '',
                image: item.image?.default || null,
              };
            })
            .filter((item) => item.id && item.leagueSlug)
            .slice(0, 8);
        } else if (group.type === 'article') {
          articles = contents.slice(0, 4).map((item) => ({
            id: String(item.id || ''),
            title: item.displayName || '',
            link: item.link?.web || item.link?.href || '',
            image: item.images?.[0]?.url || item.image?.default || null,
            date: item.date || null,
          }));
        }
      }
    } catch {
      // Local league results still work if ESPN search is unavailable.
    }

    if (!articles.length) {
      articles = (await getNewsForSearch(4)).map((article) => ({
        id: article.id,
        title: article.title,
        link: article.link,
        image: article.image,
        date: article.published,
      }));
    }

    return { query: q, leagues, teams, players, articles };
  });
}

/* ---------------------------------- routes --------------------------------- */

function sendJson(res, status, body) {
  const payload = JSON.stringify(body);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(payload);
}

function notFound(pathname) {
  const error = new Error(`No API route for ${pathname}`);
  error.status = 404;
  return error;
}

export async function handleApi(req, res, url) {
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  const path = pathname.replace(/^\/api\/?/, '');
  const query = url.searchParams;

  try {
    if (path === 'health') {
      return sendJson(res, 200, {
        ok: true,
        leagues: LEAGUES.length,
        time: new Date().toISOString(),
      });
    }

    if (path === 'leagues') {
      const countries = [...new Set(LEAGUES.map((league) => league.country).filter(Boolean))].sort(
        (a, b) => a.localeCompare(b),
      );
      return sendJson(res, 200, {
        leagues: LEAGUES,
        count: LEAGUES.length,
        countries,
        topSlugs: TOP_SLUGS.filter((slug) => LEAGUE_MAP.has(slug)),
        updatedAt: new Date().toISOString(),
      });
    }

    if (path === 'scores') {
      const data = await getScores(query.get('date'), query.get('scope') || 'all');
      return sendJson(res, 200, data);
    }

    if (path === 'league') {
      const bundle = await getLeagueBundle(query.get('slug') || '', query.get('season'));
      return sendJson(res, 200, bundle);
    }

    const leagueMatch = path.match(/^league\/([^/]+)$/);
    if (leagueMatch) {
      const slug = decodeURIComponent(leagueMatch[1]);
      if (!SLUG_RE.test(slug)) throw notFound(pathname);
      const bundle = await getLeagueBundle(slug, query.get('season'));
      return sendJson(res, 200, bundle);
    }

    const leagueHistoryMatch = path.match(/^league\/([^/]+)\/history$/);
    if (leagueHistoryMatch) {
      const slug = decodeURIComponent(leagueHistoryMatch[1]);
      if (!SLUG_RE.test(slug)) throw notFound(pathname);
      const data = await getLeagueHistory(slug);
      return sendJson(res, 200, data);
    }

    const leagueScoreboardMatch = path.match(/^league\/([^/]+)\/scoreboard$/);
    if (leagueScoreboardMatch) {
      const slug = decodeURIComponent(leagueScoreboardMatch[1]);
      if (!SLUG_RE.test(slug)) throw notFound(pathname);
      const data = await getLeagueScoreboard(slug, query.get('date'));
      return sendJson(res, 200, data);
    }

    const teamFixturesMatch = path.match(/^team\/([^/]+)\/([^/]+)\/fixtures$/);
    if (teamFixturesMatch) {
      const slug = decodeURIComponent(teamFixturesMatch[1]);
      const teamId = decodeURIComponent(teamFixturesMatch[2]);
      if (!SLUG_RE.test(slug) || !ID_RE.test(teamId)) throw notFound(pathname);
      const data = await getTeamFixtures(slug, teamId);
      return sendJson(res, 200, data);
    }

    const teamHistoryMatch = path.match(/^team\/([^/]+)\/([^/]+)\/history$/);
    if (teamHistoryMatch) {
      const slug = decodeURIComponent(teamHistoryMatch[1]);
      const teamId = decodeURIComponent(teamHistoryMatch[2]);
      if (!SLUG_RE.test(slug) || !ID_RE.test(teamId)) throw notFound(pathname);
      const data = await getTeamHistory(slug, teamId);
      return sendJson(res, 200, data);
    }

    const teamMatch = path.match(/^team\/([^/]+)\/([^/]+)$/);
    if (teamMatch) {
      const slug = decodeURIComponent(teamMatch[1]);
      const teamId = decodeURIComponent(teamMatch[2]);
      if (!SLUG_RE.test(slug) || !ID_RE.test(teamId)) throw notFound(pathname);
      const data = await getTeamBundle(slug, teamId, query.get('season'));
      return sendJson(res, 200, data);
    }

    const playerMatch = path.match(/^player\/([^/]+)\/([^/]+)$/);
    if (playerMatch) {
      const slug = decodeURIComponent(playerMatch[1]);
      const athleteId = decodeURIComponent(playerMatch[2]);
      if (!SLUG_RE.test(slug) || !ID_RE.test(athleteId)) throw notFound(pathname);
      const data = await getPlayerBundle(slug, athleteId);
      return sendJson(res, 200, data);
    }

    const matchMatch = path.match(/^match\/([^/]+)\/([^/]+)$/);
    if (matchMatch) {
      const slug = decodeURIComponent(matchMatch[1]);
      const eventId = decodeURIComponent(matchMatch[2]);
      if (!SLUG_RE.test(slug) || !ID_RE.test(eventId)) throw notFound(pathname);
      const data = await getMatchBundle(slug, eventId);
      return sendJson(res, 200, data);
    }

    if (path === 'news') {
      const data = await getNews();
      return sendJson(res, 200, data);
    }

    if (path === 'search') {
      const data = await searchAll(query.get('q') || '');
      return sendJson(res, 200, data);
    }

    throw notFound(pathname);
  } catch (error) {
    const status = error?.status === 404 ? 404 : error?.status === 400 ? 400 : 502;
    const message =
      status === 404
        ? 'We could not find that page.'
        : 'The football data source did not answer. Try again shortly.';
    if (status !== 404) console.error(`[api] ${pathname}:`, error?.message || error);
    return sendJson(res, status, { error: message });
  }
}

export { LEAGUES };
