-- Configurable, server-synchronized bidding timer
ALTER TABLE auction_state ADD COLUMN timer_seconds INTEGER NOT NULL DEFAULT 10;
ALTER TABLE auction_state ADD COLUMN deadline_ms INTEGER NOT NULL DEFAULT 0;
