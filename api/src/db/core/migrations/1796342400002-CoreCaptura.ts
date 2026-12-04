import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * EWO-071 (slice 2a). Capture of órdenes and servicios externos: capability
 * permissions per role, an append-only orden log, versioned cost lines that are
 * annulled instead of deleted. Additive; legacy tables are not touched.
 */

export const CAPACIDADES = [
  'ordenes.gestionar',
  'costos.atribuir',
  'unidades.administrar',
] as const;
export type Capacidad = (typeof CAPACIDADES)[number];

export const ROL_CAPACIDAD_SEED: [string, Capacidad][] = [
  ['SUPERVISOR', 'ordenes.gestionar'],
  ['SUPERVISOR', 'costos.atribuir'],
  ['ADMIN_DIRECTIVO', 'ordenes.gestionar'],
  ['ADMIN_DIRECTIVO', 'costos.atribuir'],
  ['ADMIN_DIRECTIVO', 'unidades.administrar'],
];

const lista = (xs: readonly string[]) => xs.map((x) => `'${x}'`).join(', ');

const UP = `
CREATE TABLE mtto.rol_capacidad (
  rol text NOT NULL CHECK (rol IN ('SUPERVISOR', 'ADMIN_DIRECTIVO', 'LOGISTICA', 'MECANICO')),
  capacidad text NOT NULL CHECK (capacidad IN (${lista(CAPACIDADES)})),
  PRIMARY KEY (rol, capacidad)
);

CREATE TABLE mtto.orden_evento (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  orden_id uuid NOT NULL REFERENCES mtto.orden(id),
  evento text NOT NULL CHECK (evento IN
    ('ABIERTA', 'REGISTRADA_RETROACTIVA', 'CERRADA', 'CANCELADA', 'CORREGIDA')),
  detalle text,
  hecho_por uuid,
  hecho_por_nombre text NOT NULL,
  hecho_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orden_evento_orden ON mtto.orden_evento (orden_id, hecho_at);

ALTER TABLE mtto.orden_costo
  ADD COLUMN version integer NOT NULL DEFAULT 1 CHECK (version >= 1),
  ADD COLUMN anulada_at timestamptz,
  ADD COLUMN anulada_por uuid,
  ADD COLUMN motivo_anulacion text,
  ADD CONSTRAINT orden_costo_anulacion_con_motivo CHECK (
    anulada_at IS NULL
    OR (motivo_anulacion IS NOT NULL AND btrim(motivo_anulacion) <> ''));

CREATE TABLE mtto.orden_costo_version (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  orden_costo_id uuid NOT NULL REFERENCES mtto.orden_costo(id),
  version integer NOT NULL CHECK (version >= 1),
  sistema_id text REFERENCES mtto.sistema(id),
  proveedor_id uuid REFERENCES mtto.proveedor(id),
  concepto text,
  cantidad numeric(12,3),
  neto_centavos bigint,
  impuesto_centavos bigint,
  reconocido_el date NOT NULL,
  motivo text,
  hecho_por uuid,
  hecho_por_nombre text NOT NULL,
  hecho_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (orden_costo_id, version),
  CONSTRAINT orden_costo_version_correccion_con_motivo
    CHECK (version = 1 OR (motivo IS NOT NULL AND btrim(motivo) <> ''))
);
`;

const vistaCostoLinea = (filtroAnuladas: boolean) => `
CREATE OR REPLACE VIEW mtto.v_costo_linea AS
SELECT
  c.id AS orden_costo_id,
  c.orden_id,
  o.folio,
  o.unidad_id,
  u.numero_interno,
  u.sucursal_id,
  u.tipo_unidad_id,
  o.tipo AS tipo_orden,
  coalesce(c.sistema_id, o.sistema_id) AS sistema_id,
  s.nombre AS sistema,
  c.tipo AS tipo_costo,
  coalesce(c.concepto, i.nombre) AS descripcion,
  c.proveedor_id,
  c.reconocido_el,
  date_trunc('month', c.reconocido_el)::date AS mes,
  c.neto_centavos,
  c.impuesto_centavos,
  c.total_centavos,
  (c.neto_centavos IS NULL) AS monto_pendiente,
  (c.impuesto_centavos IS NULL) AS impuesto_pendiente
FROM mtto.orden_costo c
JOIN mtto.orden o ON o.id = c.orden_id
JOIN mtto.unidad u ON u.id = o.unidad_id
JOIN mtto.sistema s ON s.id = coalesce(c.sistema_id, o.sistema_id)
LEFT JOIN mtto.item i ON i.id = c.item_id
WHERE o.estado <> 'CANCELADA'${filtroAnuladas ? ' AND c.anulada_at IS NULL' : ''};
`;

