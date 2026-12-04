import { MigrationInterface, QueryRunner } from 'typeorm';
import { CAPACIDADES as CAPACIDADES_2A } from './1796342400002-CoreCaptura';

/**
 * EWO-072 (slice 2b). Core Inventario and refacción cost lines: inventory
 * capabilities, pending-cost tracking per entrada, reversals of consumptions,
 * an immutability guard on movimientos and the existencias views. Additive;
 * the legacy `inventario` schema is not touched.
 */

export const CAPACIDADES_INVENTARIO = [
  'inventario.catalogo',
  'inventario.entradas',
] as const;

const TODAS = [...CAPACIDADES_2A, ...CAPACIDADES_INVENTARIO];

export const ROL_CAPACIDAD_INVENTARIO: [string, string][] = [
  ['SUPERVISOR', 'inventario.catalogo'],
  ['SUPERVISOR', 'inventario.entradas'],
  ['ADMIN_DIRECTIVO', 'inventario.catalogo'],
  ['ADMIN_DIRECTIVO', 'inventario.entradas'],
];

const lista = (xs: readonly string[]) => xs.map((x) => `'${x}'`).join(', ');

const UP = `
ALTER TABLE mtto.rol_capacidad
  DROP CONSTRAINT rol_capacidad_capacidad_check,
  ADD CONSTRAINT rol_capacidad_capacidad_check CHECK (capacidad IN (${lista(TODAS)}));

ALTER TABLE mtto.movimiento
  ADD COLUMN documento text,
  ADD COLUMN pendiente_restante numeric(12,3),
  ADD COLUMN entrada_id uuid REFERENCES mtto.movimiento(id),
  ADD COLUMN revierte_id uuid UNIQUE REFERENCES mtto.movimiento(id),
  ADD COLUMN creado_por_nombre text,
  ADD COLUMN costo_completado_at timestamptz,
  ADD COLUMN costo_completado_por uuid,
  ADD COLUMN costo_completado_por_nombre text;

UPDATE mtto.movimiento SET pendiente_restante = cantidad
WHERE tipo = 'ENTRADA' AND costo_centavos IS NULL;

ALTER TABLE mtto.movimiento
  ADD CONSTRAINT movimiento_documento_solo_entrada
    CHECK (documento IS NULL OR tipo = 'ENTRADA'),
  ADD CONSTRAINT movimiento_pendiente_restante CHECK (
    (pendiente_restante IS NOT NULL) = (tipo = 'ENTRADA' AND costo_centavos IS NULL)
    AND (pendiente_restante IS NULL OR pendiente_restante BETWEEN 0 AND cantidad)),
  ADD CONSTRAINT movimiento_entrada_solo_en_salidas
    CHECK (entrada_id IS NULL OR tipo IN ('CONSUMO', 'AJUSTE')),
  ADD CONSTRAINT movimiento_reversion_es_ajuste
    CHECK (revierte_id IS NULL OR (tipo = 'AJUSTE' AND cantidad > 0));
CREATE INDEX movimiento_entradas_pendientes ON mtto.movimiento (item_id, ocurrido_at, creado_at)
  WHERE pendiente_restante > 0;
CREATE INDEX movimiento_por_entrada ON mtto.movimiento (entrada_id) WHERE entrada_id IS NOT NULL;

CREATE FUNCTION mtto.movimiento_inmutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'movimiento_inmutable: los movimientos de inventario no se borran';
  END IF;
  IF (NEW.id, NEW.item_id, NEW.tipo, NEW.cantidad, NEW.proveedor_id, NEW.motivo,
      NEW.ocurrido_at, NEW.creado_por, NEW.creado_at, NEW.documento, NEW.entrada_id,
      NEW.revierte_id, NEW.creado_por_nombre)
     IS DISTINCT FROM
     (OLD.id, OLD.item_id, OLD.tipo, OLD.cantidad, OLD.proveedor_id, OLD.motivo,
      OLD.ocurrido_at, OLD.creado_por, OLD.creado_at, OLD.documento, OLD.entrada_id,
      OLD.revierte_id, OLD.creado_por_nombre)
     OR (OLD.costo_centavos IS NOT NULL
         AND NEW.costo_centavos IS DISTINCT FROM OLD.costo_centavos) THEN
    RAISE EXCEPTION 'movimiento_inmutable: solo se completa un costo pendiente';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER movimiento_inmutable BEFORE UPDATE OR DELETE ON mtto.movimiento
  FOR EACH ROW EXECUTE FUNCTION mtto.movimiento_inmutable();

CREATE VIEW mtto.v_existencias AS
SELECT
  i.id AS item_id,
  i.nombre,
  i.sku,
  i.familia_id,
  f.nombre AS familia,
  i.unidad_medida,
  i.activo,
  s.cantidad,
  s.cantidad_sin_costo,
  s.valor_centavos,
  CASE WHEN s.cantidad - s.cantidad_sin_costo > 0
       THEN round(s.valor_centavos / (s.cantidad - s.cantidad_sin_costo))::bigint
  END AS costo_promedio_centavos,
  i.min_qty,
  (i.min_qty IS NOT NULL AND s.cantidad <= i.min_qty) AS bajo_minimo
FROM mtto.item i
JOIN mtto.familia f ON f.id = i.familia_id
JOIN mtto.stock s ON s.item_id = i.id;

CREATE VIEW mtto.v_entradas_pendientes AS
SELECT
  m.id AS movimiento_id,
  m.item_id,
  i.nombre AS item,
  m.cantidad,
  m.pendiente_restante,
  m.proveedor_id,
  p.nombre AS proveedor,
  m.documento,
  m.ocurrido_at
FROM mtto.movimiento m
JOIN mtto.item i ON i.id = m.item_id
LEFT JOIN mtto.proveedor p ON p.id = m.proveedor_id
WHERE m.tipo = 'ENTRADA' AND m.costo_centavos IS NULL;
`;

