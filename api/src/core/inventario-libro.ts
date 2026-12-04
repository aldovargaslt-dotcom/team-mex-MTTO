import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { EntityManager } from 'typeorm';
import {
  Existencia,
  Pieza,
  StockInsuficiente,
  aNumeric,
  deNumeric,
  planearSalida,
  repartirCostoEntrada,
} from './inventario-reglas';

/**
 * The inventory ledger over mtto.stock and mtto.movimiento (EWO-072). Every
 * function runs inside the caller's transaction and locks the item's stock
 * row first, so stock, value and movimientos always move together.
 */

export type Quien = { id: string | null; nombre: string };

type StockFila = {
  cantidad: string;
  sin_costo: string;
  valor: string;
  activo: boolean;
  nombre: string;
};

async function bloquear(
  m: EntityManager,
  itemId: string,
): Promise<{ activo: boolean; nombre: string; e: Existencia }> {
  const [s] = await m.query<StockFila[]>(
    `SELECT s.cantidad::text, s.cantidad_sin_costo::text AS sin_costo,
            s.valor_centavos::text AS valor, i.activo, i.nombre
     FROM mtto.stock s JOIN mtto.item i ON i.id = s.item_id
     WHERE s.item_id = $1 FOR UPDATE OF s`,
    [itemId],
  );
  if (!s)
    throw new NotFoundException({
      code: 'NO_ENCONTRADA',
      message: 'La refacción no existe.',
    });
  return {
    activo: s.activo,
    nombre: s.nombre,
    e: {
      cantidad: deNumeric(s.cantidad),
      sinCosto: deNumeric(s.sin_costo),
      valor: Number(s.valor),
    },
  };
}

async function guardar(m: EntityManager, itemId: string, e: Existencia) {
  await m.query(
    `UPDATE mtto.stock SET cantidad = $2, cantidad_sin_costo = $3, valor_centavos = $4,
       actualizado_at = now() WHERE item_id = $1`,
    [itemId, aNumeric(e.cantidad), aNumeric(e.sinCosto), e.valor],
  );
}

