-- psql only. Run on a disposable QA database after Flyway and seed_data_all_tables.sql.
\set ON_ERROR_STOP on
\ir '../../../../seed data/seed_active&upcoming_auctions.sql'

DO $test$
BEGIN
    ASSERT (SELECT count(*) FROM catalog.inventory WHERE sku ~ '^FC-[0-9]{3}$') = 20,
        'Expected twenty FC fixtures';
    ASSERT NOT EXISTS (
        SELECT 1 FROM trading.bid b JOIN auction.auction a USING(auction_id)
        JOIN catalog.inventory i USING(product_id)
        LEFT JOIN auction.auction_deposit d ON d.auction_id=b.auction_id AND d.user_id=b.user_id
        WHERE i.sku ~ '^FC-[0-9]{3}$' AND a.status='ACTIVE' AND b.status='VALID'
        AND (d.deposit_id IS NULL OR d.status<>'LOCKED' OR d.required_amount<>ceil(a.start_price*.1/10000)*10000
             OR d.paid_at IS NULL OR d.paid_at>b.bid_time)), 'FC bid without a correct paid LOCKED deposit';
    ASSERT NOT EXISTS (
        SELECT 1 FROM commerce.wallet w JOIN (
            SELECT d.user_id,sum(d.required_amount) amount FROM auction.auction_deposit d
            JOIN auction.auction a USING(auction_id)
            WHERE d.status='LOCKED' AND EXISTS(SELECT 1 FROM catalog.inventory i WHERE i.product_id=a.product_id AND i.sku ~ '^FC-[0-9]{3}$')
            GROUP BY d.user_id) held USING(user_id) WHERE w.held_balance<held.amount), 'Unfunded FC deposits';
END
$test$;

CREATE TEMP TABLE _s540_before AS
SELECT (SELECT count(*) FROM trading.bid) bids,
       (SELECT count(*) FROM auction.auction) lots,
       (SELECT count(*) FROM auction.auction_deposit) deposits,
       (SELECT count(*) FROM commerce.wallet_transaction) transactions,
       (SELECT jsonb_agg(to_jsonb(w) ORDER BY wallet_id) FROM commerce.wallet w) wallets;
\ir '../../../../seed data/seed_active&upcoming_auctions.sql'
\ir '../../../../seed data/seed_active&upcoming_auctions.sql'
DO $test$
DECLARE before_row record;
BEGIN
    SELECT * INTO before_row FROM _s540_before;
    ASSERT before_row.bids=(SELECT count(*) FROM trading.bid), 'Seed duplicated bids';
    ASSERT before_row.lots=(SELECT count(*) FROM auction.auction), 'Seed duplicated lots';
    ASSERT before_row.deposits=(SELECT count(*) FROM auction.auction_deposit), 'Seed duplicated deposits';
    ASSERT before_row.transactions=(SELECT count(*) FROM commerce.wallet_transaction), 'Seed duplicated wallet transactions';
    ASSERT before_row.wallets=(SELECT jsonb_agg(to_jsonb(w) ORDER BY wallet_id) FROM commerce.wallet w), 'Seed credited/debited the wallet twice';
END
$test$;
DROP TABLE _s540_before;