const COMMENTS: [string, string][] = [
  [
    'COLUMN mtto.rol_capacidad.capacidad',
    'Capacidad otorgada: ordenes.gestionar (abrir, cerrar, cancelar, corregir órdenes), costos.atribuir (agregar y corregir costos, incluidas refacciones), unidades.administrar (registrar y editar unidades), inventario.catalogo (registrar y editar refacciones), inventario.entradas (registrar entradas, completar su costo y dar salidas por ajuste).',
  ],
  [
    'TABLE mtto.movimiento',
    'Movimiento de inventario: entrada, consumo en una orden o ajuste. Historial inmutable: no se borra ni se cambia; lo único que se completa después es un costo que estaba pendiente.',
  ],
  [
    'COLUMN mtto.movimiento.costo_centavos',
    'Costo total del movimiento en centavos MXN sin IVA. En consumos y ajustes queda congelado al promedio ponderado del momento. NULL = pendiente, nunca cero; se completa una sola vez.',
  ],
  [
    'COLUMN mtto.movimiento.documento',
    'Factura o remisión de la entrada, si se conoce. Solo en entradas.',
  ],
  [
    'COLUMN mtto.movimiento.pendiente_restante',
    'Solo en entradas sin costo: unidades de esta entrada que siguen en existencia sin costo. Las salidas toman primero las unidades con costo y luego las de las entradas pendientes más antiguas. NULL si la entrada tiene costo.',
  ],
  [
    'COLUMN mtto.movimiento.entrada_id',
    'En salidas de unidades sin costo: la entrada pendiente de la que salieron (mtto.movimiento). Al completar el costo de esa entrada se completa el de esta salida.',
  ],
  [
    'COLUMN mtto.movimiento.revierte_id',
    'Ajuste que devuelve al inventario una salida anulada: el movimiento que revierte (mtto.movimiento).',
  ],
  [
    'COLUMN mtto.movimiento.creado_por_nombre',
    'Nombre visible del usuario que registró el movimiento.',
  ],
  [
    'COLUMN mtto.movimiento.costo_completado_at',
    'Momento en que se completó un costo que estaba pendiente.',
  ],
  [
    'COLUMN mtto.movimiento.costo_completado_por',
    'Usuario que completó el costo pendiente (id de auth.users, sin llave foránea).',
  ],
  [
    'COLUMN mtto.movimiento.costo_completado_por_nombre',
    'Nombre visible del usuario que completó el costo pendiente.',
  ],
  [
    'COLUMN mtto.orden_costo.impuesto_centavos',
    'IVA en centavos MXN. NULL = impuesto desconocido, nunca cero. En refacciones es 0 cuando el monto se conoce: el inventario se valora sin IVA y el IVA se paga en la compra, no en el consumo.',
  ],
  [
    'VIEW mtto.v_existencias',
    'Existencia de cada refacción con su valor y costo promedio ponderado. Una fila por refacción, activa o no.',
  ],
  ['COLUMN mtto.v_existencias.item_id', 'Refacción (mtto.item).'],
  ['COLUMN mtto.v_existencias.nombre', 'Nombre de la refacción.'],
  ['COLUMN mtto.v_existencias.sku', 'Código o número de parte.'],
  ['COLUMN mtto.v_existencias.familia_id', 'Familia (mtto.familia).'],
  ['COLUMN mtto.v_existencias.familia', 'Nombre de la familia.'],
  [
    'COLUMN mtto.v_existencias.unidad_medida',
    'Unidad en que se cuenta (pieza, litro…).',
  ],
  ['COLUMN mtto.v_existencias.activo', 'Falso si la refacción ya no se usa.'],
  ['COLUMN mtto.v_existencias.cantidad', 'Existencia actual total.'],
  [
    'COLUMN mtto.v_existencias.cantidad_sin_costo',
    'Parte de la existencia que entró sin costo conocido (pendiente).',
  ],
  [
    'COLUMN mtto.v_existencias.valor_centavos',
    'Valor sin IVA, en centavos MXN, de la existencia con costo conocido.',
  ],
  [
    'COLUMN mtto.v_existencias.costo_promedio_centavos',
    'Costo promedio ponderado por unidad, sin IVA, en centavos MXN. NULL si no hay existencia con costo.',
  ],
  ['COLUMN mtto.v_existencias.min_qty', 'Existencia mínima; NULL = sin aviso.'],
  [
    'COLUMN mtto.v_existencias.bajo_minimo',
    'Verdadero si la existencia está en el mínimo o por debajo.',
  ],
  [
    'VIEW mtto.v_entradas_pendientes',
    'Entradas de inventario cuyo costo aún no se conoce, para completarlo.',
  ],
  [
    'COLUMN mtto.v_entradas_pendientes.movimiento_id',
    'Entrada (mtto.movimiento).',
  ],
  ['COLUMN mtto.v_entradas_pendientes.item_id', 'Refacción (mtto.item).'],
  ['COLUMN mtto.v_entradas_pendientes.item', 'Nombre de la refacción.'],
  ['COLUMN mtto.v_entradas_pendientes.cantidad', 'Cantidad que entró.'],
  [
    'COLUMN mtto.v_entradas_pendientes.pendiente_restante',
    'Unidades de la entrada que siguen en existencia; las demás ya salieron con costo pendiente.',
  ],
  [
    'COLUMN mtto.v_entradas_pendientes.proveedor_id',
    'Proveedor (mtto.proveedor).',
  ],
  ['COLUMN mtto.v_entradas_pendientes.proveedor', 'Nombre del proveedor.'],
  ['COLUMN mtto.v_entradas_pendientes.documento', 'Factura o remisión.'],
  [
    'COLUMN mtto.v_entradas_pendientes.ocurrido_at',
    'Momento en que entró físicamente.',
  ],
];

