# IPL 2027 data sources and refresh policy

## Official team purse and registration summary
Use BCCI/IPL media advisory as source of truth for registration totals, franchise squad counts, remaining purse, available slots and overseas slots:
https://www.iplt20.com/news/article/1-220-players-feature-on-auction-register-for-tata-ipl-2027-player-auction

## Named players and base prices
The current partial named player data is taken from the Cricbuzz report by Vijay Tagore (29 Nov 2026):
https://www.cricbuzz.com/cricket-news/141043/ben-stokes-registers-for-ipl-2027-auction-12-bangladesh-players-also-listed

That report explicitly lists the 14 capped Indian registrants and their base prices, and Ben Stokes at INR 2 crore. It does not provide the complete 1,220-name list or every player's base price. Do not fabricate missing values.

## Final auction list
BCCI says the final auction list and player sets are expected on 4 Dec 2026. Replace the initial register only after the official final list is published. Keep source URL, fetched date, player status and base price provenance on each record.

## Price semantics
`basePrice` is the player's starting bid, not the amount a franchise will pay. Final sale price is created during the game auction and must be stored separately per room.
