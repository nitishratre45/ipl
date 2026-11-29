PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rooms (
  code TEXT PRIMARY KEY CHECK(length(code)=6),
  name TEXT NOT NULL,
  visibility TEXT NOT NULL CHECK(visibility IN ('public','private')),
  password_hash TEXT,
  status TEXT NOT NULL CHECK(status IN ('waiting','auction','completed','cancelled')),
  season INTEGER NOT NULL DEFAULT 2027,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS room_members (
  room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  user_id TEXT NOT NULL,
  franchise_id TEXT,
  joined_at TEXT NOT NULL,
  PRIMARY KEY(room_code,user_id),
  UNIQUE(room_code,franchise_id)
);

CREATE TABLE IF NOT EXISTS auction_state (
  room_code TEXT PRIMARY KEY REFERENCES rooms(code) ON DELETE CASCADE,
  current_player_id TEXT,
  current_bid INTEGER NOT NULL DEFAULT 0 CHECK(current_bid>=0),
  current_bidder_id TEXT,
  lot_status TEXT NOT NULL DEFAULT 'idle',
  ends_at INTEGER,
  version INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS room_squads (
  room_code TEXT NOT NULL,
  user_id TEXT NOT NULL,
  player_id TEXT NOT NULL,
  price INTEGER NOT NULL CHECK(price>=0),
  acquired_at TEXT NOT NULL,
  PRIMARY KEY(room_code,user_id,player_id),
  FOREIGN KEY(room_code,user_id) REFERENCES room_members(room_code,user_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS auction_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_code TEXT NOT NULL REFERENCES rooms(code) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  actor_user_id TEXT,
  payload_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rooms_visibility_status ON rooms(visibility,status,created_at);
CREATE INDEX IF NOT EXISTS idx_room_members_code ON room_members(room_code);
CREATE INDEX IF NOT EXISTS idx_auction_events_room ON auction_events(room_code,id);
