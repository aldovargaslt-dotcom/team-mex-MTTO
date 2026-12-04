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

/** EWO-071: capture of órdenes and servicios externos on schema `mtto`. */
describe('Core captura (mtto)', () => {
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

  let unidad: string;
  let baja: string;

  beforeAll(async () => {
    const insert = async (numero: string, activa: boolean) =>
      (
        await db.query<{ id: string }[]>(
          `INSERT INTO mtto.unidad(numero_interno, placas, tipo_unidad_id, sucursal_id, activa)
           VALUES ($1, $1, 'stock', 'monterrey', $2) RETURNING id`,
          [numero, activa],
        )
      )[0].id;
    unidad = await insert('FOTON', true);
    baja = await insert('VIEJA', false);
  });

  const abrir = (who: string, body: Record<string, unknown> = {}) =>
    http()
      .post('/mtto/ordenes')
      .set(as(who))
      .send({
        unidadId: unidad,
        tipo: 'CORRECTIVO',
        sistemaId: 'frenos',
        ...body,
      });
  const detalle = async (id: string) =>
    (await http().get(`/mtto/ordenes/${id}`).set(as('sup')).expect(200))
      .body as {
      estado: string;
      retroactiva: boolean;
      sistemaId: string;
      lineas: {
        id: string;
        version: number;
        anulada: boolean;
        netoCentavos: number | null;
        proveedor: string | null;
        reconocidoEl: string;
      }[];
    };
  const eventos = async (id: string) =>
    (
      (
        await http()
          .get(`/mtto/ordenes/${id}/eventos`)
          .set(as('sup'))
          .expect(200)
      ).body as { evento: string; hechoPor: string }[]
    ).map((e) => e.evento);

  it('tells each role its capabilities', async () => {
    const sup = await http()
      .get('/mtto/mis-capacidades')
      .set(as('sup'))
      .expect(200);
    expect(sup.body).toEqual([
      'costos.atribuir',
      'inventario.catalogo',
      'inventario.entradas',
      'ordenes.gestionar',
    ]);
    const admin = await http()
      .get('/mtto/mis-capacidades')
      .set(as('admin'))
      .expect(200);
    expect(admin.body).toContain('unidades.administrar');
  });

  it('opens, corrects and closes an orden, logging each step', async () => {
    const { id } = (await abrir('sup', { kmApertura: 120000 }).expect(201))
      .body as { id: string };
    expect((await detalle(id)).estado).toBe('ABIERTA');
    await http()
      .patch(`/mtto/ordenes/${id}`)
      .set(as('sup'))
      .send({ sistemaId: 'motor', descripcion: 'Fuga de aceite' })
      .expect(200);
    expect((await detalle(id)).sistemaId).toBe('motor');
    await http()
      .post(`/mtto/ordenes/${id}/cerrar`)
      .set(as('sup'))
      .send({ cerradaAt: '2000-01-01T00:00:00Z' })
      .expect(400);
    await http()
      .post(`/mtto/ordenes/${id}/cerrar`)
      .set(as('sup'))
      .send({})
      .expect(200);
    await http()
      .post(`/mtto/ordenes/${id}/cerrar`)
      .set(as('sup'))
      .send({})
      .expect(409);
    expect((await detalle(id)).estado).toBe('CERRADA');
    expect(await eventos(id)).toEqual(['ABIERTA', 'CORREGIDA', 'CERRADA']);
    await http()
      .get(`/mtto/ordenes/${id}/eventos`)
      .set(as('saltillo'))
      .expect(404);
  });

  it('registers a retroactive orden, also for a unit dada de baja', async () => {
    const r = await abrir('sup', {
      unidadId: baja,
      abiertaAt: '2026-10-01T15:00:00Z',
      cerradaAt: '2026-10-03T15:00:00Z',
    }).expect(201);
    const d = await detalle((r.body as { id: string }).id);
    expect(d).toMatchObject({ estado: 'CERRADA', retroactiva: true });
    await abrir('sup', { unidadId: baja }).expect(400);
    await abrir('sup', {
      abiertaAt: '2026-10-03T15:00:00Z',
      cerradaAt: '2026-10-01T15:00:00Z',
    }).expect(400);
    await abrir('sup', { abiertaAt: '2999-01-01T00:00:00Z' }).expect(400);
    await abrir('saltillo').expect(404);
    await abrir('logistica').expect(403);
  });

  it('captures servicios externos with pending amounts and versioned corrections', async () => {
    const { id } = (await abrir('sup').expect(201)).body as { id: string };
    const add = (body: Record<string, unknown>, who = 'sup') =>
      http().post(`/mtto/ordenes/${id}/servicios`).set(as(who)).send(body);
    const linea = (
      await add({
        concepto: 'Rectificado de discos',
        proveedor: 'Taller López',
      }).expect(201)
    ).body as { id: string; version: number };
    await add({
      concepto: 'Otra',
      proveedor: 'taller lópez',
      netoCentavos: 50000,
      impuestoCentavos: 8000,
    }).expect(201);
    await add({ concepto: 'Mal', impuestoCentavos: 100 }).expect(400);
    await add({ concepto: 'Mal', netoCentavos: -1 }).expect(400);
    await add({ concepto: 'Mal', sistemaId: 'no-existe' }).expect(400);

    const proveedores = await http()
      .get('/mtto/proveedores?q=lóp')
      .set(as('sup'))
      .expect(200);
    expect(proveedores.body).toEqual([
      { id: expect.any(String), nombre: 'Taller López' },
    ]);

    const pendientes = await http()
      .get('/mtto/costos/pendientes')
      .set(as('sup'))
      .expect(200);
    expect(pendientes.body.map((p: { id: string }) => p.id)).toContain(
      linea.id,
    );
    expect(
      (
        await http()
          .get('/mtto/costos/pendientes')
          .set(as('saltillo'))
          .expect(200)
      ).body,
    ).toEqual([]);

    await http()
      .patch(`/mtto/costos/${linea.id}`)
      .set(as('sup'))
      .send({ version: 1, netoCentavos: 120000 })
      .expect(400); // motivo is required
    await http()
      .patch(`/mtto/costos/${linea.id}`)
      .set(as('sup'))
      .send({
        version: 1,
        netoCentavos: 120000,
        impuestoCentavos: 19200,
        motivo: 'Llegó la factura',
      })
      .expect(200);
    const stale = await http()
      .patch(`/mtto/costos/${linea.id}`)
      .set(as('admin'))
      .send({ version: 1, netoCentavos: 1, motivo: 'x' })
      .expect(409);
    expect(stale.body.code).toBe('VERSION_DESACTUALIZADA');
    expect(
      (
        await http().get('/mtto/costos/pendientes').set(as('sup')).expect(200)
      ).body.map((p: { id: string }) => p.id),
    ).not.toContain(linea.id);

    const hist = await http()
      .get(`/mtto/costos/${linea.id}/historial`)
      .set(as('sup'))
      .expect(200);
    expect(
      hist.body.versiones.map(
        (v: {
          version: number;
          netoCentavos: number | null;
          motivo: string | null;
        }) => [v.version, v.netoCentavos, v.motivo],
      ),
    ).toEqual([
      [2, 120000, 'Llegó la factura'],
      [1, null, null],
    ]);

    const vista = async () =>
      Number(
        (
          await db.query<{ n: string }[]>(
            'SELECT coalesce(sum(neto_centavos), 0) AS n FROM mtto.v_costo_linea WHERE orden_id = $1',
            [id],
          )
        )[0].n,
      );
    expect(await vista()).toBe(170000);
    await http()
      .post(`/mtto/costos/${linea.id}/anular`)
      .set(as('sup'))
      .send({ version: 2 })
      .expect(400);
    await http()
      .post(`/mtto/costos/${linea.id}/anular`)
      .set(as('sup'))
      .send({ version: 2, motivo: 'Duplicada' })
      .expect(200);
    await http()
      .post(`/mtto/costos/${linea.id}/anular`)
      .set(as('sup'))
      .send({ version: 2, motivo: 'Otra vez' })
      .expect(409);
    expect(await vista()).toBe(50000);
    const d = await detalle(id);
    expect(d.lineas.map((l) => [l.anulada, l.version, l.proveedor])).toEqual([
      [false, 1, 'Taller López'],
      [true, 2, 'Taller López'],
    ]);
  });

  it('keeps cancelled órdenes out of capture and reports', async () => {
    const { id } = (await abrir('sup').expect(201)).body as { id: string };
    const { body: linea } = await http()
      .post(`/mtto/ordenes/${id}/servicios`)
      .set(as('sup'))
      .send({ concepto: 'Grúa', netoCentavos: 30000 })
      .expect(201);
    await http()
      .post(`/mtto/ordenes/${id}/cancelar`)
      .set(as('sup'))
      .send({})
      .expect(400);
    await http()
      .post(`/mtto/ordenes/${id}/cancelar`)
      .set(as('sup'))
      .send({ motivo: 'Unidad equivocada' })
      .expect(200);
    await http()
      .post(`/mtto/ordenes/${id}/servicios`)
      .set(as('sup'))
      .send({ concepto: 'Otra' })
      .expect(409);
    await http()
      .patch(`/mtto/costos/${(linea as { id: string }).id}`)
      .set(as('sup'))
      .send({ version: 1, netoCentavos: 1, motivo: 'x' })
      .expect(409);
    await http()
      .patch(`/mtto/ordenes/${id}`)
      .set(as('sup'))
      .send({ tipo: 'PREVENTIVO' })
      .expect(409);
    expect(await eventos(id)).toEqual(['ABIERTA', 'CANCELADA']);
  });

  it('checks the capability of the selected role, not a hard-coded role', async () => {
    await db.query(
      `DELETE FROM mtto.rol_capacidad WHERE rol = 'SUPERVISOR' AND capacidad = 'costos.atribuir'`,
    );
    try {
      const { id } = (await abrir('sup').expect(201)).body as { id: string };
      const res = await http()
        .post(`/mtto/ordenes/${id}/servicios`)
        .set(as('sup'))
        .send({ concepto: 'Lavado' })
        .expect(403);
      expect(res.body.code).toBe('SIN_CAPACIDAD');
    } finally {
      await db.query(
        `INSERT INTO mtto.rol_capacidad(rol, capacidad) VALUES ('SUPERVISOR', 'costos.atribuir')`,
      );
    }
  });
});
