-- No default/backfill: existing auctions retain their legacy increment policy.
ALTER TABLE auction.auction ADD COLUMN bid_increment_percent NUMERIC(10,4);
ALTER TABLE auction.auction ADD CONSTRAINT ck_auction_bid_increment_percent
    CHECK (bid_increment_percent IS NULL OR bid_increment_percent >= 5);
