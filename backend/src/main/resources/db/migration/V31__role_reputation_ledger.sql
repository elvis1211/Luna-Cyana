-- SCRUM-546 / REP-01..07: reputation points are separate from five-star ratings.
CREATE TABLE identity.reputation_score (
    user_id BIGINT NOT NULL REFERENCES identity.users(user_id) ON DELETE CASCADE,
    role VARCHAR(6) NOT NULL CHECK (role IN ('BUYER','SELLER')),
    initial_score NUMERIC(18,2) NOT NULL DEFAULT 100,
    score NUMERIC(18,2) NOT NULL DEFAULT 100,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY(user_id,role)
);

-- Current schema has no genuine reputation_score column. JSON lookup preserves it if a legacy
-- installation has one; missing/null means 100. Never copy users.rating or user_rating.avg_score.
INSERT INTO identity.reputation_score(user_id,role,initial_score,score)
SELECT DISTINCT u.user_id,upper(r.role_name),
       coalesce(nullif(to_jsonb(u)->>'reputation_score','')::numeric,100),
       coalesce(nullif(to_jsonb(u)->>'reputation_score','')::numeric,100)
FROM identity.users u JOIN identity.role_user ru USING(user_id)
JOIN identity.role r USING(role_id)
WHERE upper(r.role_name) IN ('BUYER','SELLER');

CREATE FUNCTION identity.initialize_role_reputation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO identity.reputation_score(user_id,role,initial_score,score)
    SELECT u.user_id,upper(r.role_name),
           coalesce(nullif(to_jsonb(u)->>'reputation_score','')::numeric,100),
           coalesce(nullif(to_jsonb(u)->>'reputation_score','')::numeric,100)
    FROM identity.users u CROSS JOIN identity.role r
    WHERE u.user_id=NEW.user_id AND r.role_id=NEW.role_id AND upper(r.role_name) IN ('BUYER','SELLER')
    ON CONFLICT(user_id,role) DO NOTHING;
    RETURN NEW;
END;
$$;
CREATE TRIGGER trg_role_user_initialize_reputation
    AFTER INSERT OR UPDATE OF user_id,role_id ON identity.role_user
    FOR EACH ROW EXECUTE FUNCTION identity.initialize_role_reputation();

CREATE TABLE identity.reputation_history (
    history_id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL,
    role VARCHAR(6) NOT NULL,
    delta INTEGER NOT NULL CHECK(delta<>0),
    reason TEXT NOT NULL CHECK(btrim(reason)<>''),
    reference_type VARCHAR(30) NOT NULL CHECK(reference_type ~ '^[A-Z][A-Z_]{0,29}$'),
    reference_id VARCHAR(100) NOT NULL CHECK(btrim(reference_id)<>''),
    event_key VARCHAR(150) NOT NULL CHECK(btrim(event_key)<>''),
    score_before NUMERIC(18,2) NOT NULL,
    score_after NUMERIC(18,2) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    FOREIGN KEY(user_id,role) REFERENCES identity.reputation_score(user_id,role),
    CHECK(score_after=score_before+delta),
    UNIQUE(user_id,role,event_key)
);
CREATE INDEX idx_reputation_history_owner ON identity.reputation_history(user_id,created_at DESC,history_id DESC);
CREATE INDEX idx_reputation_history_role ON identity.reputation_history(user_id,role,created_at DESC,history_id DESC);

CREATE FUNCTION identity.reject_reputation_history_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'identity.reputation_history is append-only: % is not allowed', TG_OP
        USING ERRCODE='insufficient_privilege';
END;
$$;
CREATE TRIGGER trg_reputation_history_no_update_delete
    BEFORE UPDATE OR DELETE ON identity.reputation_history
    FOR EACH ROW EXECUTE FUNCTION identity.reject_reputation_history_change();
CREATE TRIGGER trg_reputation_history_no_truncate
    BEFORE TRUNCATE ON identity.reputation_history
    FOR EACH STATEMENT EXECUTE FUNCTION identity.reject_reputation_history_change();
