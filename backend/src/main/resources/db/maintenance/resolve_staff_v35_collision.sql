-- Opt-in upgrade ONLY for a database that applied V35__staff_operations.sql.
-- Back up that database first, then run with psql -v ON_ERROR_STOP=1 -f <this file>.
-- Afterwards start once with SPRING_FLYWAY_OUT_OF_ORDER=true (already true in dev)
-- so missing order migrations V35/V36/V37 can run. Normal startup never runs this script.
-- SQL contents/checksum and business data are unchanged; only the colliding history label moves to V38.
BEGIN;
LOCK TABLE public.flyway_schema_history IN EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.flyway_schema_history
               WHERE version='35' AND script='V35__staff_operations.sql' AND success) THEN
        IF EXISTS (SELECT 1 FROM public.flyway_schema_history WHERE version='38') THEN
            RAISE EXCEPTION 'Version 38 already exists; inspect migration history before proceeding';
        END IF;
        IF EXISTS (SELECT 1 FROM public.flyway_schema_history WHERE version='35'
                   AND (description <> 'staff operations' OR checksum IS NULL)) THEN
            RAISE EXCEPTION 'Unexpected Staff V35 history; refusing to change it';
        END IF;
        UPDATE public.flyway_schema_history SET version='38', script='V38__staff_operations.sql'
        WHERE version='35' AND script='V35__staff_operations.sql' AND success;
        RAISE NOTICE 'Staff migration history moved to V38; checksum and data preserved';
    ELSIF EXISTS (SELECT 1 FROM public.flyway_schema_history WHERE version='35'
                  AND script <> 'V35__order_line_identity.sql') THEN
        RAISE EXCEPTION 'Unknown V35 migration; refusing to change history';
    ELSE
        RAISE NOTICE 'Staff V35 normalization is not needed';
    END IF;
END $$;
COMMIT;
