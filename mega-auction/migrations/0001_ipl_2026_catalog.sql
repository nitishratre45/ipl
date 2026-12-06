-- Mega Auction / IPL 2026 master catalog and room retention
-- Source: https://iplauctiongame.com/ipl-2026-squads
-- D1 database: ipl-auction-rooms

CREATE TABLE IF NOT EXISTS ipl_2026_teams (
  team_id TEXT PRIMARY KEY,
  team_name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  season_year INTEGER NOT NULL DEFAULT 2026,
  source_url TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS ipl_2026_players (
  player_id TEXT PRIMARY KEY,
  team_id TEXT NOT NULL REFERENCES ipl_2026_teams(team_id),
  player_name TEXT NOT NULL,
  role TEXT NOT NULL,
  country TEXT NOT NULL,
  is_overseas INTEGER NOT NULL DEFAULT 0,
  previous_price_lakh INTEGER,
  price_source TEXT,
  is_replacement INTEGER NOT NULL DEFAULT 0,
  is_active INTEGER NOT NULL DEFAULT 1,
  source_url TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_ipl_2026_players_team ON ipl_2026_players(team_id, player_name);
CREATE INDEX IF NOT EXISTS idx_ipl_2026_players_name ON ipl_2026_players(player_name);

CREATE TABLE IF NOT EXISTS mega_room_retention (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  team_id TEXT NOT NULL,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES ipl_2026_players(player_id),
  retention_price_lakh INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(room_code, player_id),
  UNIQUE(room_code, team_id, player_id)
);
CREATE INDEX IF NOT EXISTS idx_mega_retention_room_team ON mega_room_retention(room_code, team_id);

INSERT INTO ipl_2026_teams(team_id, team_name, short_name, season_year, source_url) VALUES
('MI','Mumbai Indians','MI',2026,'https://iplauctiongame.com/ipl-2026-squads'),
('CSK','Chennai Super Kings','CSK',2026,'https://iplauctiongame.com/ipl-2026-squads'),
('RCB','Royal Challengers Bengaluru','RCB',2026,'https://iplauctiongame.com/ipl-2026-squads'),
('KKR','Kolkata Knight Riders','KKR',2026,'https://iplauctiongame.com/ipl-2026-squads'),
('DC','Delhi Capitals','DC',2026,'https://iplauctiongame.com/ipl-2026-squads'),
('PBKS','Punjab Kings','PBKS',2026,'https://iplauctiongame.com/ipl-2026-squads'),
('RR','Rajasthan Royals','RR',2026,'https://iplauctiongame.com/ipl-2026-squads'),
('SRH','Sunrisers Hyderabad','SRH',2026,'https://iplauctiongame.com/ipl-2026-squads'),
('GT','Gujarat Titans','GT',2026,'https://iplauctiongame.com/ipl-2026-squads'),
('LSG','Lucknow Super Giants','LSG',2026,'https://iplauctiongame.com/ipl-2026-squads')
ON CONFLICT(team_id) DO UPDATE SET team_name=excluded.team_name, source_url=excluded.source_url;
