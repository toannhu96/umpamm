/**
 * Team tables. Keys are the abbreviations used in rules (ESPN's). Each feed
 * names teams differently, so every entry carries what the other feeds use.
 */
export interface Team {
  /** Nickname as it ends the team's full name, e.g. "Maple Leafs". */
  nickname: string;
  /** Abbreviation in the league's own API when it differs from the key. */
  leagueAbbreviation?: string;
}

const team = (nickname: string, leagueAbbreviation?: string): Team => ({
  nickname,
  leagueAbbreviation,
});

const NHL: Record<string, Team> = {
  ANA: team("Ducks"),
  BOS: team("Bruins"),
  BUF: team("Sabres"),
  CGY: team("Flames"),
  CAR: team("Hurricanes"),
  CHI: team("Blackhawks"),
  COL: team("Avalanche"),
  CBJ: team("Blue Jackets"),
  DAL: team("Stars"),
  DET: team("Red Wings"),
  EDM: team("Oilers"),
  FLA: team("Panthers"),
  LA: team("Kings", "LAK"),
  MIN: team("Wild"),
  MTL: team("Canadiens"),
  NSH: team("Predators"),
  NJ: team("Devils", "NJD"),
  NYI: team("Islanders"),
  NYR: team("Rangers"),
  OTT: team("Senators"),
  PHI: team("Flyers"),
  PIT: team("Penguins"),
  SJ: team("Sharks", "SJS"),
  SEA: team("Kraken"),
  STL: team("Blues"),
  TB: team("Lightning", "TBL"),
  TOR: team("Maple Leafs"),
  UTAH: team("Mammoth", "UTA"),
  VAN: team("Canucks"),
  VGK: team("Golden Knights"),
  WSH: team("Capitals"),
  WPG: team("Jets"),
};

const NBA: Record<string, Team> = {
  ATL: team("Hawks"),
  BOS: team("Celtics"),
  BKN: team("Nets"),
  CHA: team("Hornets"),
  CHI: team("Bulls"),
  CLE: team("Cavaliers"),
  DAL: team("Mavericks"),
  DEN: team("Nuggets"),
  DET: team("Pistons"),
  GS: team("Warriors"),
  HOU: team("Rockets"),
  IND: team("Pacers"),
  LAC: team("Clippers"),
  LAL: team("Lakers"),
  MEM: team("Grizzlies"),
  MIA: team("Heat"),
  MIL: team("Bucks"),
  MIN: team("Timberwolves"),
  NO: team("Pelicans"),
  NY: team("Knicks"),
  OKC: team("Thunder"),
  ORL: team("Magic"),
  PHI: team("76ers"),
  PHX: team("Suns"),
  POR: team("Trail Blazers"),
  SAC: team("Kings"),
  SA: team("Spurs"),
  TOR: team("Raptors"),
  UTAH: team("Jazz"),
  WSH: team("Wizards"),
};

export const TEAMS = { nhl: NHL, nba: NBA } as const;
export type League = keyof typeof TEAMS;

export const teamOf = (league: League, abbreviation: string): Team => {
  const found = TEAMS[league][abbreviation];
  if (!found) throw new Error(`Unknown ${league} team "${abbreviation}"`);
  return found;
};
