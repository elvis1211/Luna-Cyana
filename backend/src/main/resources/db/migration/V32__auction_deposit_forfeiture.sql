-- SCRUM-549: each default is immutable; Seller share is recorded for later settlement, not credited to a wallet.
ALTER TABLE auction.auction ADD COLUMN settlement_status VARCHAR(30);
ALTER TABLE commerce.wallet_transaction ADD COLUMN auction_id BIGINT REFERENCES auction.auction(auction_id);
CREATE UNIQUE INDEX uq_wallet_auction_forfeit ON commerce.wallet_transaction(auction_id)
    WHERE transaction_type = 'DEPOSIT_FORFEIT' AND auction_id IS NOT NULL;

CREATE TABLE commerce.deposit_forfeiture (
    auction_id BIGINT PRIMARY KEY REFERENCES auction.auction(auction_id),
    deposit_id BIGINT NOT NULL UNIQUE REFERENCES auction.auction_deposit(deposit_id),
    buyer_id BIGINT NOT NULL REFERENCES identity.users(user_id),
    seller_id BIGINT NOT NULL REFERENCES identity.users(user_id),
    amount NUMERIC(18,2) NOT NULL CHECK (amount >= 0),
    seller_share_percent NUMERIC(7,4) NOT NULL CHECK (seller_share_percent BETWEEN 0 AND 100),
    penalty_points INTEGER NOT NULL CHECK (penalty_points > 0),
    reason VARCHAR(30) NOT NULL CHECK (reason IN ('PAYMENT_TIMEOUT','BUYER_DECLINED')),
    forfeited_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE commerce.deposit_forfeiture_entry (
    entry_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    auction_id BIGINT NOT NULL REFERENCES commerce.deposit_forfeiture(auction_id),
    beneficiary VARCHAR(8) NOT NULL CHECK (beneficiary IN ('SELLER','PLATFORM')),
    beneficiary_user_id BIGINT REFERENCES identity.users(user_id),
    amount NUMERIC(18,2) NOT NULL CHECK (amount >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (auction_id, beneficiary),
    CHECK ((beneficiary='SELLER') = (beneficiary_user_id IS NOT NULL))
);
CREATE INDEX idx_forfeiture_seller ON commerce.deposit_forfeiture(seller_id, forfeited_at DESC);
CREATE INDEX idx_held_deposit_auction ON auction.auction_deposit(auction_id) WHERE status='HELD';

CREATE FUNCTION commerce.reject_forfeiture_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Deposit forfeiture bookkeeping is append-only: % is not allowed', TG_OP
        USING ERRCODE = 'insufficient_privilege';
END;
$$;
CREATE TRIGGER trg_forfeiture_immutable BEFORE UPDATE OR DELETE ON commerce.deposit_forfeiture
    FOR EACH ROW EXECUTE FUNCTION commerce.reject_forfeiture_change();
CREATE TRIGGER trg_forfeiture_no_truncate BEFORE TRUNCATE ON commerce.deposit_forfeiture
    FOR EACH STATEMENT EXECUTE FUNCTION commerce.reject_forfeiture_change();
CREATE TRIGGER trg_forfeiture_entry_immutable BEFORE UPDATE OR DELETE ON commerce.deposit_forfeiture_entry
    FOR EACH ROW EXECUTE FUNCTION commerce.reject_forfeiture_change();
CREATE TRIGGER trg_forfeiture_entry_no_truncate BEFORE TRUNCATE ON commerce.deposit_forfeiture_entry
    FOR EACH STATEMENT EXECUTE FUNCTION commerce.reject_forfeiture_change();
