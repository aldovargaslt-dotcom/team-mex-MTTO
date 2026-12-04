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
  admin: actor('t|admin', [Rol.ADMIN_DIRECTIVO], ['monterrey']),
  sup: actor('t|sup', [Rol.SUPERVISOR], ['monterrey']),
  saltillo: actor('t|saltillo', [Rol.ADMIN_DIRECTIVO], ['saltillo']),
  logistica: actor('t|log', [Rol.LOGISTICA], ['monterrey']),
};

type Unidad = { id: string; numeroInterno: string; activa: boolean };

/** Core API over schema `mtto`: Unidades, Expediente, Órdenes (slice 1). */
describe('Core API (mtto)', () => {
  let app: INestApplication;
  let db: DataSource;
  const as = (who: string) => ({ Authorization: `Bearer ${who}` });
  const http = () => request(app.getHttpServer());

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

  const crear = (who: string, body: Record<string, unknown>) =>
    http()
      .post('/mtto/unidades')
      .set(as(who))
      .send({
        tipoUnidadId: 'stock',
        sucursalId: 'monterrey',
        ...body,
      });

  it('lets Admin register units only in their sucursales', async () => {
    const ok = await crear('admin', {
      numeroInterno: 'FOTON',
      placas: 'vu2625c',
    }).expect(201);
    expect(ok.body).toMatchObject({
      numeroInterno: 'FOTON',
      placas: 'VU2625C',
      tipoUnidad: 'Stock',
      sucursal: 'Monterrey',
      activa: true,
    });
    await crear('sup', { numeroInterno: 'X', placas: 'X1' }).expect(403);
    await crear('admin', {
      numeroInterno: 'X',
      placas: 'X2',
      sucursalId: 'saltillo',
    }).expect(403);
    const dup = await crear('admin', {
      numeroInterno: 'OTRA',
      placas: 'VU2625C',
    }).expect(409);
    expect(dup.body.message).toBe('Ya existe una unidad con esas placas.');
    await crear('admin', {
      numeroInterno: 'Y',
      placas: 'Y1',
      tipoUnidadId: 'no-existe',
    }).expect(400);
  });

  it('lists, searches and deactivates within scope', async () => {
    const urvan = await crear('admin', {
      numeroInterno: 'URVAN',
      placas: 'VU2629C',
      tipoUnidadId: 'rutas',
    }).expect(201);
    const lista = await http().get('/mtto/unidades').set(as('sup')).expect(200);
    expect(lista.body.map((u: Unidad) => u.numeroInterno)).toEqual([
      'FOTON',
      'URVAN',
    ]);
    const busqueda = await http()
      .get('/mtto/unidades?q=2629')
      .set(as('sup'))
      .expect(200);
    expect(busqueda.body.map((u: Unidad) => u.numeroInterno)).toEqual([
      'URVAN',
    ]);
    expect(
      (await http().get('/mtto/unidades').set(as('saltillo')).expect(200)).body,
    ).toEqual([]);
    await http()
      .get(`/mtto/unidades/${(urvan.body as Unidad).id}`)
      .set(as('saltillo'))
      .expect(404);
    await http().get('/mtto/unidades').set(as('logistica')).expect(403);

    await http()
      .patch(`/mtto/unidades/${(urvan.body as Unidad).id}`)
      .set(as('sup'))
      .send({ activa: false })
      .expect(403);
    const baja = await http()
      .patch(`/mtto/unidades/${(urvan.body as Unidad).id}`)
      .set(as('admin'))
      .send({ activa: false })
      .expect(200);
    expect(baja.body.activa).toBe(false);
    const activas = await http()
      .get('/mtto/unidades?activa=true')
      .set(as('sup'))
      .expect(200);
    expect(activas.body.map((u: Unidad) => u.numeroInterno)).toEqual(['FOTON']);
  });

  it('offers the catalogs within scope', async () => {
    const res = await http().get('/mtto/catalogos').set(as('sup')).expect(200);
    expect(res.body.sucursales).toEqual([
      { id: 'monterrey', nombre: 'Monterrey' },
    ]);
    expect(res.body.tipos).toHaveLength(3);
    expect(res.body.sistemas[res.body.sistemas.length - 1]).toEqual({
      id: 'sin-desglose',
      nombre: 'Sin desglose',
    });
  });

  it('builds the Expediente from the report views', async () => {
    const lista = await http()
      .get('/mtto/unidades?q=FOTON')
      .set(as('sup'))
      .expect(200);
    const foton = (lista.body as Unidad[])[0].id;
    const orden = async (
      tipo: string,
      sistema: string,
      abierta: string,
      cerrada: string | null,
    ) =>
      (
        await db.query<{ id: string }[]>(
          `INSERT INTO mtto.orden(unidad_id, tipo, sistema_id, estado, abierta_at, cerrada_at)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [
            foton,
            tipo,
            sistema,
            cerrada ? 'CERRADA' : 'ABIERTA',
            abierta,
            cerrada,
          ],
        )
      )[0].id;
    const servicio = (
      ordenId: string,
      fecha: string,
      neto: number | null,
      iva: number | null,
      sistema: string | null = null,
    ) =>
      db.query(
        `INSERT INTO mtto.orden_costo(orden_id, tipo, concepto, neto_centavos,
           impuesto_centavos, reconocido_el, sistema_id)
         VALUES ($1, 'SERVICIO_EXTERNO', 'Taller', $2, $3, $4, $5)`,
        [ordenId, neto, iva, fecha, sistema],
      );
    // Monterrey is UTC-6: 2026-11-10 12:00 to 18:00 local.
    const o1 = await orden(
      'CORRECTIVO',
      'frenos',
      '2026-11-10T18:00Z',
      '2026-11-11T00:00Z',
    );
    const o2 = await orden('PREVENTIVO', 'motor', '2026-12-01T16:00Z', null);
    await orden(
      'PREVENTIVO',
      'motor',
      '2026-01-05T16:00Z',
      '2026-01-05T18:00Z',
    );
    await servicio(o1, '2026-11-11', 10000, 1600);
    await servicio(o1, '2026-11-11', 5000, 800, 'llantas');
    await servicio(o2, '2026-12-02', null, null);

    const res = await http()
      .get(`/mtto/unidades/${foton}/expediente?desde=2026-11&hasta=2026-12`)
      .set(as('sup'))
      .expect(200);
    const e = res.body;
    expect(e.unidad.numeroInterno).toBe('FOTON');
    expect(e.costos).toEqual({
      lineas: 3,
      netoConocidoCentavos: 15000,
      impuestoConocidoCentavos: 2400,
      totalConocidoCentavos: 17400,
      lineasMontoPendiente: 1,
      lineasImpuestoPendiente: 1,
    });
    // Equal to the documented view, summed over the period.
    const [vista] = await db.query<{ neto: string }[]>(
      `SELECT sum(neto_conocido_centavos) AS neto FROM mtto.v_costo_unidad_mes
       WHERE unidad_id = $1 AND mes BETWEEN '2026-11-01' AND '2026-12-01'`,
      [foton],
    );
    expect(e.costos.netoConocidoCentavos).toBe(Number(vista.neto));
    expect(e.ordenes.cantidad).toBe(2);
    expect(e.horasFueraServicio).toBeGreaterThanOrEqual(6);
    expect(
      e.porSistema.map((s: { id: string; ordenes: number }) => [
        s.id,
        s.ordenes,
      ]),
    ).toEqual([
      ['frenos', 1],
      ['llantas', 0],
      ['motor', 1],
    ]);
    expect(
      e.porTipo.map(
        (t: { tipo: string; costos: { netoConocidoCentavos: number } }) => [
          t.tipo,
          t.costos.netoConocidoCentavos,
        ],
      ),
    ).toEqual([
      ['PREVENTIVO', 0],
      ['CORRECTIVO', 15000],
    ]);
    expect(
      e.timeline.map(
        (o: {
          tipo: string;
          enCurso: boolean;
          lineasMontoPendiente: number;
        }) => [o.tipo, o.enCurso, o.lineasMontoPendiente],
      ),
    ).toEqual([
      ['PREVENTIVO', true, 1],
      ['CORRECTIVO', false, 0],
    ]);

    await http()
      .get(`/mtto/unidades/${foton}/expediente?desde=2026-12&hasta=2026-11`)
      .set(as('sup'))
      .expect(400);
    await http()
      .get(`/mtto/unidades/${foton}/expediente?desde=2026-11`)
      .set(as('sup'))
      .expect(400);
    await http()
      .get(`/mtto/unidades/${foton}/expediente?desde=2026-11&hasta=2026-12`)
      .set(as('saltillo'))
      .expect(404);

    const ordenes = await http()
      .get(`/mtto/ordenes?unidad=${foton}`)
      .set(as('sup'))
      .expect(200);
    expect(ordenes.body.map((o: { estado: string }) => o.estado)).toEqual([
      'ABIERTA',
      'CERRADA',
      'CERRADA',
    ]);
    const detalle = await http()
      .get(`/mtto/ordenes/${o1}`)
      .set(as('sup'))
      .expect(200);
    expect(detalle.body).toMatchObject({
      folio: expect.any(Number),
      sistema: 'Frenos',
      duracionHoras: 6,
    });
    expect(
      detalle.body.lineas.map(
        (l: { sistemaId: string; totalCentavos: number }) => [
          l.sistemaId,
          l.totalCentavos,
        ],
      ),
    ).toEqual([
      ['frenos', 11600],
      ['llantas', 5800],
    ]);
    await http().get(`/mtto/ordenes/${o1}`).set(as('saltillo')).expect(404);
  });
});
