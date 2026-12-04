import { DataSource } from 'typeorm';
import { createCoreMigrationDataSource } from '../src/db/core/core-migration-data-source';
import {
  SISTEMAS,
  SUCURSALES,
  TIPOS_UNIDAD,
} from '../src/db/core/core-catalog-seed';
import { postgresConnectionOptions } from '../src/db/postgres-options';

/** EWO-070. Core schema rehearsal on its own database, without synchronize. */
const reader = {
  get: <T = string>(k: string, d?: T) => (process.env[k] ?? d) as T | undefined,
};
const database = 'ewo070_core_schema_test';

describe('EWO-070 core schema (mtto)', () => {
  let db: DataSource;

  async function insertUnidad(numero: string, placas: string) {
    const [{ id }] = await db.query<{ id: string }[]>(
      `INSERT INTO mtto.unidad(numero_interno, placas, tipo_unidad_id, sucursal_id)
       VALUES ($1, $2, 'stock', 'monterrey') RETURNING id`,
      [numero, placas],
    );
    return id;
  }

  async function insertOrden(
    unidad: string,
    fields: {
      tipo?: string;
      sistema?: string;
      estado?: string;
      abierta: string;
      cerrada?: string | null;
      detiene?: boolean;
      retroactiva?: boolean;
    },
  ) {
    const [{ id }] = await db.query<{ id: string }[]>(
      `INSERT INTO mtto.orden(unidad_id, tipo, sistema_id, estado, abierta_at,
         cerrada_at, detiene_unidad, retroactiva)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        unidad,
        fields.tipo ?? 'CORRECTIVO',
        fields.sistema ?? 'frenos',
        fields.estado ?? (fields.cerrada ? 'CERRADA' : 'ABIERTA'),
        fields.abierta,
        fields.cerrada ?? null,
        fields.detiene ?? true,
        fields.retroactiva ?? false,
      ],
    );
    return id;
  }

  async function insertServicio(
    orden: string,
    reconocido: string,
    neto: number | null,
    impuesto: number | null,
    sistema: string | null = null,
  ) {
    await db.query(
      `INSERT INTO mtto.orden_costo(orden_id, tipo, concepto, neto_centavos,
         impuesto_centavos, reconocido_el, sistema_id)
       VALUES ($1, 'SERVICIO_EXTERNO', 'Taller externo', $2, $3, $4, $5)`,
      [orden, neto, impuesto, reconocido, sistema],
    );
  }

  beforeAll(async () => {
    if (process.env.EWO_DISPOSABLE_DB !== 'true' || process.env.DATABASE_URL)
      throw new Error(
        'Explicit disposable target required; clear DATABASE_URL.',
      );
    const options = postgresConnectionOptions(reader);
    const admin = new DataSource({
      ...options,
      synchronize: false,
      dropSchema: false,
    });
    await admin.initialize();
    const [{ name }] = await admin.query<{ name: string }[]>(
      'SELECT current_database() AS name',
    );
    if (!String(name).endsWith('_test')) throw new Error('Not a test database');
    await admin.query(`DROP DATABASE IF EXISTS ${database}`);
    await admin.query(`CREATE DATABASE ${database}`);
    await admin.destroy();
    db = createCoreMigrationDataSource({ ...options, database });
    await db.initialize();
  });

  afterAll(async () => {
    if (db?.isInitialized) await db.destroy();
  });

  /** Undo migrations until `name` is the last one applied. */
  async function revertirHasta(name: string) {
    const ultima = async () =>
      (
        await db.query<{ name: string }[]>(
          'SELECT name FROM public.mtto_schema_migrations ORDER BY id DESC LIMIT 1',
        )
      )[0]?.name;
    while ((await ultima()) !== name) {
      if (!(await ultima())) throw new Error(`${name} is not applied`);
      await db.undoLastMigration({ transaction: 'all' });
    }
  }

  beforeEach(async () => {
    await db.query('DROP SCHEMA IF EXISTS mtto CASCADE');
    await db.query('DROP TABLE IF EXISTS public.mtto_schema_migrations');
    await db.runMigrations({ transaction: 'all' });
  });

  it('runs with synchronize off and records the core migrations, idempotently', async () => {
    expect(db.options.synchronize).toBe(false);
    expect(await db.runMigrations({ transaction: 'all' })).toEqual([]);
    const rows = await db.query<{ name: string }[]>(
      'SELECT name FROM public.mtto_schema_migrations',
    );
    expect(rows.map((r) => r.name)).toEqual([
      'CoreSchema1796342400001',
      'CoreCaptura1796342400002',
      'CoreInventario1796342400003',
      'CoreReportes1796342400004',
      'CoreKardex1796342400005',
      'CoreLector1796342400006',
    ]);
  });

  it('seeds the catalogs and nothing else', async () => {
    const ids = async (table: string) =>
      (
        await db.query<{ id: string }[]>(
          `SELECT id FROM mtto.${table} ORDER BY id`,
        )
      ).map((r) => r.id);
    expect(await ids('sucursal')).toEqual(SUCURSALES.map((s) => s.id).sort());
    expect(await ids('tipo_unidad')).toEqual(
      TIPOS_UNIDAD.map((t) => t.id).sort(),
    );
    expect(await ids('sistema')).toEqual(SISTEMAS.map((s) => s.id).sort());
    for (const table of [
      'unidad',
      'orden',
      'orden_costo',
      'item',
      'movimiento',
    ])
      expect(await ids(table)).toEqual([]);
  });

  it('documents every table, view and column in Spanish', async () => {
    const missing = await db.query<unknown[]>(`
      SELECT c.relname AS relation, a.attname AS column
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace AND n.nspname = 'mtto'
      LEFT JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
      WHERE c.relkind IN ('r', 'v')
        AND (obj_description(c.oid, 'pg_class') IS NULL
          OR (a.attname IS NOT NULL AND col_description(c.oid, a.attnum) IS NULL))`);
    expect(missing).toEqual([]);
    const [{ relations }] = await db.query<{ relations: number }[]>(
      `SELECT count(*)::int AS relations FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'mtto' AND c.relkind IN ('r', 'v')`,
    );
    expect(relations).toBe(24);
  });

  it('enforces foreign keys and orden state rules', async () => {
    const unidad = await insertUnidad('FOTON', 'VU2625C');
    await expect(insertUnidad('OTRA', 'vu2625c')).rejects.toThrow(/unique/);
    await expect(
      db.query(
        `INSERT INTO mtto.unidad(numero_interno, placas, tipo_unidad_id, sucursal_id)
         VALUES ('X', 'P1', 'stock', 'no-existe')`,
      ),
    ).rejects.toThrow(/foreign key/);
    await expect(
      insertOrden(unidad, { abierta: '2026-12-01T10:00Z', estado: 'CERRADA' }),
    ).rejects.toThrow(/orden_estado_fechas/);
    await expect(
      insertOrden(unidad, {
        abierta: '2026-12-02T10:00Z',
        cerrada: '2026-12-01T10:00Z',
      }),
    ).rejects.toThrow(/orden_cierre_despues_de_apertura/);
    await expect(
      insertOrden(unidad, { abierta: '2026-12-01T10:00Z', retroactiva: true }),
    ).rejects.toThrow(/orden_retroactiva_no_abierta/);
    await expect(
      insertOrden(unidad, {
        abierta: '2026-11-01T10:00Z',
        cerrada: '2026-11-03T10:00Z',
        retroactiva: true,
      }),
    ).resolves.toBeDefined();
  });

  it('keeps cost lines well formed and never turns unknown into zero', async () => {
    const unidad = await insertUnidad('FOTON', 'VU2625C');
    const orden = await insertOrden(unidad, { abierta: '2026-12-01T10:00Z' });
    await expect(
      db.query(
        `INSERT INTO mtto.orden_costo(orden_id, tipo, reconocido_el)
         VALUES ($1, 'REFACCION', '2026-12-01')`,
        [orden],
      ),
    ).rejects.toThrow(/orden_costo_forma/);
    await expect(
      insertServicio(orden, '2026-12-01', null, 100),
    ).rejects.toThrow(/orden_costo_impuesto_requiere_neto/);
    await insertServicio(orden, '2026-12-01', 10000, null);
    const [line] = await db.query<unknown[]>(
      'SELECT neto_centavos, impuesto_centavos, total_centavos FROM mtto.orden_costo',
    );
    expect(line).toEqual({
      neto_centavos: '10000',
      impuesto_centavos: null,
      total_centavos: null,
    });
  });

  it('ties a refacción line to a consumption of the same item', async () => {
    const unidad = await insertUnidad('FOTON', 'VU2625C');
    const orden = await insertOrden(unidad, { abierta: '2026-12-01T10:00Z' });
    const [{ id: familia }] = await db.query<{ id: string }[]>(
      `INSERT INTO mtto.familia(nombre) VALUES ('Frenos') RETURNING id`,
    );
    const [{ id: balata }] = await db.query<{ id: string }[]>(
      `INSERT INTO mtto.item(nombre, familia_id) VALUES ('Balata', $1) RETURNING id`,
      [familia],
    );
    const [{ id: filtro }] = await db.query<{ id: string }[]>(
      `INSERT INTO mtto.item(nombre, familia_id) VALUES ('Filtro', $1) RETURNING id`,
      [familia],
    );
    await expect(
      db.query(
        `INSERT INTO mtto.movimiento(item_id, tipo, cantidad, ocurrido_at)
         VALUES ($1, 'CONSUMO', 2, now())`,
        [balata],
      ),
    ).rejects.toThrow(/movimiento_signo/);
    const [{ id: consumo }] = await db.query<{ id: string }[]>(
      `INSERT INTO mtto.movimiento(item_id, tipo, cantidad, costo_centavos, ocurrido_at)
       VALUES ($1, 'CONSUMO', -2, 50000, now()) RETURNING id`,
      [balata],
    );
    const line = (item: string) =>
      db.query(
        `INSERT INTO mtto.orden_costo(orden_id, tipo, item_id, movimiento_id,
           cantidad, neto_centavos, impuesto_centavos, reconocido_el)
         VALUES ($1, 'REFACCION', $2, $3, 2, 50000, 8000, '2026-12-01')`,
        [orden, item, consumo],
      );
    await expect(line(filtro)).rejects.toThrow(/foreign key/);
    await line(balata);
    const [{ total_centavos }] = await db.query<{ total_centavos: string }[]>(
      'SELECT total_centavos FROM mtto.orden_costo',
    );
    expect(total_centavos).toBe('58000');
  });

  it('reports cost per unidad, sistema and tipo with pending lines apart', async () => {
    const foton = await insertUnidad('FOTON', 'VU2625C');
    const urvan = await insertUnidad('URVAN', 'VU2629C');
    const o1 = await insertOrden(foton, {
      tipo: 'CORRECTIVO',
      sistema: 'frenos',
      abierta: '2026-11-28T10:00Z',
      cerrada: '2026-12-02T10:00Z',
    });
    const o2 = await insertOrden(urvan, {
      tipo: 'PREVENTIVO',
      sistema: 'motor',
      abierta: '2026-12-03T10:00Z',
    });
    const cancelada = await insertOrden(foton, {
      abierta: '2026-12-03T10:00Z',
    });
    await insertServicio(o1, '2026-11-30', 10000, 1600);
    await insertServicio(o1, '2026-12-02', 20000, 3200, 'llantas');
    await insertServicio(o1, '2026-12-02', null, null);
    await insertServicio(o2, '2026-12-03', 5000, null);
    await insertServicio(cancelada, '2026-12-03', 99999, 0);
    await db.query(
      `UPDATE mtto.orden SET estado = 'CANCELADA', cancelada_at = now(),
         motivo_cancelacion = 'Duplicada' WHERE id = $1`,
      [cancelada],
    );

    expect(
      await db.query(
        `SELECT numero_interno, mes::text, lineas, neto_conocido_centavos::int AS neto,
                impuesto_conocido_centavos::int AS iva, total_conocido_centavos::int AS total,
                lineas_monto_pendiente AS pend, lineas_impuesto_pendiente AS iva_pend
         FROM mtto.v_costo_unidad_mes ORDER BY numero_interno, mes`,
      ),
    ).toEqual([
      {
        numero_interno: 'FOTON',
        mes: '2026-11-01',
        lineas: 1,
        neto: 10000,
        iva: 1600,
        total: 11600,
        pend: 0,
        iva_pend: 0,
      },
      {
        numero_interno: 'FOTON',
        mes: '2026-12-01',
        lineas: 2,
        neto: 20000,
        iva: 3200,
        total: 23200,
        pend: 1,
        iva_pend: 1,
      },
      {
        numero_interno: 'URVAN',
        mes: '2026-12-01',
        lineas: 1,
        neto: 5000,
        iva: 0,
        total: 0,
        pend: 0,
        iva_pend: 1,
      },
    ]);
    expect(
      await db.query(
        `SELECT sistema_id, sum(neto_conocido_centavos)::int AS neto
         FROM mtto.v_costo_sistema_mes GROUP BY sistema_id ORDER BY sistema_id`,
      ),
    ).toEqual([
      { sistema_id: 'frenos', neto: 10000 },
      { sistema_id: 'llantas', neto: 20000 },
      { sistema_id: 'motor', neto: 5000 },
    ]);
    expect(
      await db.query(
        `SELECT tipo_orden, sum(neto_conocido_centavos)::int AS neto
         FROM mtto.v_costo_tipo_orden_mes GROUP BY tipo_orden ORDER BY tipo_orden`,
      ),
    ).toEqual([
      { tipo_orden: 'CORRECTIVO', neto: 30000 },
      { tipo_orden: 'PREVENTIVO', neto: 5000 },
    ]);
    const pendientes = await db.query<unknown[]>(
      `SELECT numero_interno, monto_pendiente, impuesto_pendiente
       FROM mtto.v_costos_pendientes ORDER BY numero_interno`,
    );
    expect(pendientes).toEqual([
      {
        numero_interno: 'FOTON',
        monto_pendiente: true,
        impuesto_pendiente: true,
      },
      {
        numero_interno: 'URVAN',
        monto_pendiente: false,
        impuesto_pendiente: true,
      },
    ]);
  });

  it('measures orden duration and merges overlapping fuera de servicio by month', async () => {
    const foton = await insertUnidad('FOTON', 'VU2625C');
    // 2026-11-30 18:00 to 2026-12-01 06:00 Monterrey time (UTC-6): 6 h in Nov, 6 h in Dec.
    await insertOrden(foton, {
      abierta: '2026-12-01T00:00Z',
      cerrada: '2026-12-01T12:00Z',
    });
    // Overlaps the first by 2 h; adds 2 h more in December.
    await insertOrden(foton, {
      abierta: '2026-12-01T10:00Z',
      cerrada: '2026-12-01T14:00Z',
    });
    // Does not stop the unit: not fuera de servicio.
    await insertOrden(foton, {
      abierta: '2026-12-02T00:00Z',
      cerrada: '2026-12-02T05:00Z',
      detiene: false,
    });

    expect(
      await db.query(
        `SELECT duracion_horas::float AS horas, en_curso
         FROM mtto.v_orden_duracion ORDER BY abierta_at`,
      ),
    ).toEqual([
      { horas: 12, en_curso: false },
      { horas: 4, en_curso: false },
      { horas: 5, en_curso: false },
    ]);
    expect(
      await db.query(
        `SELECT mes::text, horas_fuera_servicio::float AS horas
         FROM mtto.v_tiempo_fuera_servicio_unidad_mes ORDER BY mes`,
      ),
    ).toEqual([
      { mes: '2026-11-01', horas: 6 },
      { mes: '2026-12-01', horas: 8 },
    ]);
  });

  it('reverts reportes: the cost views lose sucursal_id', async () => {
    const columnas = async () =>
      (
        await db.query<{ n: number }[]>(
          `SELECT count(*)::int AS n FROM information_schema.columns
           WHERE table_schema = 'mtto' AND column_name = 'sucursal_id'
             AND table_name IN ('v_costo_sistema_mes', 'v_costo_tipo_orden_mes', 'v_costos_pendientes')`,
        )
      )[0].n;
    expect(await columnas()).toBe(3);
    await revertirHasta('CoreReportes1796342400004');
    await db.undoLastMigration({ transaction: 'all' });
    expect(await columnas()).toBe(0);
    await db.runMigrations({ transaction: 'all' });
    expect(await columnas()).toBe(3);
  });

  it('reverts inventario while no movimiento exists', async () => {
    await revertirHasta('CoreInventario1796342400003');
    const [{ id: familia }] = await db.query<{ id: string }[]>(
      `INSERT INTO mtto.familia(nombre) VALUES ('Filtros') RETURNING id`,
    );
    const [{ id: item }] = await db.query<{ id: string }[]>(
      `INSERT INTO mtto.item(nombre, familia_id) VALUES ('Filtro', $1) RETURNING id`,
      [familia],
    );
    await expect(
      db.query(
        `INSERT INTO mtto.movimiento(item_id, tipo, cantidad, ocurrido_at)
         VALUES ($1, 'ENTRADA', 1, now())`,
        [item],
      ),
    ).rejects.toThrow(/movimiento_pendiente_restante/);
    await db.query(
      `INSERT INTO mtto.movimiento(item_id, tipo, cantidad, pendiente_restante, ocurrido_at)
       VALUES ($1, 'ENTRADA', 1, 1, now())`,
      [item],
    );
    await expect(db.undoLastMigration({ transaction: 'all' })).rejects.toThrow(
      /FORWARD_RECOVERY_REQUIRED/,
    );
    await db.query(
      'ALTER TABLE mtto.movimiento DISABLE TRIGGER movimiento_inmutable',
    );
    await db.query('DELETE FROM mtto.movimiento');
    await db.undoLastMigration({ transaction: 'all' });
    const [{ col }] = await db.query<{ col: number }[]>(
      `SELECT count(*)::int AS col FROM information_schema.columns
       WHERE table_schema = 'mtto' AND table_name = 'movimiento' AND column_name = 'pendiente_restante'`,
    );
    expect(col).toBe(0);
    const caps = await db.query<unknown[]>('SELECT * FROM mtto.rol_capacidad');
    expect(caps).toHaveLength(5);
    await db.runMigrations({ transaction: 'all' });
  });

  it('reverts captura while no orden carries history', async () => {
    await revertirHasta('CoreCaptura1796342400002');
    const unidad = await insertUnidad('FOTON', 'VU2625C');
    const [{ id }] = await db.query<{ id: string }[]>(
      `INSERT INTO mtto.orden(unidad_id, tipo, sistema_id, abierta_at)
       VALUES ($1, 'CORRECTIVO', 'frenos', now()) RETURNING id`,
      [unidad],
    );
    await db.query(
      `INSERT INTO mtto.orden_evento(orden_id, evento, hecho_por_nombre)
       VALUES ($1, 'ABIERTA', 'Prueba')`,
      [id],
    );
    await expect(db.undoLastMigration({ transaction: 'all' })).rejects.toThrow(
      /FORWARD_RECOVERY_REQUIRED/,
    );
    await db.query('DELETE FROM mtto.orden_evento');
    await db.undoLastMigration({ transaction: 'all' });
    const [{ col }] = await db.query<{ col: number }[]>(
      `SELECT count(*)::int AS col FROM information_schema.columns
       WHERE table_schema = 'mtto' AND table_name = 'orden_costo' AND column_name = 'version'`,
    );
    expect(col).toBe(0);
    await db.query('DELETE FROM mtto.orden');
    await db.query('DELETE FROM mtto.unidad');
    await db.runMigrations({ transaction: 'all' });
  });

  it('versions cost lines and leaves annulled lines out of reports', async () => {
    const unidad = await insertUnidad('FOTON', 'VU2625C');
    const [{ id: orden }] = await db.query<{ id: string }[]>(
      `INSERT INTO mtto.orden(unidad_id, tipo, sistema_id, abierta_at)
       VALUES ($1, 'CORRECTIVO', 'frenos', now()) RETURNING id`,
      [unidad],
    );
    const [{ id: linea }] = await db.query<{ id: string }[]>(
      `INSERT INTO mtto.orden_costo(orden_id, tipo, concepto, neto_centavos, reconocido_el)
       VALUES ($1, 'SERVICIO_EXTERNO', 'Taller', 1000, current_date) RETURNING id`,
      [orden],
    );
    await expect(
      db.query(
        `INSERT INTO mtto.orden_costo_version(orden_costo_id, version, reconocido_el, hecho_por_nombre)
         VALUES ($1, 2, current_date, 'X')`,
        [linea],
      ),
    ).rejects.toThrow(/correccion_con_motivo/);
    await expect(
      db.query('UPDATE mtto.orden_costo SET anulada_at = now() WHERE id = $1', [
        linea,
      ]),
    ).rejects.toThrow(/anulacion_con_motivo/);
    const vivas = async () =>
      (
        await db.query<{ n: number }[]>(
          'SELECT count(*)::int AS n FROM mtto.v_costo_linea',
        )
      )[0].n;
    expect(await vivas()).toBe(1);
    await db.query(
      `UPDATE mtto.orden_costo SET anulada_at = now(), motivo_anulacion = 'Duplicada' WHERE id = $1`,
      [linea],
    );
    expect(await vivas()).toBe(0);
    const caps = await db.query<{ rol: string; capacidad: string }[]>(
      'SELECT rol, capacidad FROM mtto.rol_capacidad ORDER BY 1, 2',
    );
    expect(caps).toHaveLength(9);
  });

  it('reverts on an empty core and refuses once it holds data', async () => {
    await revertirHasta('CoreSchema1796342400001');
    await insertUnidad('FOTON', 'VU2625C');
    await expect(db.undoLastMigration({ transaction: 'all' })).rejects.toThrow(
      /FORWARD_RECOVERY_REQUIRED/,
    );
    await db.query('DELETE FROM mtto.unidad');
    await db.undoLastMigration({ transaction: 'all' });
    const [{ exists }] = await db.query<{ exists: boolean }[]>(
      `SELECT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'mtto') AS exists`,
    );
    expect(exists).toBe(false);
  });
  it('reverts kardex: the movements view goes away', async () => {
    await revertirHasta('CoreKardex1796342400005');
    await db.undoLastMigration({ transaction: 'all' });
    const [{ n }] = await db.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM information_schema.views
       WHERE table_schema = 'mtto' AND table_name = 'v_movimiento_inventario'`,
    );
    expect(n).toBe(0);
  });

  /** CI's user is a superuser; a plain user (maybe Railway's) cannot create roles. */
  const puedeCrearRoles = async () =>
    (
      await db.query<{ ok: boolean }[]>(
        'SELECT rolsuper OR rolcreaterole AS ok FROM pg_roles WHERE rolname = current_user',
      )
    )[0].ok;
  const hayLector = async () =>
    (
      await db.query<{ n: number }[]>(
        `SELECT count(*)::int AS n FROM pg_roles WHERE rolname = 'mtto_lector'`,
      )
    )[0].n === 1;

  it('migrates without the role when the user cannot create roles', async () => {
    if (await puedeCrearRoles()) {
      expect(await hayLector()).toBe(true);
      return;
    }
    // The release must not fail: the owner creates the role by hand later.
    if (!(await hayLector())) {
      const [{ n }] = await db.query<{ n: number }[]>(
        'SELECT mtto.conceder_lectura() AS n',
      );
      expect(n).toBe(0);
    }
  });

  it('lets mtto_lector read every view and nothing else', async () => {
    if (!(await hayLector())) return; // covered by the case above
    const nombres = async (tipo: 'VIEW' | 'BASE TABLE') =>
      (
        await db.query<{ n: string }[]>(
          `SELECT table_name AS n FROM information_schema.tables
           WHERE table_schema = 'mtto' AND table_type = $1`,
          [tipo],
        )
      ).map((r) => r.n);
    const vistas = await nombres('VIEW');
    const tablas = await nombres('BASE TABLE');
    expect(vistas).toHaveLength(10);
    const q = db.createQueryRunner();
    await q.connect();
    try {
      await q.query('SET ROLE mtto_lector');
      for (const v of vistas) await q.query(`SELECT * FROM mtto.${v} LIMIT 1`);
      for (const t of tablas)
        await expect(
          q.query(`SELECT 1 FROM mtto.${t} LIMIT 1`),
        ).rejects.toThrow(/permission denied/);
      await expect(q.query(`DELETE FROM mtto.unidad`)).rejects.toThrow(
        /permission denied/,
      );
      await expect(q.query('SELECT mtto.conceder_lectura()')).rejects.toThrow(
        /permission denied/,
      );
    } finally {
      await q.query('RESET ROLE');
      await q.release();
    }
  });

  it('reverts the lector grants in this database and keeps the role', async () => {
    if (!(await hayLector())) {
      await revertirHasta('CoreLector1796342400006');
      await db.undoLastMigration({ transaction: 'all' });
      await db.runMigrations({ transaction: 'all' });
      return;
    }
    const lee = async () =>
      (
        await db.query<{ ok: boolean }[]>(
          `SELECT has_schema_privilege('mtto_lector', 'mtto', 'USAGE') AS ok`,
        )
      )[0].ok;
    expect(await lee()).toBe(true);
    await revertirHasta('CoreLector1796342400006');
    await db.undoLastMigration({ transaction: 'all' });
    expect(await lee()).toBe(false);
    const [{ n }] = await db.query<{ n: number }[]>(
      `SELECT count(*)::int AS n FROM pg_roles WHERE rolname = 'mtto_lector'`,
    );
    expect(n).toBe(1);
    await db.runMigrations({ transaction: 'all' });
    expect(await lee()).toBe(true);
  });
});
