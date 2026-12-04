import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { AuthenticationPort, TrustedActor } from '../src/auth/trusted-actor';
import { Rol } from '../src/auth/roles.enum';
import { createCoreMigrationDataSource } from '../src/db/core/core-migration-data-source';
import { postgresConnectionOptions } from '../src/db/postgres-options';
import { readFileSync } from 'fs';
import { join } from 'path';
import { REPORTES } from '../src/core/reportes-catalogo';

const actor = (
  subject: string,
  roles: Rol[],
  facilityScopes: string[],
): TrustedActor => ({
  subject,
  displayName: subject,
  roles,
  facilityScopes,
  authMode: 'TRUSTED',
  attributionLevel: 'SERVER_VERIFIED',
});
const actors: Record<string, TrustedActor> = {
  admin: actor('t|admin', [Rol.ADMIN_DIRECTIVO], ['monterrey', 'saltillo']),
  sup: actor('t|sup', [Rol.SUPERVISOR], ['monterrey']),
  logistica: actor('t|log', [Rol.LOGISTICA], ['monterrey']),
};

type Tabla = {
  columnas: { clave: string }[];
  filas: Record<string, string | number | boolean | null>[];
};

/** EWO-073: reportes over the documented views, scoped by sucursal, with CSV. */
describe('Core reportes (mtto)', () => {
  let app: INestApplication;
  let db: DataSource;
  const as = (who: string) => ({ Authorization: `Bearer ${who}` });
  const http = () => request(app.getHttpServer());
  const mes = new Date()
    .toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' })
    .slice(0, 7);
  const periodo = `desde=${mes}&hasta=${mes}`;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(AuthenticationPort)
      .useValue({
        kind: 'TRUSTED',
        authenticate: (req: { headers: Record<string, string> }) =>
          Promise.resolve(
            actors[req.headers.authorization?.replace('Bearer ', '')] ?? null,
          ),
      })
      .compile();
    app = module.createNestApplication();
    configureApp(app);
    await app.init();
    db = app.get(DataSource);
    await db.query('DROP SCHEMA IF EXISTS mtto CASCADE');
    await db.query('DROP TABLE IF EXISTS public.mtto_schema_migrations');
    const core = createCoreMigrationDataSource(
      postgresConnectionOptions({
        get: <T = string>(k: string, d?: T) =>
          (process.env[k] ?? d) as T | undefined,
      }),
    );
    await core.initialize();
    await core.runMigrations({ transaction: 'all' });
    await core.destroy();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  let foton: string;
  beforeAll(async () => {
    const unidad = async (numero: string, sucursal: string) =>
      (
        await db.query<{ id: string }[]>(
          `INSERT INTO mtto.unidad(numero_interno, placas, tipo_unidad_id, sucursal_id)
           VALUES ($1, $1, 'stock', $2) RETURNING id`,
          [numero, sucursal],
        )
      )[0].id;
    foton = await unidad('FOTON', 'monterrey');
    const otra = await unidad('SALT-1', 'saltillo');
    const orden = async (who: string, unidadId: string, tipo: string) =>
      (
        await http()
          .post('/mtto/ordenes')
          .set(as(who))
          .send({ unidadId, tipo, sistemaId: 'frenos' })
          .expect(201)
      ).body.id as string;
    const servicio = (
      who: string,
      ordenId: string,
      neto: number | null,
      iva: number | null,
    ) =>
      http()
        .post(`/mtto/ordenes/${ordenId}/servicios`)
        .set(as(who))
        .send({
          concepto: 'Taller, "frenos"',
          netoCentavos: neto,
          impuestoCentavos: iva,
        })
        .expect(201);
    const o1 = await orden('sup', foton, 'CORRECTIVO');
    await servicio('sup', o1, 150000, 24000);
    await servicio('sup', o1, null, null);
    const o2 = await orden('sup', foton, 'PREVENTIVO');
    await servicio('sup', o2, 50000, 8000);
    const o3 = await orden('admin', otra, 'CORRECTIVO');
    await servicio('admin', o3, 999900, null);
  });

  const tabla = async (who: string, clave: string, q = periodo) =>
    (await http().get(`/mtto/reportes/${clave}?${q}`).set(as(who)).expect(200))
      .body as Tabla;

  it('lists the reports, each backed by an mtto view, for Supervisor and Admin only', async () => {
    const catalogo = (
      await http().get('/mtto/reportes').set(as('sup')).expect(200)
    ).body as { clave: string; vista: string }[];
    expect(catalogo.map((r) => r.clave)).toEqual(REPORTES.map((r) => r.clave));
    expect(catalogo.every((r) => r.vista.startsWith('mtto.v_'))).toBe(true);
    await http().get('/mtto/reportes').set(as('logistica')).expect(403);
    await http().get('/mtto/reportes').expect(401);
    await http().get('/mtto/reportes/nada').set(as('sup')).expect(404);
  });

  it('documents every view of mtto in docs/features/reportes/SQL.md', async () => {
    const doc = readFileSync(
      join(__dirname, '../../docs/features/reportes/SQL.md'),
      'utf8',
    );
    const vistas = await db.query<{ v: string }[]>(
      "SELECT table_name AS v FROM information_schema.views WHERE table_schema = 'mtto'",
    );
    expect(vistas.length).toBeGreaterThan(0);
    for (const { v } of vistas) expect(doc).toContain('mtto.' + v);
  });

  it('runs every report against its view', async () => {
    for (const r of REPORTES) {
      const t = await tabla('admin', r.clave);
      expect(t.columnas.map((c) => c.clave)).toEqual(
        r.columnas.map((c) => c.clave),
      );
    }
  });

  it('limits each report to the sucursales of the user', async () => {
    const sup = await tabla('sup', 'costo-unidad');
    expect(sup.filas).toEqual([
      expect.objectContaining({
        mes,
        numero_interno: 'FOTON',
        lineas: 3,
        neto_conocido_centavos: 200000,
        lineas_monto_pendiente: 1,
      }),
    ]);
    const admin = await tabla('admin', 'costo-unidad');
    expect(admin.filas.map((f) => f.numero_interno).sort()).toEqual([
      'FOTON',
      'SALT-1',
    ]);
    const pendientesSup = await tabla('sup', 'costos-pendientes', '');
    expect(pendientesSup.filas).toHaveLength(1);
    // The chart is drawn from the same rows: net known amount, pending counted
    // apart. One unidad is one bar, which compares nothing: no chart.
    type ConGrafica = Tabla & { grafica: unknown };
    expect((sup as ConGrafica).grafica).toBeNull();
    expect((admin as ConGrafica).grafica).toEqual({
      categoria: expect.objectContaining({ clave: 'numero_interno' }),
      valor: expect.objectContaining({ clave: 'neto_conocido_centavos' }),
      series: [],
      barras: [
        { categoria: 'SALT-1', valores: [999900], pendientes: 0 },
        { categoria: 'FOTON', valores: [200000], pendientes: 1 },
      ],
      otras: 0,
    });
    const sistema = await tabla('sup', 'costo-sistema');
    expect(sistema.filas).toEqual([
      expect.objectContaining({ sistema: 'Frenos', sucursal_id: 'monterrey' }),
    ]);
  });

  it('filters by unidad, tipo and sistema and checks the period', async () => {
    const preventivo = await tabla(
      'sup',
      'costo-lineas',
      `${periodo}&tipo=PREVENTIVO`,
    );
    expect(preventivo.filas.map((f) => f.neto_centavos)).toEqual([50000]);
    const porUnidad = await tabla(
      'sup',
      'ordenes-duracion',
      `${periodo}&unidad=${foton}`,
    );
    expect(porUnidad.filas).toHaveLength(2);
    expect(
      (await tabla('sup', 'costo-tipo', `${periodo}&tipo=CORRECTIVO`)).filas,
    ).toEqual([
      expect.objectContaining({
        tipo_orden: 'CORRECTIVO',
        neto_conocido_centavos: 150000,
      }),
    ]);
    expect((await tabla('sup', 'tiempo-fuera-servicio')).filas).toEqual([
      expect.objectContaining({ numero_interno: 'FOTON' }),
    ]);
    await http().get('/mtto/reportes/costo-unidad').set(as('sup')).expect(400);
    await http()
      .get('/mtto/reportes/costo-unidad?desde=2026-12&hasta=2026-01')
      .set(as('sup'))
      .expect(400);
    await http()
      .get(`/mtto/reportes/costo-sistema?${periodo}&tipo=PREVENTIVO`)
      .set(as('sup'))
      .expect(400);
    await http()
      .get(`/mtto/reportes/costo-lineas?${periodo}&sistema=x;drop`)
      .set(as('sup'))
      .expect(400);
  });

  it('lists inventory movements for every sucursal, by refacción', async () => {
    const nuevoItem = async (nombre: string) =>
      (
        await http()
          .post('/mtto/inventario/items')
          .set(as('admin'))
          .send({ nombre, familia: 'Filtros' })
          .expect(201)
      ).body.id as string;
    const filtro = await nuevoItem('Filtro de aire');
    const otro = await nuevoItem('Balata');
    for (const [itemId, cantidad, costoCentavos] of [
      [filtro, 3, 45000],
      [otro, 2, null],
    ] as const)
      await http()
        .post('/mtto/inventario/entradas')
        .set(as('admin'))
        .send({ itemId, cantidad, costoCentavos })
        .expect(201);
    await http()
      .post(`/mtto/inventario/items/${filtro}/salidas`)
      .set(as('admin'))
      .send({ cantidad: 1, motivo: 'Conteo físico' })
      .expect(201);

    // One warehouse: a Supervisor of one sucursal sees every movement.
    const sup = await tabla('sup', 'movimientos-inventario');
    const admin = await tabla('admin', 'movimientos-inventario');
    expect(sup.filas).toHaveLength(3);
    expect(admin.filas).toEqual(sup.filas);

    const soloFiltro = await tabla(
      'sup',
      'movimientos-inventario',
      `${periodo}&refaccion=${filtro}`,
    );
    expect(soloFiltro.filas).toEqual([
      expect.objectContaining({
        tipo_movimiento: 'ENTRADA',
        cantidad: 3,
        costo_unitario_centavos: 15000,
        valor_centavos: 45000,
      }),
      expect.objectContaining({
        tipo_movimiento: 'SALIDA_AJUSTE',
        cantidad: -1,
        valor_centavos: -15000,
        motivo: 'Conteo físico',
      }),
    ]);
    const pendiente = (
      await tabla(
        'sup',
        'movimientos-inventario',
        `${periodo}&refaccion=${otro}`,
      )
    ).filas[0];
    expect(pendiente).toMatchObject({
      costo_unitario_centavos: null,
      valor_centavos: null,
      costo_pendiente: true,
    });
    await http()
      .get(`/mtto/reportes/costo-unidad?${periodo}&refaccion=${filtro}`)
      .set(as('sup'))
      .expect(400);
    await http()
      .get(`/mtto/reportes/movimientos-inventario?${periodo}&refaccion=x`)
      .set(as('sup'))
      .expect(400);
    const csv = (
      await http()
        .get(
          `/mtto/reportes/movimientos-inventario/csv?${periodo}&refaccion=${otro}`,
        )
        .set(as('sup'))
        .expect(200)
    ).text;
    expect(csv).toContain(',2,pieza,,,Sí,');
  });

  it('exports CSV with pesos and pending amounts as empty cells', async () => {
    const res = await http()
      .get(`/mtto/reportes/costo-lineas/csv?${periodo}`)
      .set(as('sup'))
      .expect(200)
      .expect('Content-Type', /text\/csv/)
      .expect(
        'Content-Disposition',
        new RegExp(`costo-lineas-${mes}_${mes}\\.csv`),
      );
    const lineas = (res.text as string)
      .replace(/^\uFEFF/, '')
      .trim()
      .split('\r\n');
    expect(lineas[0]).toContain('Neto sin IVA (MXN)');
    expect(lineas).toHaveLength(4);
    expect(
      lineas.some((l) => l.includes(',1500.00,240.00,1740.00,No,No')),
    ).toBe(true);
    expect(
      lineas.some((l) => l.includes('"Taller, ""frenos""",,,,Sí,Sí')),
    ).toBe(true);
    expect(lineas.join('\n')).not.toContain('SALT-1');
  });
});
