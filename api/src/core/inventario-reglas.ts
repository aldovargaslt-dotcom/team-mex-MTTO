/**
 * Stock rules of core Inventario (docs/features/inventario/SHAPE.md), free of
 * the database so they can be tested directly.
 *
 * Quantities are integer thousandths (numeric(12,3) in the schema) and money is
 * integer cents, so no float ever touches an amount.
 *
 * - Unit cost is the weighted average of the units with a known cost:
 *   valor / (cantidad - sinCosto).
 * - A withdrawal takes units with a known cost first, at the average, frozen.
 *   Units still needed come from the oldest entradas without cost; each such
 *   part is its own piece with a pending cost, linked to its entrada so it is
 *   completed when that entrada's cost is.
 */

export type Existencia = {
  /** Total on hand, thousandths. */
  cantidad: number;
  /** Part of `cantidad` that came in without a known cost, thousandths. */
  sinCosto: number;
  /** Net value of the units with a known cost, cents. */
  valor: number;
};

export type EntradaPendiente = { id: string; restante: number };

export type Pieza = {
  cantidad: number;
  /** Cents; null = pending (never zero). */
  costo: number | null;
  /** The pending entrada the units came from, when `costo` is null. */
  entradaId: string | null;
};

export class StockInsuficiente extends Error {
  constructor(readonly disponible: number) {
    super('STOCK_INSUFICIENTE');
  }
}

/** `total * parte / todo`, rounded half up, exact for any size. */
export function proporcional(total: number, parte: number, todo: number) {
  if (todo <= 0) throw new Error('proporcional: todo must be positive');
  const n = 2n * BigInt(total) * BigInt(parte) + BigInt(todo);
  return Number(n / (2n * BigInt(todo)));
}

/** Weighted average unit cost in cents per whole unit, or null if nothing has a cost. */
export function costoPromedio(e: Existencia): number | null {
  const conCosto = e.cantidad - e.sinCosto;
  return conCosto > 0 ? proporcional(e.valor, 1000, conCosto) : null;
}

/**
 * Plans a withdrawal of `cantidad` thousandths. `pendientes` must be ordered
 * oldest first. Returns the pieces and the stock afterwards; the caller writes
 * one movimiento per piece.
 */
export function planearSalida(
  e: Existencia,
  pendientes: EntradaPendiente[],
  cantidad: number,
): {
  piezas: Pieza[];
  despues: Existencia;
  consumoPendiente: EntradaPendiente[];
} {
  if (!Number.isInteger(cantidad) || cantidad <= 0)
    throw new Error('planearSalida: cantidad must be a positive integer');
  if (cantidad > e.cantidad) throw new StockInsuficiente(e.cantidad);
  const conCosto = e.cantidad - e.sinCosto;
  const piezas: Pieza[] = [];
  const consumoPendiente: EntradaPendiente[] = [];
  const deConCosto = Math.min(cantidad, conCosto);
  let costoConocido = 0;
  if (deConCosto > 0) {
    costoConocido =
      deConCosto === conCosto
        ? e.valor
        : proporcional(e.valor, deConCosto, conCosto);
    piezas.push({
      cantidad: deConCosto,
      costo: costoConocido,
      entradaId: null,
    });
  }
  let falta = cantidad - deConCosto;
  for (const p of pendientes) {
    if (falta === 0) break;
    const toma = Math.min(falta, p.restante);
    if (toma <= 0) continue;
    piezas.push({ cantidad: toma, costo: null, entradaId: p.id });
    consumoPendiente.push({ id: p.id, restante: p.restante - toma });
    falta -= toma;
  }
  // sinCosto must equal the sum of the pending entradas; if not, the data is broken.
  if (falta > 0)
    throw new Error('planearSalida: pending entradas do not cover sinCosto');
  const dePendientes = cantidad - deConCosto;
  return {
    piezas,
    consumoPendiente,
    despues: {
      cantidad: e.cantidad - cantidad,
      sinCosto: e.sinCosto - dePendientes,
      valor: e.valor - costoConocido,
    },
  };
}

/**
 * Completing the cost of an entrada that came in without one. `salidas` are
 * the movimientos that took units from it (quantities as positive thousandths),
 * `restante` the units still on hand. Each gets its proportional share.
 */
export function repartirCostoEntrada(
  costo: number,
  cantidadEntrada: number,
  salidas: { id: string; cantidad: number }[],
  restante: number,
): { salidas: { id: string; costo: number }[]; valorRestante: number } {
  return {
    salidas: salidas.map((s) => ({
      id: s.id,
      costo: proporcional(costo, s.cantidad, cantidadEntrada),
    })),
    valorRestante: proporcional(costo, restante, cantidadEntrada),
  };
}

/** "1.5" or 1.5 → 1500 thousandths; undefined if it has more than 3 decimals. */
export function milesimas(valor: number): number | undefined {
  const m = Math.round(valor * 1000);
  return Math.abs(m - valor * 1000) < 1e-6 ? m : undefined;
}

/** Thousandths → the numeric text Postgres expects ("1.500"). */
export function aNumeric(milesimas: number): string {
  const signo = milesimas < 0 ? '-' : '';
  const a = Math.abs(milesimas);
  return `${signo}${Math.floor(a / 1000)}.${String(a % 1000).padStart(3, '0')}`;
}

/** Postgres numeric text ("1.500") → thousandths. */
export function deNumeric(texto: string | number): number {
  return Math.round(Number(texto) * 1000);
}
