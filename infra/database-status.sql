-- Fixed aggregates only. Do not select SQL text, client identities or diary rows.
BEGIN READ ONLY;
SET LOCAL ROLE reptile_monitor;
SET LOCAL search_path = pg_catalog;
SET LOCAL statement_timeout = '5s';
SET LOCAL lock_timeout = '1s';
SET LOCAL timezone = 'UTC';

SELECT 'PostgreSQL       ' || current_setting('server_version_num')::integer / 10000;
SELECT 'Database size    ' || pg_size_pretty(pg_database_size(current_database()));
SELECT 'Cluster sessions ' || sum(numbackends) || ' (max_connections ' ||
       current_setting('max_connections') || ')' FROM pg_stat_database;
SELECT 'DB sessions      ' || numbackends FROM pg_stat_database WHERE datname = current_database();
SELECT 'Blocked sessions ' || count(DISTINCT l.pid)
FROM pg_locks l JOIN pg_stat_activity a USING (pid)
WHERE NOT l.granted AND a.datname = current_database() AND l.pid <> pg_backend_pid();

SELECT 'Migrations       ' || count(*) || ' applied, ' ||
       CASE WHEN :'expected' = '' THEN 'checkout unavailable'
            WHEN string_agg(version::text || '=' || checksum, ',' ORDER BY version) = :'expected'
              THEN 'matches checkout'
            ELSE 'checkout mismatch' END
FROM public.schema_migrations;

SELECT 'Last vacuum      ' || coalesce(to_char(max(greatest(last_vacuum, last_autovacuum)), 'YYYY-MM-DD HH24:MI UTC'), 'unknown') ||
       E'\nLast analyze     ' || coalesce(to_char(max(greatest(last_analyze, last_autoanalyze)), 'YYYY-MM-DD HH24:MI UTC'), 'unknown') ||
       E'\nDead rows (est.) ' || CASE WHEN current_setting('track_counts') = 'on'
         THEN coalesce(sum(n_dead_tup)::text, 'unknown') ELSE 'unknown' END
FROM pg_stat_user_tables WHERE schemaname = 'public';
-- Size probes can wait on exclusive table locks. Keep earlier readings available.
SELECT 'Public indexes   ' || pg_size_pretty(coalesce(sum(pg_indexes_size(relid)), 0)::bigint)
FROM pg_stat_user_tables WHERE schemaname = 'public';

COMMIT;
