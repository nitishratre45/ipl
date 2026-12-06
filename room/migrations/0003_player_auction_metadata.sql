-- Preserve source metadata for each IPL auction lot.
ALTER TABLE players ADD COLUMN auction_set_number INTEGER;
ALTER TABLE players ADD COLUMN auction_serial_no INTEGER;
ALTER TABLE players ADD COLUMN auction_lot_no INTEGER;
ALTER TABLE players ADD COLUMN age INTEGER;
ALTER TABLE players ADD COLUMN is_capped INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN is_overseas INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN previous_team TEXT;
ALTER TABLE players ADD COLUMN rtm_used INTEGER NOT NULL DEFAULT 0;