const COMMENTS: [string, string][] = [
  [
    'TABLE mtto.rol_capacidad',
    'Qué puede hacer cada rol en el núcleo. Otorgar una capacidad a otro rol (por ejemplo costos.atribuir a MECANICO) es agregar una fila.',
  ],
  [
    'COLUMN mtto.rol_capacidad.rol',
    'Rol de la aplicación (SUPERVISOR, ADMIN_DIRECTIVO, LOGISTICA, MECANICO).',
  ],
  [
    'COLUMN mtto.rol_capacidad.capacidad',
    'Capacidad otorgada: ordenes.gestionar (abrir, cerrar, cancelar, corregir órdenes), costos.atribuir (agregar y corregir costos), unidades.administrar (registrar y editar unidades).',
  ],
  [
    'TABLE mtto.orden_evento',
    'Bitácora de cada orden: quién la abrió, cerró, canceló o corrigió y cuándo. Solo se agregan filas.',
  ],
  ['COLUMN mtto.orden_evento.id', 'Consecutivo del evento.'],
  ['COLUMN mtto.orden_evento.orden_id', 'Orden del evento (mtto.orden).'],
  [
    'COLUMN mtto.orden_evento.evento',
    'ABIERTA, REGISTRADA_RETROACTIVA, CERRADA, CANCELADA o CORREGIDA.',
  ],
  [
    'COLUMN mtto.orden_evento.detalle',
    'Qué cambió o por qué (motivo de cancelación, campos corregidos).',
  ],
  [
    'COLUMN mtto.orden_evento.hecho_por',
    'Usuario que lo hizo (id de auth.users, sin llave foránea).',
  ],
  [
    'COLUMN mtto.orden_evento.hecho_por_nombre',
    'Nombre visible del usuario al momento del evento.',
  ],
  ['COLUMN mtto.orden_evento.hecho_at', 'Momento del evento.'],
  [
    'COLUMN mtto.orden_costo.version',
    'Versión vigente de la línea; sube con cada corrección. Las versiones anteriores están en mtto.orden_costo_version.',
  ],
  [
    'COLUMN mtto.orden_costo.anulada_at',
    'Momento en que la línea se anuló. Las líneas anuladas no cuentan en reportes y nunca se borran.',
  ],
  [
    'COLUMN mtto.orden_costo.anulada_por',
    'Usuario que anuló la línea (id de auth.users, sin llave foránea).',
  ],
  [
    'COLUMN mtto.orden_costo.motivo_anulacion',
    'Por qué se anuló la línea. Obligatorio al anular.',
  ],
  [
    'TABLE mtto.orden_costo_version',
    'Historial de cada línea de costo: una fila por versión, con quién, cuándo y por qué. La versión 1 es la captura original.',
  ],
  [
    'COLUMN mtto.orden_costo_version.id',
    'Consecutivo del registro de historial.',
  ],
  [
    'COLUMN mtto.orden_costo_version.orden_costo_id',
    'Línea de costo (mtto.orden_costo).',
  ],
  ['COLUMN mtto.orden_costo_version.version', 'Número de versión de la línea.'],
  [
    'COLUMN mtto.orden_costo_version.sistema_id',
    'Sistema de la línea en esa versión; NULL = el de la orden.',
  ],
  ['COLUMN mtto.orden_costo_version.proveedor_id', 'Proveedor en esa versión.'],
  [
    'COLUMN mtto.orden_costo_version.concepto',
    'Concepto del servicio en esa versión.',
  ],
  [
    'COLUMN mtto.orden_costo_version.cantidad',
    'Cantidad de refacción en esa versión.',
  ],
  [
    'COLUMN mtto.orden_costo_version.neto_centavos',
    'Monto sin IVA en centavos MXN en esa versión; NULL = pendiente.',
  ],
  [
    'COLUMN mtto.orden_costo_version.impuesto_centavos',
    'IVA en centavos MXN en esa versión; NULL = desconocido.',
  ],
  [
    'COLUMN mtto.orden_costo_version.reconocido_el',
    'Fecha en que contaba el costo en esa versión.',
  ],
  [
    'COLUMN mtto.orden_costo_version.motivo',
    'Por qué se corrigió. Obligatorio desde la versión 2.',
  ],
  [
    'COLUMN mtto.orden_costo_version.hecho_por',
    'Usuario que capturó o corrigió (id de auth.users, sin llave foránea).',
  ],
  [
    'COLUMN mtto.orden_costo_version.hecho_por_nombre',
    'Nombre visible del usuario al momento del cambio.',
  ],
  ['COLUMN mtto.orden_costo_version.hecho_at', 'Momento del cambio.'],
];