const literal = (t: string) => `'${t.replace(/'/g, "''")}'`;

export class CoreInventario1796342400003 implements MigrationInterface {
  name = 'CoreInventario1796342400003';

  async up(q: QueryRunner) {
    await q.query(UP);
    for (const [rol, capacidad] of ROL_CAPACIDAD_INVENTARIO)
      await q.query(
        'INSERT INTO mtto.rol_capacidad(rol, capacidad) VALUES ($1, $2)',
        [rol, capacidad],
      );
    for (const [target, text] of COMMENTS)
      await q.query(`COMMENT ON ${target} IS ${literal(text)}`);
    await q.query(
      `COMMENT ON FUNCTION mtto.movimiento_inmutable() IS ${literal(
        'Impide borrar o cambiar movimientos de inventario; solo permite completar un costo pendiente.',
      )}`,
    );
  }

  async down(q: QueryRunner) {
    const [{ used }] = (await q.query(
      'SELECT EXISTS (SELECT 1 FROM mtto.movimiento) AS used',
    )) as { used: boolean }[];
    if (used)
      throw new Error(
        'FORWARD_RECOVERY_REQUIRED: the core inventory already has movimientos.',
      );
    await q.query(`
      DROP VIEW mtto.v_entradas_pendientes;
      DROP VIEW mtto.v_existencias;
      DROP TRIGGER movimiento_inmutable ON mtto.movimiento;
      DROP FUNCTION mtto.movimiento_inmutable();
      DROP INDEX mtto.movimiento_por_entrada;
      DROP INDEX mtto.movimiento_entradas_pendientes;
      ALTER TABLE mtto.movimiento
        DROP CONSTRAINT movimiento_reversion_es_ajuste,
        DROP CONSTRAINT movimiento_entrada_solo_en_salidas,
        DROP CONSTRAINT movimiento_pendiente_restante,
        DROP CONSTRAINT movimiento_documento_solo_entrada,
        DROP COLUMN costo_completado_por_nombre,
        DROP COLUMN costo_completado_por,
        DROP COLUMN costo_completado_at,
        DROP COLUMN creado_por_nombre,
        DROP COLUMN revierte_id,
        DROP COLUMN entrada_id,
        DROP COLUMN pendiente_restante,
        DROP COLUMN documento;
      DELETE FROM mtto.rol_capacidad WHERE capacidad IN (${lista(CAPACIDADES_INVENTARIO)});
      ALTER TABLE mtto.rol_capacidad
        DROP CONSTRAINT rol_capacidad_capacidad_check,
        ADD CONSTRAINT rol_capacidad_capacidad_check CHECK (capacidad IN (${lista(CAPACIDADES_2A)}));`);
    await q.query(
      `COMMENT ON TABLE mtto.movimiento IS ${literal(
        'Movimiento de inventario: entrada, consumo en una orden o ajuste. Historial inmutable.',
      )}`,
    );
  }
}
