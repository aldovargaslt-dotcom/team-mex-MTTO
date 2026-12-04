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
  logistica: actor('t|log', [Rol.LOGISTICA], ['monterrey']),
};

type Item = {
  id: string;
  cantidad: number;
  cantidadSinCosto: number;
  valorCentavos: number;
  costoPromedioCentavos: number | null;
  bajoMinimo: boolean;
  movimientos: {
    tipo: string;
    cantidad: number;
    costoCentavos: number | null;
    folio: number | null;
    reversion: boolean;
  }[];
};
type Linea = {
  id: string;
  tipo: string;
  cantidad: number | null;
  version: number;
  anulada: boolean;
  netoCentavos: number | null;
  impuestoCentavos: number | null;
  sistemaId: string;
};

/** EWO-072: core Inventario and refacción lines on schema `mtto`. */
describe('Core inventario (mtto)', () => {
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
  beforeAll(async () => {
    [{ id: unidad }] = await db.query<{ id: string }[]>(
      `INSERT INTO mtto.unidad(numero_interno, placas, tipo_unidad_id, sucursal_id)
       VALUES ('FOTON', 'FOTON', 'stock', 'monterrey') RETURNING id`,
    );
  });

  const crearItem = async (
    nombre: string,
    extra: Record<string, unknown> = {},
  ) =>
    (
      await http()
        .post('/mtto/inventario/items')
        .set(as('sup'))
        .send({ nombre, familia: 'Filtros', ...extra })
        .expect(201)
    ).body.id as string;
  const entrada = async (
    itemId: string,
    cantidad: number,
    costoCentavos: number | null,
  ) =>
    (
      await http()
        .post('/mtto/inventario/entradas')
        .set(as('sup'))
        .send({
          itemId,
          cantidad,
          costoCentavos,
          proveedor: 'Refaccionaria Norte',
        })
        .expect(201)
    ).body.id as string;
  const item = async (id: string) =>
    (
      await http()
        .get(`/mtto/inventario/items/${id}`)
        .set(as('sup'))
        .expect(200)
    ).body as Item;
  const abrirOrden = async () =>
    (
      await http()
        .post('/mtto/ordenes')
        .set(as('sup'))
        .send({ unidadId: unidad, tipo: 'PREVENTIVO', sistemaId: 'motor' })
        .expect(201)
    ).body.id as string;
  const lineas = async (ordenId: string) =>
    (
      (await http().get(`/mtto/ordenes/${ordenId}`).set(as('sup')).expect(200))
        .body as { lineas: Linea[] }
    ).lineas;
  const consumir = (ordenId: string, itemId: string, cantidad: number) =>
    http()
      .post(`/mtto/ordenes/${ordenId}/refacciones`)
      .set(as('sup'))
      .send({ itemId, cantidad });
  /** Stock must always equal the ledger: pending units = sum of pending entradas. */
  const cuadra = async (itemId: string) => {
    const [r] = await db.query<{ ok: boolean }[]>(
      `SELECT s.cantidad = coalesce((SELECT sum(cantidad) FROM mtto.movimiento WHERE item_id = $1), 0)
          AND s.cantidad_sin_costo = coalesce((SELECT sum(pendiente_restante) FROM mtto.movimiento
                                              WHERE item_id = $1), 0)
          AND s.cantidad = coalesce((SELECT sum(cantidad) FROM mtto.v_movimiento_inventario
                                     WHERE item_id = $1), 0)
          AND s.valor_centavos = coalesce((SELECT sum(valor_centavos) FROM mtto.v_movimiento_inventario
                                           WHERE item_id = $1), 0) AS ok
       FROM mtto.stock s WHERE s.item_id = $1`,
      [itemId],
    );
    expect(r.ok).toBe(true);
  };

  it('grants the inventory capabilities to Supervisor and Admin only', async () => {
    for (const who of ['sup', 'admin']) {
      const caps = (
        await http().get('/mtto/mis-capacidades').set(as(who)).expect(200)
      ).body as string[];
      expect(caps).toEqual(
        expect.arrayContaining(['inventario.catalogo', 'inventario.entradas']),
      );
    }
    await http().get('/mtto/inventario/items').set(as('logistica')).expect(403);
    await http().get('/mtto/inventario/items').expect(401);
  });

  it('registers items once, by name and SKU', async () => {
    const id = await crearItem('Filtro de aceite', {
      sku: 'FA-1',
      minQty: 2,
      proveedor: 'Fleetguard',
    });
    await http()
      .post('/mtto/inventario/items')
      .set(as('admin'))
      .send({ nombre: 'FILTRO DE ACEITE', familia: 'filtros' })
      .expect(409)
      .expect((r) => expect(r.body.code).toBe('ITEM_DUPLICADO'));
    await http()
      .post('/mtto/inventario/items')
      .set(as('admin'))
      .send({ nombre: 'Otro', familia: 'Filtros', sku: 'FA-1' })
      .expect(409);
    const familias = (
      await http().get('/mtto/inventario/familias').set(as('sup')).expect(200)
    ).body;
    expect(familias).toHaveLength(1);
    const lista = (
      await http()
        .get('/mtto/inventario/items?q=aceite')
        .set(as('sup'))
        .expect(200)
    ).body;
    expect(lista).toEqual([
      expect.objectContaining({
        id,
        cantidad: 0,
        bajoMinimo: true,
        costoPromedioCentavos: null,
      }),
    ]);
    await http()
      .patch(`/mtto/inventario/items/${id}`)
      .set(as('admin'))
      .send({ minQty: 1 })
      .expect(200);
  });

  it('values stock at weighted average, consumes it on órdenes and completes pending costs', async () => {
    const filtro = await crearItem('Filtro de aire');
    await entrada(filtro, 2, 20000); // 2 × $100
    await entrada(filtro, 3, 45000); // 3 × $150
    expect(await item(filtro)).toMatchObject({
      cantidad: 5,
      valorCentavos: 65000,
      costoPromedioCentavos: 13000,
    });
    const sinCosto = await entrada(filtro, 4, null);
    expect(await item(filtro)).toMatchObject({
      cantidad: 9,
      cantidadSinCosto: 4,
      costoPromedioCentavos: 13000,
    });
    const pendientes = (
      await http()
        .get('/mtto/inventario/entradas/pendientes')
        .set(as('sup'))
        .expect(200)
    ).body;
    expect(pendientes).toEqual([
      expect.objectContaining({ id: sinCosto, pendienteRestante: 4 }),
    ]);
    await cuadra(filtro);

    const orden = await abrirOrden();
    await consumir(orden, filtro, 2).expect(201);
    let ls = await lineas(orden);
    expect(ls).toEqual([
      expect.objectContaining({
        tipo: 'REFACCION',
        cantidad: 2,
        netoCentavos: 26000,
        impuestoCentavos: 0,
      }),
    ]);

    // 3 costed units remain; asking for 4 splits off a pending line.
    const r = await consumir(orden, filtro, 4).expect(201);
    expect(
      r.body.lineas.map((l: { pendiente: boolean }) => l.pendiente),
    ).toEqual([false, true]);
    ls = await lineas(orden);
    expect(ls.map((l) => [l.cantidad, l.netoCentavos])).toEqual(
      expect.arrayContaining([
        [2, 26000],
        [3, 39000],
        [1, null],
      ]),
    );
    expect(await item(filtro)).toMatchObject({
      cantidad: 3,
      cantidadSinCosto: 3,
      valorCentavos: 0,
      costoPromedioCentavos: null,
    });
    await cuadra(filtro);
    const costosPendientes = (
      await http().get('/mtto/costos/pendientes').set(as('sup')).expect(200)
    ).body;
    expect(costosPendientes).toEqual([
      expect.objectContaining({ tipo: 'REFACCION', montoPendiente: true }),
    ]);

    await consumir(orden, filtro, 4)
      .expect(400)
      .expect((x) => expect(x.body.code).toBe('STOCK_INSUFICIENTE'));

    // Refacción amounts come from Inventario; only sistema / fecha are corrected.
    const pendiente = ls.find((l) => l.netoCentavos === null)!;
    await http()
      .patch(`/mtto/costos/${pendiente.id}`)
      .set(as('sup'))
      .send({ version: 1, motivo: 'x', netoCentavos: 100 })
      .expect(400)
      .expect((x) => expect(x.body.code).toBe('MONTO_DE_INVENTARIO'));
    await http()
      .patch(`/mtto/costos/${pendiente.id}`)
      .set(as('sup'))
      .send({
        version: 1,
        motivo: 'Fue del sistema de frenos',
        sistemaId: 'frenos',
      })
      .expect(200);

    // Completing the entrada: $600 for 4 → the line that took 1 gets $150 (v3), 3 on hand gain $450.
    await http()
      .post(`/mtto/inventario/entradas/${sinCosto}/costo`)
      .set(as('admin'))
      .send({ costoCentavos: 60000 })
      .expect(200);
    await http()
      .post(`/mtto/inventario/entradas/${sinCosto}/costo`)
      .set(as('admin'))
      .send({ costoCentavos: 1 })
      .expect(409);
    ls = await lineas(orden);
    expect(ls.find((l) => l.id === pendiente.id)).toMatchObject({
      netoCentavos: 15000,
      impuestoCentavos: 0,
      version: 3,
      sistemaId: 'frenos',
    });
    expect(await item(filtro)).toMatchObject({
      cantidad: 3,
      cantidadSinCosto: 0,
      valorCentavos: 45000,
      costoPromedioCentavos: 15000,
    });
    expect(
      (await http().get('/mtto/costos/pendientes').set(as('sup')).expect(200))
        .body,
    ).toEqual([]);
    const [{ neto }] = await db.query<{ neto: string }[]>(
      'SELECT neto_conocido_centavos AS neto FROM mtto.v_costo_unidad_mes WHERE unidad_id = $1',
      [unidad],
    );
    expect(Number(neto)).toBe(26000 + 39000 + 15000);
    await cuadra(filtro);

    // An orden with refacciones cannot be cancelled until they go back.
    await http()
      .post(`/mtto/ordenes/${orden}/cancelar`)
      .set(as('sup'))
      .send({ motivo: 'error' })
      .expect(409)
      .expect((x) => expect(x.body.code).toBe('ORDEN_CON_REFACCIONES'));

    // Annulling a line returns its units at the cost they left with.
    const primera = ls.find((l) => l.netoCentavos === 26000)!;
    await http()
      .post(`/mtto/costos/${primera.id}/anular`)
      .set(as('sup'))
      .send({ version: primera.version, motivo: 'No se usó' })
      .expect(200);
    const despues = await item(filtro);
    expect(despues).toMatchObject({ cantidad: 5, valorCentavos: 71000 });
    expect(despues.movimientos[0]).toMatchObject({
      tipo: 'AJUSTE',
      cantidad: 2,
      costoCentavos: 26000,
      reversion: true,
    });
    await cuadra(filtro);
  });

  it('returns pending units to their entrada and lets inventory adjust out with a reason', async () => {
    const banda = await crearItem('Banda', { unidadMedida: 'pieza' });
    const e1 = await entrada(banda, 2, null);
    const orden = await abrirOrden();
    await consumir(orden, banda, 1).expect(201);
    const [linea] = await lineas(orden);
    expect(linea.netoCentavos).toBeNull();
    await http()
      .post(`/mtto/costos/${linea.id}/anular`)
      .set(as('sup'))
      .send({ version: 1, motivo: 'Se devolvió' })
      .expect(200);
    expect(await item(banda)).toMatchObject({
      cantidad: 2,
      cantidadSinCosto: 2,
    });
    await cuadra(banda);

    await http()
      .post(`/mtto/inventario/items/${banda}/salidas`)
      .set(as('sup'))
      .send({ cantidad: 3, motivo: 'Conteo' })
      .expect(400);
    await http()
      .post(`/mtto/inventario/items/${banda}/salidas`)
      .set(as('sup'))
      .send({ cantidad: 0.5 })
      .expect(400);
    await http()
      .post(`/mtto/inventario/items/${banda}/salidas`)
      .set(as('sup'))
      .send({ cantidad: 0.5, motivo: 'Conteo físico' })
      .expect(201);
    await http()
      .post(`/mtto/inventario/entradas/${e1}/costo`)
      .set(as('sup'))
      .send({ costoCentavos: 20000 })
      .expect(200);
    // 1.5 remain of 2 → $150; the adjustment and the annulled line got their shares.
    expect(await item(banda)).toMatchObject({
      cantidad: 1.5,
      cantidadSinCosto: 0,
      valorCentavos: 15000,
    });
    expect((await lineas(orden))[0]).toMatchObject({
      anulada: true,
      netoCentavos: null,
    });
    await cuadra(banda);

    // The kardex view names every movement and points salidas to their orden.
    const kardex = await db.query<
      { tipo: string; cantidad: number; folio: number | null }[]
    >(
      `SELECT tipo_movimiento AS tipo, cantidad::float AS cantidad, folio
       FROM mtto.v_movimiento_inventario WHERE item_id = $1`,
      [banda],
    );
    expect(kardex).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ tipo: 'ENTRADA', cantidad: 2, folio: null }),
        expect.objectContaining({ tipo: 'SALIDA_ORDEN', cantidad: -1 }),
        expect.objectContaining({ tipo: 'DEVOLUCION', cantidad: 1 }),
        expect.objectContaining({
          tipo: 'SALIDA_AJUSTE',
          cantidad: -0.5,
          folio: null,
        }),
      ]),
    );
    expect(kardex).toHaveLength(4);
    const folios = kardex.filter((k) => k.folio !== null).map((k) => k.folio);
    expect(folios).toHaveLength(2);
    expect(folios[0]).toBe(folios[1]);
  });

  it('refuses entradas on inactive items and with future dates', async () => {
    const id = await crearItem('Sin uso');
    await http()
      .post('/mtto/inventario/entradas')
      .set(as('sup'))
      .send({
        itemId: id,
        cantidad: 1,
        ocurridoAt: new Date(Date.now() + 86400000).toISOString(),
      })
      .expect(400)
      .expect((r) => expect(r.body.code).toBe('FECHA_FUTURA'));
    await http()
      .patch(`/mtto/inventario/items/${id}`)
      .set(as('sup'))
      .send({ activo: false })
      .expect(200);
    await http()
      .post('/mtto/inventario/entradas')
      .set(as('sup'))
      .send({ itemId: id, cantidad: 1 })
      .expect(400)
      .expect((r) => expect(r.body.code).toBe('ITEM_INACTIVO'));
    await http()
      .post('/mtto/inventario/entradas')
      .set(as('sup'))
      .send({ itemId: id, cantidad: 1.0005 })
      .expect(400);
  });

  it('keeps movimientos immutable in the database itself', async () => {
    const [{ id }] = await db.query<{ id: string }[]>(
      'SELECT id FROM mtto.movimiento LIMIT 1',
    );
    await expect(
      db.query('UPDATE mtto.movimiento SET cantidad = 99 WHERE id = $1', [id]),
    ).rejects.toThrow(/movimiento_inmutable/);
    await expect(
      db.query('DELETE FROM mtto.movimiento WHERE id = $1', [id]),
    ).rejects.toThrow(/movimiento_inmutable/);
  });
});