/** Adds stock. Without a cost the units stay pending until the cost is completed. */
export async function entrar(
  m: EntityManager,
  d: {
    itemId: string;
    cantidad: number;
    costo: number | null;
    proveedorId: string | null;
    documento: string | null;
    ocurridoAt: Date;
    quien: Quien;
  },
) {
  const { e, activo } = await bloquear(m, d.itemId);
  if (!activo)
    throw new BadRequestException({
      code: 'ITEM_INACTIVO',
      message:
        'La refacción está desactivada; actívela antes de darle entrada.',
    });
  const [{ id }] = await m.query<{ id: string }[]>(
    `INSERT INTO mtto.movimiento(item_id, tipo, cantidad, costo_centavos, proveedor_id,
       documento, pendiente_restante, ocurrido_at, creado_por, creado_por_nombre)
     VALUES ($1, 'ENTRADA', $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [
      d.itemId,
      aNumeric(d.cantidad),
      d.costo,
      d.proveedorId,
      d.documento,
      d.costo === null ? aNumeric(d.cantidad) : null,
      d.ocurridoAt,
      d.quien.id,
      d.quien.nombre,
    ],
  );
  await guardar(m, d.itemId, {
    cantidad: e.cantidad + d.cantidad,
    sinCosto: e.sinCosto + (d.costo === null ? d.cantidad : 0),
    valor: e.valor + (d.costo ?? 0),
  });
  return id;
}

/**
 * Takes `cantidad` out of stock for a consumption or an adjustment. Returns one
 * piece per movimiento written: the units with a known cost first, then one
 * pending piece per entrada without cost it drew from.
 */
export async function retirar(
  m: EntityManager,
  d: {
    itemId: string;
    cantidad: number;
    tipo: 'CONSUMO' | 'AJUSTE';
    motivo: string | null;
    quien: Quien;
  },
): Promise<(Pieza & { movimientoId: string })[]> {
  const { e, activo, nombre } = await bloquear(m, d.itemId);
  if (!activo && d.tipo === 'CONSUMO')
    throw new BadRequestException({
      code: 'ITEM_INACTIVO',
      message: 'La refacción está desactivada.',
    });
  const pendientes = (
    await m.query<{ id: string; restante: string }[]>(
      `SELECT id, pendiente_restante::text AS restante FROM mtto.movimiento
       WHERE item_id = $1 AND pendiente_restante > 0
       ORDER BY ocurrido_at, creado_at, id FOR UPDATE`,
      [d.itemId],
    )
  ).map((p) => ({ id: p.id, restante: deNumeric(p.restante) }));
  let plan: ReturnType<typeof planearSalida>;
  try {
    plan = planearSalida(e, pendientes, d.cantidad);
  } catch (error) {
    if (error instanceof StockInsuficiente)
      throw new BadRequestException({
        code: 'STOCK_INSUFICIENTE',
        message: `No hay suficiente ${nombre}: quedan ${error.disponible / 1000}.`,
      });
    throw error;
  }
  const piezas: (Pieza & { movimientoId: string })[] = [];
  for (const p of plan.piezas) {
    const [{ id }] = await m.query<{ id: string }[]>(
      `INSERT INTO mtto.movimiento(item_id, tipo, cantidad, costo_centavos, motivo,
         entrada_id, ocurrido_at, creado_por, creado_por_nombre)
       VALUES ($1, $2, $3, $4, $5, $6, now(), $7, $8) RETURNING id`,
      [
        d.itemId,
        d.tipo,
        aNumeric(-p.cantidad),
        p.costo,
        d.motivo,
        p.entradaId,
        d.quien.id,
        d.quien.nombre,
      ],
    );
    piezas.push({ ...p, movimientoId: id });
  }
  for (const p of plan.consumoPendiente)
    await m.query(
      'UPDATE mtto.movimiento SET pendiente_restante = $2 WHERE id = $1',
      [p.id, aNumeric(p.restante)],
    );
  await guardar(m, d.itemId, plan.despues);
  return piezas;
}

/**
 * Returns a withdrawal to stock (an annulled refacción line): an AJUSTE that
 * points at it. Units with a known cost come back at the cost they left with;
 * pending units come back to their entrada, still pending.
 */
export async function revertir(
  m: EntityManager,
  movimientoId: string,
  motivo: string,
  quien: Quien,
) {
  const [mov] = await m.query<
    {
      item_id: string;
      cantidad: string;
      costo: string | null;
      entrada_id: string | null;
    }[]
  >(
    `SELECT item_id, cantidad::text, costo_centavos::text AS costo, entrada_id
     FROM mtto.movimiento WHERE id = $1 AND tipo IN ('CONSUMO', 'AJUSTE') AND cantidad < 0`,
    [movimientoId],
  );
  if (!mov) throw new Error(`revertir: ${movimientoId} is not a withdrawal`);
  const { e } = await bloquear(m, mov.item_id);
  const cantidad = -deNumeric(mov.cantidad);
  const costo = mov.costo === null ? null : Number(mov.costo);
  const aEntrada = costo === null ? mov.entrada_id : null;
  await m.query(
    `INSERT INTO mtto.movimiento(item_id, tipo, cantidad, costo_centavos, motivo,
       entrada_id, revierte_id, ocurrido_at, creado_por, creado_por_nombre)
     VALUES ($1, 'AJUSTE', $2, $3, $4, $5, $6, now(), $7, $8)`,
    [
      mov.item_id,
      aNumeric(cantidad),
      costo,
      motivo,
      aEntrada,
      movimientoId,
      quien.id,
      quien.nombre,
    ],
  );
  if (aEntrada)
    await m.query(
      `UPDATE mtto.movimiento SET pendiente_restante = pendiente_restante + $2
       WHERE id = $1`,
      [aEntrada, aNumeric(cantidad)],
    );
  await guardar(m, mov.item_id, {
    cantidad: e.cantidad + cantidad,
    sinCosto: e.sinCosto + (costo === null ? cantidad : 0),
    valor: e.valor + (costo ?? 0),
  });
}

/**
 * Completes the cost of an entrada that came in without one. Its units still
 * on hand gain value; every withdrawal that took units from it gets its share,
 * and so do the refacción lines on órdenes (a new version, with the reason).
 */
export async function completarCostoEntrada(
  m: EntityManager,
  entradaId: string,
  costo: number,
  quien: Quien,
) {
  const [entrada] = await m.query<
    {
      item_id: string;
      cantidad: string;
      restante: string | null;
      costo: string | null;
      dia: string;
    }[]
  >(
    `SELECT item_id, cantidad::text, pendiente_restante::text AS restante,
            costo_centavos::text AS costo,
            to_char(ocurrido_at AT TIME ZONE 'America/Mexico_City', 'DD/MM/YYYY') AS dia
     FROM mtto.movimiento WHERE id = $1 AND tipo = 'ENTRADA' FOR UPDATE`,
    [entradaId],
  );
  if (!entrada)
    throw new NotFoundException({
      code: 'NO_ENCONTRADA',
      message: 'La entrada no existe.',
    });
  if (entrada.costo !== null)
    throw new ConflictException({
      code: 'COSTO_YA_CONOCIDO',
      message: 'Esta entrada ya tiene costo.',
    });
  const { e } = await bloquear(m, entrada.item_id);
  const salidas = await m.query<{ id: string; cantidad: string }[]>(
    `SELECT id, abs(cantidad)::text AS cantidad FROM mtto.movimiento
     WHERE entrada_id = $1 AND costo_centavos IS NULL ORDER BY creado_at, id`,
    [entradaId],
  );
  const restante = deNumeric(entrada.restante ?? '0');
  const reparto = repartirCostoEntrada(
    costo,
    deNumeric(entrada.cantidad),
    salidas.map((s) => ({ id: s.id, cantidad: deNumeric(s.cantidad) })),
    restante,
  );
  const completar = `costo_completado_at = now(), costo_completado_por = $3,
                     costo_completado_por_nombre = $4`;
  await m.query(
    `UPDATE mtto.movimiento SET costo_centavos = $2, pendiente_restante = NULL, ${completar}
     WHERE id = $1`,
    [entradaId, costo, quien.id, quien.nombre],
  );
  const motivo = `Se completó el costo de la entrada del ${entrada.dia}.`;
  for (const s of reparto.salidas) {
    await m.query(
      `UPDATE mtto.movimiento SET costo_centavos = $2, ${completar} WHERE id = $1`,
      [s.id, s.costo, quien.id, quien.nombre],
    );
    const lineas = await m.query<{ id: string }[]>(
      `SELECT id FROM mtto.orden_costo
       WHERE movimiento_id = $1 AND anulada_at IS NULL FOR UPDATE`,
      [s.id],
    );
    for (const l of lineas) {
      await m.query(
        `UPDATE mtto.orden_costo SET neto_centavos = $2, impuesto_centavos = 0,
           version = version + 1, actualizado_at = now()
         WHERE id = $1`,
        [l.id, s.costo],
      );
      await m.query(
        `INSERT INTO mtto.orden_costo_version(orden_costo_id, version, sistema_id,
           proveedor_id, concepto, cantidad, neto_centavos, impuesto_centavos,
           reconocido_el, motivo, hecho_por, hecho_por_nombre)
         SELECT id, version, sistema_id, proveedor_id, concepto, cantidad, neto_centavos,
                impuesto_centavos, reconocido_el, $2, $3, $4
         FROM mtto.orden_costo WHERE id = $1`,
        [l.id, motivo, quien.id, quien.nombre],
      );
    }
  }
  await guardar(m, entrada.item_id, {
    cantidad: e.cantidad,
    sinCosto: e.sinCosto - restante,
    valor: e.valor + reparto.valorRestante,
  });
  return { salidas: reparto.salidas.length };
}
