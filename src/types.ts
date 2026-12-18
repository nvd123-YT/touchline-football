export interface League {
  slug: string;
  name: string;
  shortName: string;
  abbreviation: string;
  isTournament: boolean;
  country: string;
  countryAbbr: string;
  flag: string | null;
  logo: string | null;
  season: number | null;
  seasonName: string;
}

export interface MatchTeam {
  id: string;
  name: string;
  shortName: string;
  location: string;
  nickname: string;
  abbreviation: string;
  logo: string | null;
  color: string | null;
  alternateColor: string | null;
  score: number | null;
  shootoutScore: number | null;
  winner: boolean;
  linescores: string[];
}

export interface MatchStatus {
  state: 'pre' | 'in' | 'post';
  description: string;
  detail: string;
  shortDetail: string;
  clock: string | null;
  period: number | null;
  completed: boolean;
}

export interface Match {
  id: string;
  leagueSlug: string;
  leagueName: string;
  leagueShortName: string;
  leagueLogo: string | null;
  leagueCountry: string;
  date: string;
  status: MatchStatus;
  venue: string | null;
  note: string | null;
  aggregate: { home: number | null; away: number | null } | null;
  stage: string | null;
  stageLabel: string | null;
  leg: string | null;
  home: MatchTeam;
  away: MatchTeam;
}

export interface StandingNote {
  description: string;
  color: string | null;
}

export interface StandingEntry {
  rank: number;
  team: MatchTeam;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: string[];
  note: StandingNote | null;
  deductions: number;
  groupName?: string;
}

export interface StandingsGroup {
  id: string;
  name: string;
  abbreviation: string;
  entries: StandingEntry[];
}

export interface StandingsData {
  season: number | null;
  displayName: string;
  groups: StandingsGroup[];
}

export interface Leader {
  rank: number;
  athleteId: string;
  name: string;
  shortName: string;
  teamName: string | null;
  teamLogo: string | null;
  position: string | null;
  jersey: string | null;
  value: number;
  displayValue: string;
  matches: number | null;
  statValue: number;
  statName: string;
}

export interface TeamSummary extends MatchTeam {
  rank: number | null;
  points: number | null;
  played: number | null;
  groupName: string | null;
}

export interface NewsArticle {
  id: string;
  title: string;
  description: string;
  link: string;
  source: string;
  sourceKey: string;
  published: string;
  image: string | null;
  author: string | null;
  category: string;
}

export interface NewsResponse {
  articles: NewsArticle[];
  sources: { key: string; name: string; count: number }[];
  total: number;
  usingFallback: boolean;
  updatedAt: string;
}

export interface LeaguesResponse {
  leagues: League[];
  count: number;
  countries: string[];
  topSlugs: string[];
  updatedAt: string;
}

export interface ScoresResponse {
  date: string;
  scope: 'top' | 'all';
  today: string;
  leagues: { league: League; matches: Match[] }[];
  totalMatches: number;
  liveCount: number;
  scanned: number;
  loaded: number;
  totalLeagues: number;
  totalCountries: number;
  updatedAt: string;
}

export interface BracketRound {
  stage: string;
  label: string;
  matches: Match[];
  placeholders?: number;
}

export interface LeagueHistoryEntry {
  season: number;
  seasonLabel: string;
  champion: MatchTeam;
  points: number;
  played: number;
  goalDifference: number;
  runnerUp: MatchTeam | null;
  runnerUpPoints: number | null;
}

export interface LeagueHistoryResponse {
  league: League;
  seasons: LeagueHistoryEntry[];
}

export interface LeagueBundle {
  league: League;
  season: number;
  seasonDisplay: string;
  seasonOptions: number[];
  standings: StandingsData;
  leaders: { goals: Leader[]; assists: Leader[] };
  teams: TeamSummary[];
  fixtures: Match[];
  bracket?: BracketRound[];
  earlyRounds?: BracketRound[];
  news: NewsArticle[];
  updatedAt: string;
}

export interface LeagueScoreboardResponse {
  league: League;
  date: string;
  matches: Match[];
}

export interface PlayerStat {
  name: string;
  label: string;
  value: number;
  displayValue: string;
}

export interface StatCategory {
  name: string;
  displayName: string;
  stats: PlayerStat[];
}

export interface RosterPlayer {
  id: string;
  name: string;
  shortName: string;
  jersey: string;
  position: string;
  positionAbbr: string;
  positionGroup: 'Goalkeepers' | 'Defenders' | 'Midfielders' | 'Forwards' | 'Other';
  age: number | null;
  nationality: string | null;
  flag: string | null;
  injured: boolean;
  active: boolean;
}

