import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * EWO-075 (slice 4). Read-only access for analysts: role `mtto_lector`, without
 * login, may read every view of schema `mtto` and nothing else (views run with
 * their owner's rights, so tables stay closed). Logins are never created here:
 * the owner creates one per analyst and grants it `mtto_lector`
 * (docs/features/reportes/SQL.md).
 *
 * Roles belong to the whole Postgres server, not to one database. So:
 * - the role is created only if missing, and only if this user may create
 *   roles; otherwise the migration still succeeds and the owner creates it by
 *   hand, then runs `SELECT mtto.conceder_lectura();`.
 * - down revokes the grants in this database and keeps the role, which other
 *   databases on the same server may use.
 *
 * Every later migration that adds a view ends with
 * `SELECT mtto.conceder_lectura();` (a test checks every view is readable).
 */
export class CoreLector1796342400006 implements MigrationInterface {
  name = 'CoreLector1796342400006';

  async up(q: QueryRunner) {
    await q.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mtto_lector') THEN
          IF (SELECT rolsuper OR rolcreaterole FROM pg_roles WHERE rolname = current_user) THEN
            CREATE ROLE mtto_lector NOLOGIN;
          ELSE
            RAISE NOTICE 'mtto_lector no existe y este usuario no puede crear roles; créelo a mano (docs/features/reportes/SQL.md).';
          END IF;
        END IF;
      END $$`);
    await q.query(`
      CREATE FUNCTION mtto.conceder_lectura() RETURNS integer
      LANGUAGE plpgsql AS $$
      DECLARE
        v record;
        n integer := 0;
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mtto_lector') THEN
          RETURN 0;
        END IF;
        GRANT USAGE ON SCHEMA mtto TO mtto_lector;
        FOR v IN
          SELECT c.relname FROM pg_class c
          JOIN pg_namespace ns ON ns.oid = c.relnamespace
          WHERE ns.nspname = 'mtto' AND c.relkind = 'v'
        LOOP
          EXECUTE format('GRANT SELECT ON mtto.%I TO mtto_lector', v.relname);
          n := n + 1;
        END LOOP;
        RETURN n;
      END $$`);
    await q.query(
      'REVOKE EXECUTE ON FUNCTION mtto.conceder_lectura() FROM PUBLIC',
    );
    await q.query(
      `COMMENT ON FUNCTION mtto.conceder_lectura() IS 'Da al rol mtto_lector lectura de todas las vistas de mtto (y de nada más). Devuelve cuántas vistas; 0 si el rol no existe. Se llama al final de cada migración que agrega una vista.'`,
    );
    await q.query('SELECT mtto.conceder_lectura()');
  }

  async down(q: QueryRunner) {
    await q.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'mtto_lector') THEN
          REVOKE ALL ON ALL TABLES IN SCHEMA mtto FROM mtto_lector;
          REVOKE USAGE ON SCHEMA mtto FROM mtto_lector;
        END IF;
      END $$`);
    await q.query('DROP FUNCTION mtto.conceder_lectura()');
  }
}
