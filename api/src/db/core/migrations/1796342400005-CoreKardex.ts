import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * EWO-074 (slice 4). View `v_movimiento_inventario`: every inventory movement
 * (kardex) in words people use, with the orden and unidad a part went to. Only
 * adds a view; no data changes. Inventory is one warehouse, so the view has no
 * sucursal; months are counted in Mexico City time.
 */

const VISTA = `
CREATE VIEW mtto.v_movimiento_inventario AS
SELECT
  m.id AS movimiento_id,
  m.ocurrido_at,
  date_trunc('month', m.ocurrido_at AT TIME ZONE 'America/Mexico_City')::date AS mes,
  m.item_id,
  i.nombre AS refaccion,
  i.sku,
  i.unidad_medida,
  CASE
    WHEN m.tipo = 'ENTRADA' THEN 'ENTRADA'
    WHEN m.tipo = 'CONSUMO' THEN 'SALIDA_ORDEN'
    WHEN m.revierte_id IS NOT NULL THEN 'DEVOLUCION'
    ELSE 'SALIDA_AJUSTE'
  END AS tipo_movimiento,
  m.cantidad,
  CASE WHEN m.costo_centavos IS NOT NULL
       THEN round(m.costo_centavos / abs(m.cantidad))::bigint
  END AS costo_unitario_centavos,
  CASE WHEN m.costo_centavos IS NOT NULL
       THEN (sign(m.cantidad) * m.costo_centavos)::bigint
  END AS valor_centavos,
  (m.costo_centavos IS NULL) AS costo_pendiente,
  m.documento,
  p.nombre AS proveedor,
  m.motivo,
  o.id AS orden_id,
  o.folio,
  u.id AS unidad_id,
  u.numero_interno,
  m.revierte_id,
  m.entrada_id,
  m.creado_por_nombre,
  m.costo_completado_por_nombre,
  m.costo_completado_at
FROM mtto.movimiento m
JOIN mtto.item i ON i.id = m.item_id
LEFT JOIN mtto.proveedor p ON p.id = m.proveedor_id
LEFT JOIN mtto.orden_costo oc
  ON oc.movimiento_id = CASE WHEN m.tipo = 'CONSUMO' THEN m.id ELSE m.revierte_id END
LEFT JOIN mtto.orden o ON o.id = oc.orden_id
LEFT JOIN mtto.unidad u ON u.id = o.unidad_id;
`;

const COMENTARIOS: [string, string][] = [
  [
    'VIEW mtto.v_movimiento_inventario',
    'Movimientos de inventario (kardex): una fila por movimiento, de cualquier refacción. La suma de cantidad por refacción es su existencia; la suma de valor_centavos con costo conocido es su valor. Sin sucursal: un solo almacén.',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.movimiento_id',
    'Movimiento (mtto.movimiento).',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.ocurrido_at',
    'Cuándo ocurrió el movimiento.',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.mes',
    'Primer día del mes del movimiento, hora de la Ciudad de México.',
  ],
  ['COLUMN mtto.v_movimiento_inventario.item_id', 'Refacción (mtto.item).'],
  ['COLUMN mtto.v_movimiento_inventario.refaccion', 'Nombre de la refacción.'],
  ['COLUMN mtto.v_movimiento_inventario.sku', 'Código o número de parte.'],
  [
    'COLUMN mtto.v_movimiento_inventario.unidad_medida',
    'Unidad en que se cuenta (pieza, litro…).',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.tipo_movimiento',
    'ENTRADA, SALIDA_ORDEN (refacción usada en una orden), SALIDA_AJUSTE (conteo, pérdida, captura doble; no es costo de mantenimiento) o DEVOLUCION (regresa una refacción de una línea anulada).',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.cantidad',
    'Cantidad con signo: positiva entra, negativa sale.',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.costo_unitario_centavos',
    'Costo por unidad sin IVA, en centavos MXN. NULL si el costo está pendiente.',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.valor_centavos',
    'Valor sin IVA con signo, en centavos MXN: positivo entra, negativo sale. NULL si el costo está pendiente, nunca 0.',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.costo_pendiente',
    'Verdadero si el costo aún no se conoce.',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.documento',
    'Factura o remisión de una entrada.',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.proveedor',
    'Proveedor de una entrada.',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.motivo',
    'Motivo de una salida por ajuste o de una devolución.',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.orden_id',
    'Orden a la que fue la refacción (salida a orden y devolución).',
  ],
  ['COLUMN mtto.v_movimiento_inventario.folio', 'Folio de esa orden.'],
  ['COLUMN mtto.v_movimiento_inventario.unidad_id', 'Unidad de esa orden.'],
  [
    'COLUMN mtto.v_movimiento_inventario.numero_interno',
    'Número interno de esa unidad.',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.revierte_id',
    'En una devolución, la salida que regresa.',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.entrada_id',
    'Entrada sin costo de la que salió esta pieza, si salió de una.',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.creado_por_nombre',
    'Quién registró el movimiento.',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.costo_completado_por_nombre',
    'Quién completó el costo pendiente.',
  ],
  [
    'COLUMN mtto.v_movimiento_inventario.costo_completado_at',
    'Cuándo se completó el costo pendiente.',
  ],
];

const literal = (t: string) => `'${t.replace(/'/g, "''")}'`;

export class CoreKardex1796342400005 implements MigrationInterface {
  name = 'CoreKardex1796342400005';

  async up(q: QueryRunner) {
    await q.query(VISTA);
    for (const [target, text] of COMENTARIOS)
      await q.query(`COMMENT ON ${target} IS ${literal(text)}`);
  }

  async down(q: QueryRunner) {
    await q.query('DROP VIEW mtto.v_movimiento_inventario');
  }
}
