-- Read only. Inspect the deployment roles and known tables, never account rows.
BEGIN READ ONLY;
SELECT rolname AS role, rolcanlogin AS login, rolsuper AS superuser, rolcreaterole AS create_role,
       rolcreatedb AS create_db, rolreplication AS replication, rolbypassrls AS bypass_rls,
       EXISTS (SELECT FROM pg_auth_members WHERE member = r.oid) AS memberships,
       has_database_privilege(r.oid, current_database(), 'CREATE') AS create_schema,
       has_schema_privilege(r.oid, 'public', 'CREATE') AS create_in_public
FROM pg_roles r WHERE rolname IN ('reptile','reptile_runtime','reptile_monitor')
ORDER BY rolname;

SELECT r.rolname AS role, c.relname AS relation, c.relowner = r.oid AS owner,
       has_table_privilege(r.oid,c.oid,'SELECT') AS read,
       has_table_privilege(r.oid,c.oid,'INSERT') AS insert_rows,
       has_table_privilege(r.oid,c.oid,'UPDATE') AS update_rows,
       has_table_privilege(r.oid,c.oid,'DELETE') AS delete_rows,
       has_table_privilege(r.oid,c.oid,'TRUNCATE') AS truncate
FROM pg_roles r CROSS JOIN pg_class c
WHERE r.rolname IN ('reptile','reptile_runtime','reptile_monitor')
  AND c.relnamespace = 'public'::regnamespace
  AND c.relname IN ('schema_migrations','users','auth_codes','auth_sessions','auth_refresh',
                    'sync_rows','sync_receipts','passkeys','passkey_challenges')
ORDER BY r.rolname, c.relname;
COMMIT;
