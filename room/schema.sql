-- IPL Auction Rooms D1 schema
-- Database: ipl-auction-rooms
CREATE TABLE rooms (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  host_name TEXT NOT NULL,
  visibility TEXT NOT NULL CHECK(visibility IN ('public','private')),
  team_id TEXT NOT NULL,
  auction_type TEXT NOT NULL CHECK(auction_type IN ('mega','mini')),
  status TEXT NOT NULL DEFAULT 'waiting' CHECK(status IN ('waiting','live','completed')),
  purse_total INTEGER NOT NULL DEFAULT 13000,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE members (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  display_name TEXT NOT NULL,
  team_id TEXT NOT NULL,
  is_host INTEGER NOT NULL DEFAULT 0,
  joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  purse_remaining INTEGER NOT NULL DEFAULT 13000,
  retention_deduction INTEGER NOT NULL DEFAULT 0,
  UNIQUE(room_code,team_id),
  UNIQUE(room_code,display_name)
);
CREATE TABLE players (
  id TEXT PRIMARY KEY,
  room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  name TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'India',
  role TEXT NOT NULL DEFAULT 'All-rounder',
  base_price INTEGER NOT NULL DEFAULT 50,
  status TEXT NOT NULL DEFAULT 'upcoming' CHECK(status IN ('upcoming','bidding','sold','unsold')),
  sold_to TEXT,
  sold_price INTEGER,
  auction_set_number INTEGER,
  auction_serial_no INTEGER,
  auction_lot_no INTEGER,
  age INTEGER,
  is_capped INTEGER NOT NULL DEFAULT 0,
  is_overseas INTEGER NOT NULL DEFAULT 0,
  previous_team TEXT,
  rtm_used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE bids (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  team_id TEXT NOT NULL,
  amount INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE squads (
  room_code TEXT NOT NULL,
  team_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  price INTEGER NOT NULL,
  PRIMARY KEY(room_code,team_id,player_id)
);
CREATE TABLE auction_state (
  room_code TEXT PRIMARY KEY REFERENCES rooms(code) ON DELETE CASCADE,
  current_player_id TEXT,
  current_bid INTEGER NOT NULL DEFAULT 0,
  current_member_id TEXT,
  current_team_id TEXT,
  timer_seconds INTEGER NOT NULL DEFAULT 10,
  deadline_ms INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_rooms_public ON rooms(visibility,status,created_at);
CREATE INDEX idx_players_room ON players(room_code,status);
CREATE INDEX idx_players_room_auction ON players(room_code,auction_serial_no,status,auction_set_number,auction_lot_no);
CREATE INDEX idx_members_room_joined ON members(room_code,joined_at);
CREATE INDEX idx_bids_room ON bids(room_code,id);

CREATE TABLE chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX idx_chat_room ON chat_messages(room_code,id);

-- IPL 2027 central data mirror (synced from validated API snapshots)
CREATE TABLE IF NOT EXISTS ipl_2027_teams (team_id TEXT PRIMARY KEY, short_name TEXT NOT NULL UNIQUE, team_name TEXT NOT NULL, season_year INTEGER NOT NULL, source TEXT NOT NULL, source_updated_at TEXT, raw_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS ipl_2027_squad_players (player_id TEXT PRIMARY KEY, team_id TEXT NOT NULL, short_name TEXT NOT NULL, player_name TEXT NOT NULL, nationality TEXT, role TEXT, is_overseas INTEGER NOT NULL DEFAULT 0, is_capped INTEGER NOT NULL DEFAULT 0, winning_bid_crore REAL, winning_bid_display TEXT, squad_status TEXT, previous_team TEXT, age INTEGER, source TEXT NOT NULL, raw_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_ipl_2027_squad_team ON ipl_2027_squad_players(short_name,player_name);
CREATE TABLE IF NOT EXISTS ipl_2027_auction_pool (player_id TEXT PRIMARY KEY, player_name TEXT NOT NULL, nationality TEXT, role TEXT, is_overseas INTEGER NOT NULL DEFAULT 0, is_capped INTEGER NOT NULL DEFAULT 0, base_price_crore REAL, base_price_display TEXT, status TEXT, rtm_used INTEGER NOT NULL DEFAULT 0, previous_team TEXT, age INTEGER, set_number INTEGER, serial_no INTEGER, lot_no INTEGER, source TEXT NOT NULL, raw_json TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS idx_ipl_2027_pool_lot ON ipl_2027_auction_pool(set_number,serial_no);
CREATE TABLE IF NOT EXISTS ipl_2027_data_sync (dataset TEXT PRIMARY KEY, season_year INTEGER NOT NULL, record_count INTEGER NOT NULL, source TEXT NOT NULL, source_status TEXT, synced_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
