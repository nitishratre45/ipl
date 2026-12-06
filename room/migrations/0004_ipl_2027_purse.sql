-- IPL 2027 mini-auction purse and retention deductions.
ALTER TABLE members ADD COLUMN retention_deduction INTEGER NOT NULL DEFAULT 0;
UPDATE rooms SET purse_total=13000;
UPDATE members SET retention_deduction=CASE team_id WHEN 'CSK' THEN 200 WHEN 'DC' THEN 550 WHEN 'KKR' THEN 600 ELSE 0 END;
UPDATE members SET purse_remaining=13000-retention_deduction-COALESCE((SELECT SUM(s.price) FROM squads s WHERE s.room_code=members.room_code AND s.team_id=members.team_id),0);