const literal = (t: string) => `'${t.replace(/'/g, "''")}'`;

export class CoreCaptura1796342400002 implements MigrationInterface {
  name = 'CoreCaptura1796342400002';

  async up(q: QueryRunner) {
    await q.query(UP);
    for (const [rol, capacidad] of ROL_CAPACIDAD_SEED)
      await q.query(
        'INSERT INTO mtto.rol_capacidad(rol, capacidad) VALUES ($1, $2)',
        [rol, capacidad],
      );
    // Existing lines become version 1 in their history.
    await q.query(`
      INSERT INTO mtto.orden_costo_version(orden_costo_id, version, sistema_id,
        proveedor_id, concepto, cantidad, neto_centavos, impuesto_centavos,
        reconocido_el, hecho_por, hecho_por_nombre, hecho_at)
      SELECT id, 1, sistema_id, proveedor_id, concepto, cantidad, neto_centavos,
             impuesto_centavos, reconocido_el, creado_por, 'Captura previa', creado_at
      FROM mtto.orden_costo`);
    await q.query(vistaCostoLinea(true));
    for (const [target, text] of COMMENTS)
      await q.query(`COMMENT ON ${target} IS ${literal(text)}`);
    await q.query(
      `COMMENT ON VIEW mtto.v_costo_linea IS ${literal(
        'Cada línea de costo vigente (no anulada) con su unidad, orden, sistema efectivo y mes. Base de los demás reportes de costo. Excluye órdenes canceladas.',
      )}`,
    );
  }

  async down(q: QueryRunner) {
    const [{ used }] = (await q.query(
      `SELECT (EXISTS (SELECT 1 FROM mtto.orden_evento)
            OR EXISTS (SELECT 1 FROM mtto.orden_costo WHERE anulada_at IS NOT NULL OR version > 1)) AS used`,
    )) as { used: boolean }[];
    if (used)
      throw new Error(
        'FORWARD_RECOVERY_REQUIRED: órdenes or cost lines already carry history.',
      );
    await q.query(vistaCostoLinea(false));
    await q.query(
      `COMMENT ON VIEW mtto.v_costo_linea IS ${literal(
        'Cada línea de costo con su unidad, orden, sistema efectivo y mes. Base de los demás reportes de costo. Excluye órdenes canceladas.',
      )}`,
    );
    await q.query(`
      DROP TABLE mtto.orden_costo_version;
      DROP TABLE mtto.orden_evento;
      DROP TABLE mtto.rol_capacidad;
      ALTER TABLE mtto.orden_costo
        DROP CONSTRAINT orden_costo_anulacion_con_motivo,
        DROP COLUMN motivo_anulacion,
        DROP COLUMN anulada_por,
        DROP COLUMN anulada_at,
        DROP COLUMN version;`);
  }
}
