import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * EWO-073 (slice 3). Every report view carries `sucursal_id`, so the app can
 * limit each report to the user's sucursales and an analyst can filter by it in
 * SQL. The three views without it are recreated with `sucursal_id` as their
 * last column (no other view depends on them); cost per sistema and per tipo
 * are now also split by sucursal. Down recreates them as they were.
 */

const AGREGADOS = `
  count(*)::int AS lineas,
  coalesce(sum(neto_centavos), 0)::bigint AS neto_conocido_centavos,
  coalesce(sum(impuesto_centavos), 0)::bigint AS impuesto_conocido_centavos,
  coalesce(sum(total_centavos), 0)::bigint AS total_conocido_centavos,
  count(*) FILTER (WHERE monto_pendiente)::int AS lineas_monto_pendiente,
  count(*) FILTER (WHERE impuesto_pendiente)::int AS lineas_impuesto_pendiente`;

const vistas = (conSucursal: boolean) => {
  const col = conSucursal ? ', sucursal_id' : '';
  return `
CREATE VIEW mtto.v_costo_sistema_mes AS
SELECT sistema_id, sistema, mes, ${AGREGADOS}${col}
FROM mtto.v_costo_linea
GROUP BY sistema_id, sistema, mes${col};

CREATE VIEW mtto.v_costo_tipo_orden_mes AS
SELECT tipo_orden, mes, ${AGREGADOS}${col}
FROM mtto.v_costo_linea
GROUP BY tipo_orden, mes${col};

CREATE VIEW mtto.v_costos_pendientes AS
SELECT orden_costo_id, orden_id, folio, unidad_id, numero_interno, sistema,
       tipo_costo, descripcion, reconocido_el, neto_centavos,
       monto_pendiente, impuesto_pendiente${col}
FROM mtto.v_costo_linea
WHERE monto_pendiente OR impuesto_pendiente;
`;
};

const AGREGADOS_COMENTARIOS: [string, string][] = [
  ['mes', 'Primer día del mes calendario en que se reconoce el costo.'],
  ['lineas', 'Número de líneas de costo.'],
  [
    'neto_conocido_centavos',
    'Suma sin IVA, en centavos MXN, de las líneas con monto conocido. Las pendientes no se suman como cero: se cuentan en lineas_monto_pendiente.',
  ],
  ['impuesto_conocido_centavos', 'Suma de IVA conocido, en centavos MXN.'],
  [
    'total_conocido_centavos',
    'Suma de neto más IVA de las líneas con ambos conocidos, en centavos MXN.',
  ],
  [
    'lineas_monto_pendiente',
    'Líneas cuyo monto aún no se conoce. Si es mayor que cero, el costo real es mayor que el conocido.',
  ],
  ['lineas_impuesto_pendiente', 'Líneas cuyo IVA aún no se conoce.'],
];

const comentarios = (conSucursal: boolean): [string, string][] => {
  const sufijo = conSucursal ? ' Una fila por sucursal.' : '';
  return [
    [
      'VIEW mtto.v_costo_sistema_mes',
      `Costo de mantenimiento por sistema y mes, con el sistema efectivo de cada línea.${sufijo}`,
    ],
    ['COLUMN mtto.v_costo_sistema_mes.sistema_id', 'Sistema efectivo.'],
    ['COLUMN mtto.v_costo_sistema_mes.sistema', 'Nombre del sistema.'],
    ...AGREGADOS_COMENTARIOS.map(
      ([c, t]) =>
        [`COLUMN mtto.v_costo_sistema_mes.${c}`, t] as [string, string],
    ),
    [
      'VIEW mtto.v_costo_tipo_orden_mes',
      `Costo de mantenimiento preventivo contra correctivo por mes.${sufijo}`,
    ],
    [
      'COLUMN mtto.v_costo_tipo_orden_mes.tipo_orden',
      'PREVENTIVO o CORRECTIVO.',
    ],
    ...AGREGADOS_COMENTARIOS.map(
      ([c, t]) =>
        [`COLUMN mtto.v_costo_tipo_orden_mes.${c}`, t] as [string, string],
    ),
    [
      'VIEW mtto.v_costos_pendientes',
      'Líneas de costo con monto o IVA pendiente, para completarlas.',
    ],
    [
      'COLUMN mtto.v_costos_pendientes.orden_costo_id',
      'Línea de costo pendiente.',
    ],
    ['COLUMN mtto.v_costos_pendientes.orden_id', 'Orden de la línea.'],
    ['COLUMN mtto.v_costos_pendientes.folio', 'Folio de la orden.'],
    ['COLUMN mtto.v_costos_pendientes.unidad_id', 'Unidad.'],
    [
      'COLUMN mtto.v_costos_pendientes.numero_interno',
      'Número interno de la unidad.',
    ],
    ['COLUMN mtto.v_costos_pendientes.sistema', 'Sistema efectivo.'],
    [
      'COLUMN mtto.v_costos_pendientes.tipo_costo',
      'REFACCION o SERVICIO_EXTERNO.',
    ],
    [
      'COLUMN mtto.v_costos_pendientes.descripcion',
      'Concepto del servicio o nombre de la refacción.',
    ],
    [
      'COLUMN mtto.v_costos_pendientes.reconocido_el',
      'Fecha en que cuenta el costo.',
    ],
    [
      'COLUMN mtto.v_costos_pendientes.neto_centavos',
      'Monto sin IVA si ya se conoce.',
    ],
    [
      'COLUMN mtto.v_costos_pendientes.monto_pendiente',
      'Verdadero si falta el monto.',
    ],
    [
      'COLUMN mtto.v_costos_pendientes.impuesto_pendiente',
      'Verdadero si falta el IVA.',
    ],
    ...(conSucursal
      ? ([
          [
            'COLUMN mtto.v_costo_sistema_mes.sucursal_id',
            'Sucursal de las unidades.',
          ],
          [
            'COLUMN mtto.v_costo_tipo_orden_mes.sucursal_id',
            'Sucursal de las unidades.',
          ],
          [
            'COLUMN mtto.v_costos_pendientes.sucursal_id',
            'Sucursal de la unidad.',
          ],
        ] as [string, string][])
      : []),
  ];
};

const literal = (t: string) => `'${t.replace(/'/g, "''")}'`;

async function recrear(q: QueryRunner, conSucursal: boolean) {
  await q.query(`
    DROP VIEW mtto.v_costos_pendientes;
    DROP VIEW mtto.v_costo_tipo_orden_mes;
    DROP VIEW mtto.v_costo_sistema_mes;`);
  await q.query(vistas(conSucursal));
  for (const [target, text] of comentarios(conSucursal))
    await q.query(`COMMENT ON ${target} IS ${literal(text)}`);
}

export class CoreReportes1796342400004 implements MigrationInterface {
  name = 'CoreReportes1796342400004';

  up(q: QueryRunner) {
    return recrear(q, true);
  }

  down(q: QueryRunner) {
    return recrear(q, false);
  }
}