export interface DerivedTeamRecord {
  recent: {
    match: Match;
    isHome: boolean;
    goalsFor: number;
    goalsAgainst: number;
    result: 'W' | 'D' | 'L';
    opponent: MatchTeam;
    date: string;
  }[];
  form: ('W' | 'D' | 'L')[];
  record: {
    played: number;
    wins: number;
    draws: number;
    losses: number;
    goalsFor: number;
    goalsAgainst: number;
    cleanSheets: number;
    failedToScore: number;
    avgGoalsFor: number;
    avgGoalsAgainst: number;
    biggestWin: {
      score: string;
      opponent: string;
      date: string;
      home: boolean;
    } | null;
  };
  homeRecord: { played: number; wins: number; draws: number; losses: number; goalsFor: number; goalsAgainst: number };
  awayRecord: { played: number; wins: number; draws: number; losses: number; goalsFor: number; goalsAgainst: number };
}

export interface TeamCompetition {
  league: League;
  season: number;
  seasonLabel: string;
  standingsRow: StandingEntry | null;
  stats: StatCategory[];
  schedule: Match[];
  upcoming: Match[];
  nextMatch: Match | null;
  derived: DerivedTeamRecord;
  isPrimary: boolean;
}

export interface TeamHistoryEntry {
  season: number;
  seasonLabel: string;
  competition: string;
  leagueSlug?: string;
  rank: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  groupName: string;
}

export interface PlayerSeasonRecord {
  season: number;
  seasonLabel: string;
  appearances: number;
  starts: number;
  goals: number;
  assists: number;
  minutes: number;
  yellowCards: number;
  redCards: number;
  cleanSheets: number | null;
  goalsConceded: number | null;
  saves: number | null;
}

export interface PlayerCareerSummary {
  seasons: number;
  appearances: number;
  goals: number;
  assists: number;
  minutes: number;
  bestSeason: { seasonLabel: string; goals: number; assists: number } | null;
}

export interface TeamBundle {
  league: League;
  primaryLeagueSlug?: string;
  requestedLeagueSlug?: string;
  season: number;
  seasonLabel: string;
  seasonOptions: number[];
  team: MatchTeam & {
    nickname: string;
    standingSummary: string;
    venue: { name: string; city: string; country: string } | null;
    coach: { id: string; name: string } | null;
  };
  roster: RosterPlayer[];
  schedule: Match[];
  upcoming: Match[];
  nextMatch: Match | null;
  standingsRow: StandingEntry | null;
  stats: StatCategory[];
  derived: DerivedTeamRecord;
  competitions?: TeamCompetition[];
  history?: TeamHistoryEntry[];
  updatedAt: string;
}

export interface TeamFixturesResponse {
  primaryLeagueSlug: string;
  requestedLeagueSlug: string;
  competitions: {
    league: League;
    season: number;
    seasonLabel: string;
    schedule: Match[];
    upcoming: Match[];
    nextMatch: Match | null;
  }[];
  updatedAt: string;
}

export interface TeamHistoryResponse {
  league: League;
  history: TeamHistoryEntry[];
  updatedAt: string;
}

export interface PlayerBundle {
  league: League;
  athlete: {
    id: string;
    name: string;
    fullName: string;
    firstName: string;
    lastName: string;
    jersey: string;
    position: string;
    positionAbbr: string;
    team: (MatchTeam & { slug: string | null }) | null;
    active: boolean;
    status: string;
    age: number | null;
    dateOfBirth: string | null;
    height: string | null;
    weight: string | null;
    citizenship: string;
    birthPlace: string | null;
    flag: string | null;
    nationality: string | null;
    photo: string | null;
  };
  seasonLabel: string;
  seasonStats: { displayName: string; stats: PlayerStat[] };
  careerStats: StatCategory[];
  seasonHistory?: PlayerSeasonRecord[];
  careerSummary?: PlayerCareerSummary | null;
  updatedAt: string;
}

export interface MatchEvent {
  id: string;
  order: number;
  minute: string;
  clockValue: number;
  type: string;
  label: string;
  text: string;
  scoring: boolean;
  teamId: string | null;
  teamName: string | null;
  players: string[];
}

export interface MatchStat {
  name: string;
  label: string;
  home: string;
  away: string;
  homeNum: number | null;
  awayNum: number | null;
}

export interface LineupPlayer {
  id: string;
  name: string;
  jersey: string;
  position: string;
  starter: boolean;
  active: boolean;
  subbedIn: boolean;
  subbedOut: boolean;
}

export interface Lineup {
  homeAway: string;
  team: MatchTeam;
  formation: string;
  starters: LineupPlayer[];
  substitutes: LineupPlayer[];
}

export interface MatchBundle {
  league: League;
  match: Match & { attendance: number | null };
  events: MatchEvent[];
  stats: MatchStat[];
  lineups: Lineup[];
  updatedAt: string;
}

export interface SearchResponse {
  query: string;
  leagues: League[];
  teams: {
    id: string;
    name: string;
    subtitle: string;
    leagueSlug: string;
    logo: string | null;
  }[];
  players: {
    id: string;
    name: string;
    teamName: string;
    leagueSlug: string;
    description: string;
    image: string | null;
  }[];
  articles: {
    id: string;
    title: string;
    link: string;
    image: string | null;
    date: string | null;
  }[];
}
