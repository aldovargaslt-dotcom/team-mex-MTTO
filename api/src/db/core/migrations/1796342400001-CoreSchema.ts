import { MigrationInterface, QueryRunner } from 'typeorm';
import { SISTEMAS, SUCURSALES, TIPOS_UNIDAD } from '../core-catalog-seed';

/**
 * EWO-070 / ADR-031. Creates the `mtto` core schema: tables with real foreign
 * keys, typed columns, Spanish comments, seeded catalogs and the report views.
 * It only adds a schema; no legacy table is read or changed.
 */

const TABLES = `
CREATE SCHEMA mtto;

CREATE TABLE mtto.sucursal (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9-]+$'),
  nombre text NOT NULL UNIQUE,
  zona_horaria text NOT NULL DEFAULT 'America/Mexico_City',
  activa boolean NOT NULL DEFAULT true
);

CREATE TABLE mtto.tipo_unidad (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9-]+$'),
  nombre text NOT NULL UNIQUE,
  activo boolean NOT NULL DEFAULT true
);

CREATE TABLE mtto.sistema (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9-]+$'),
  nombre text NOT NULL UNIQUE,
  posicion smallint NOT NULL DEFAULT 50,
  activo boolean NOT NULL DEFAULT true
);

CREATE TABLE mtto.unidad (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  numero_interno text NOT NULL CHECK (btrim(numero_interno) <> ''),
  placas text NOT NULL CHECK (btrim(placas) <> ''),
  tipo_unidad_id text NOT NULL REFERENCES mtto.tipo_unidad(id),
  sucursal_id text NOT NULL REFERENCES mtto.sucursal(id),
  activa boolean NOT NULL DEFAULT true,
  foto_url text,
  creado_por uuid,
  creado_at timestamptz NOT NULL DEFAULT now(),
  actualizado_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX unidad_placas_unique ON mtto.unidad (upper(placas));
CREATE UNIQUE INDEX unidad_numero_interno_unique
  ON mtto.unidad (sucursal_id, upper(numero_interno));

CREATE TABLE mtto.orden (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  folio bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  unidad_id uuid NOT NULL REFERENCES mtto.unidad(id),
  tipo text NOT NULL CHECK (tipo IN ('PREVENTIVO', 'CORRECTIVO')),
  sistema_id text NOT NULL REFERENCES mtto.sistema(id),
  estado text NOT NULL DEFAULT 'ABIERTA'
    CHECK (estado IN ('ABIERTA', 'CERRADA', 'CANCELADA')),
  descripcion text,
  km_apertura integer CHECK (km_apertura >= 0),
  abierta_at timestamptz NOT NULL,
  cerrada_at timestamptz,
  cancelada_at timestamptz,
  motivo_cancelacion text,
  retroactiva boolean NOT NULL DEFAULT false,
  detiene_unidad boolean NOT NULL DEFAULT true,
  creado_por uuid,
  creado_at timestamptz NOT NULL DEFAULT now(),
  actualizado_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orden_estado_fechas CHECK (
    (estado = 'ABIERTA' AND cerrada_at IS NULL AND cancelada_at IS NULL)
    OR (estado = 'CERRADA' AND cerrada_at IS NOT NULL AND cancelada_at IS NULL)
    OR (estado = 'CANCELADA' AND cancelada_at IS NOT NULL
        AND motivo_cancelacion IS NOT NULL AND btrim(motivo_cancelacion) <> '')
  ),
  CONSTRAINT orden_cierre_despues_de_apertura
    CHECK (cerrada_at IS NULL OR cerrada_at >= abierta_at),
  CONSTRAINT orden_retroactiva_no_abierta
    CHECK (NOT retroactiva OR estado <> 'ABIERTA')
);
CREATE INDEX orden_unidad_apertura ON mtto.orden (unidad_id, abierta_at DESC);
CREATE INDEX orden_abiertas ON mtto.orden (abierta_at) WHERE estado = 'ABIERTA';

CREATE TABLE mtto.proveedor (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL CHECK (btrim(nombre) <> ''),
  rfc text,
  activo boolean NOT NULL DEFAULT true,
  creado_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX proveedor_nombre_unique ON mtto.proveedor (upper(nombre));

CREATE TABLE mtto.familia (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL CHECK (btrim(nombre) <> '')
);
CREATE UNIQUE INDEX familia_nombre_unique ON mtto.familia (upper(nombre));

CREATE TABLE mtto.item (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL CHECK (btrim(nombre) <> ''),
  familia_id uuid NOT NULL REFERENCES mtto.familia(id),
  proveedor_id uuid REFERENCES mtto.proveedor(id),
  sku text UNIQUE,
  unidad_medida text NOT NULL DEFAULT 'pieza',
  min_qty numeric(12,3) CHECK (min_qty >= 0),
  activo boolean NOT NULL DEFAULT true,
  creado_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX item_nombre_unique ON mtto.item (upper(nombre));

CREATE TABLE mtto.stock (
  item_id uuid PRIMARY KEY REFERENCES mtto.item(id),
  cantidad numeric(12,3) NOT NULL DEFAULT 0 CHECK (cantidad >= 0),
  cantidad_sin_costo numeric(12,3) NOT NULL DEFAULT 0
    CHECK (cantidad_sin_costo >= 0 AND cantidad_sin_costo <= cantidad),
  valor_centavos bigint NOT NULL DEFAULT 0 CHECK (valor_centavos >= 0),
  actualizado_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE mtto.movimiento (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES mtto.item(id),
  tipo text NOT NULL CHECK (tipo IN ('ENTRADA', 'CONSUMO', 'AJUSTE')),
  cantidad numeric(12,3) NOT NULL,
  costo_centavos bigint CHECK (costo_centavos >= 0),
  proveedor_id uuid REFERENCES mtto.proveedor(id),
  motivo text,
  ocurrido_at timestamptz NOT NULL,
  creado_por uuid,
  creado_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, item_id),
  CONSTRAINT movimiento_signo CHECK (
    (tipo = 'ENTRADA' AND cantidad > 0)
    OR (tipo = 'CONSUMO' AND cantidad < 0)
    OR (tipo = 'AJUSTE' AND cantidad <> 0)
  ),
  CONSTRAINT movimiento_proveedor_solo_entrada
    CHECK (proveedor_id IS NULL OR tipo = 'ENTRADA'),
  CONSTRAINT movimiento_ajuste_con_motivo
    CHECK (tipo <> 'AJUSTE' OR (motivo IS NOT NULL AND btrim(motivo) <> ''))
);
CREATE INDEX movimiento_item_fecha ON mtto.movimiento (item_id, ocurrido_at DESC);

CREATE TABLE mtto.orden_costo (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  orden_id uuid NOT NULL REFERENCES mtto.orden(id),
  tipo text NOT NULL CHECK (tipo IN ('REFACCION', 'SERVICIO_EXTERNO')),
  sistema_id text REFERENCES mtto.sistema(id),
  item_id uuid REFERENCES mtto.item(id),
  movimiento_id uuid UNIQUE,
  cantidad numeric(12,3),
  proveedor_id uuid REFERENCES mtto.proveedor(id),
  concepto text,
  neto_centavos bigint CHECK (neto_centavos >= 0),
  impuesto_centavos bigint CHECK (impuesto_centavos >= 0),
  total_centavos bigint GENERATED ALWAYS AS (neto_centavos + impuesto_centavos) STORED,
  reconocido_el date NOT NULL,
  creado_por uuid,
  creado_at timestamptz NOT NULL DEFAULT now(),
  actualizado_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (movimiento_id, item_id) REFERENCES mtto.movimiento(id, item_id),
  CONSTRAINT orden_costo_forma CHECK (
    (tipo = 'REFACCION' AND item_id IS NOT NULL AND movimiento_id IS NOT NULL
      AND cantidad > 0 AND concepto IS NULL)
    OR (tipo = 'SERVICIO_EXTERNO' AND item_id IS NULL AND movimiento_id IS NULL
      AND cantidad IS NULL AND concepto IS NOT NULL AND btrim(concepto) <> '')
  ),
  CONSTRAINT orden_costo_impuesto_requiere_neto
    CHECK (impuesto_centavos IS NULL OR neto_centavos IS NOT NULL)
);
CREATE INDEX orden_costo_orden ON mtto.orden_costo (orden_id);
CREATE INDEX orden_costo_reconocido ON mtto.orden_costo (reconocido_el);
`;

const TABLE_COMMENTS: Record<string, string> = {
  schema:
    'Núcleo de mantenimiento (ADR-031): unidades, órdenes, costos e inventario con llaves foráneas reales. Los reportes estándar son las vistas v_*.',
  sucursal:
    'Sucursal (sede) a la que pertenece cada unidad. Catálogo sembrado.',
  tipo_unidad:
    'Tipo de unidad: familia operativa (Stock, Rutas, Camiones 3 y media). No es marca ni modelo. Catálogo sembrado.',
  sistema:
    'Sistema del vehículo al que se atribuye el trabajo y el costo (frenos, motor, llantas…). "Sin desglose" cuando no hay detalle. Catálogo sembrado.',
  unidad:
    'Unidad: vehículo de la flota. Se desactiva, nunca se borra, para conservar su historial.',
  orden:
    'Orden de mantenimiento: un trabajo sobre una unidad. Ancla del tiempo (Duración de orden) y del dinero (todo costo cuelga de una orden).',
  proveedor: 'Proveedor de refacciones o de servicios externos.',
  familia: 'Familia de refacciones del inventario.',
  item: 'Refacción del inventario (artículo). Se registra una sola vez.',
  stock:
    'Existencia actual de cada refacción. Costo promedio ponderado = valor_centavos / (cantidad - cantidad_sin_costo).',
  movimiento:
    'Movimiento de inventario: entrada, consumo en una orden o ajuste. Historial inmutable.',
  orden_costo:
    'Línea de costo de una orden: una refacción consumida o un servicio externo. Monto desconocido = pendiente (NULL), nunca cero.',
};

const COLUMN_COMMENTS: Record<string, Record<string, string>> = {
  sucursal: {
    id: 'Clave corta de la sucursal (por ejemplo monterrey). Coincide con los alcances de acceso de usuarios.',
    nombre: 'Nombre visible de la sucursal.',
    zona_horaria:
      'Zona horaria IANA con la que se cortan días y meses de esta sucursal.',
    activa: 'Falso si la sucursal ya no opera; sus registros se conservan.',
  },
  tipo_unidad: {
    id: 'Clave corta del tipo de unidad.',
    nombre: 'Nombre visible del tipo de unidad.',
    activo: 'Falso si el tipo ya no se usa para unidades nuevas.',
  },
  sistema: {
    id: 'Clave corta del sistema (por ejemplo frenos, sin-desglose).',
    nombre: 'Nombre visible del sistema.',
    posicion: 'Orden en que se muestra el sistema en listas y reportes.',
    activo: 'Falso si el sistema ya no se ofrece para órdenes nuevas.',
  },
  unidad: {
    id: 'Identificador interno de la unidad.',
    numero_interno:
      'Número interno o nombre con que el equipo conoce la unidad (por ejemplo FOTON). Único por sucursal.',
    placas: 'Placas del vehículo. Únicas en toda la flota.',
    tipo_unidad_id: 'Tipo de unidad (mtto.tipo_unidad).',
    sucursal_id: 'Sucursal a la que pertenece la unidad (mtto.sucursal).',
    activa: 'Falso si la unidad fue dada de baja; su historial se conserva.',
    foto_url: 'Dirección de la foto principal de la unidad, si tiene.',
    creado_por:
      'Usuario que registró la unidad (id de auth.users, sin llave foránea).',
    creado_at: 'Momento en que se registró la unidad.',
    actualizado_at: 'Último cambio a los datos de la unidad.',
  },
  orden: {
    id: 'Identificador interno de la orden.',
    folio: 'Folio consecutivo legible de la orden.',
    unidad_id: 'Unidad sobre la que se hizo el trabajo (mtto.unidad).',
    tipo: 'Tipo de mantenimiento: PREVENTIVO o CORRECTIVO.',
    sistema_id:
      'Sistema principal del trabajo (mtto.sistema); sin-desglose si no hay detalle.',
    estado:
      'ABIERTA, CERRADA o CANCELADA. Las canceladas no cuentan en reportes.',
    descripcion: 'Descripción del trabajo realizado o por realizar.',
    km_apertura: 'Kilometraje de la unidad al abrir la orden, si se conoce.',
    abierta_at: 'Momento de apertura. Inicio de la Duración de orden.',
    cerrada_at:
      'Momento de cierre. Fin de la Duración de orden. NULL mientras está abierta.',
    cancelada_at: 'Momento de cancelación, si se canceló.',
    motivo_cancelacion: 'Por qué se canceló la orden. Obligatorio al cancelar.',
    retroactiva:
      'Verdadero si la orden se registró después del trabajo (por ejemplo taller externo); nace cerrada con sus fechas reales.',
    detiene_unidad:
      'Verdadero si la unidad no está disponible mientras la orden está abierta; cuenta como Tiempo fuera de servicio. Pendiente de confirmar por el propietario.',
    creado_por:
      'Usuario que registró la orden (id de auth.users, sin llave foránea).',
    creado_at: 'Momento en que se registró la orden en el sistema.',
    actualizado_at: 'Último cambio a la orden.',
  },
  proveedor: {
    id: 'Identificador interno del proveedor.',
    nombre: 'Nombre o razón social del proveedor. Único.',
    rfc: 'RFC del proveedor, si se conoce.',
    activo: 'Falso si ya no se le compra.',
    creado_at: 'Momento en que se registró el proveedor.',
  },
  familia: {
    id: 'Identificador interno de la familia.',
    nombre: 'Nombre de la familia de refacciones. Único.',
  },
  item: {
    id: 'Identificador interno de la refacción.',
    nombre: 'Nombre de la refacción. Único.',
    familia_id: 'Familia de la refacción (mtto.familia).',
    proveedor_id:
      'Proveedor habitual de la refacción, si hay uno (mtto.proveedor).',
    sku: 'Código o número de parte, si existe. Único.',
    unidad_medida: 'Unidad en que se cuenta la existencia (pieza, litro…).',
    min_qty:
      'Existencia mínima; por debajo aparece en la lista de stock bajo. NULL = sin aviso.',
    activo: 'Falso si la refacción ya no se usa.',
    creado_at: 'Momento en que se registró la refacción.',
  },
  stock: {
    item_id: 'Refacción (mtto.item).',
    cantidad: 'Existencia actual total.',
    cantidad_sin_costo:
      'Parte de la existencia que entró sin costo conocido (pendiente).',
    valor_centavos:
      'Valor en centavos MXN, sin IVA, de la existencia con costo conocido.',
    actualizado_at: 'Último cambio de la existencia.',
  },
  movimiento: {
    id: 'Identificador interno del movimiento.',
    item_id: 'Refacción que se movió (mtto.item).',
    tipo: 'ENTRADA (suma existencia), CONSUMO (sale hacia una orden) o AJUSTE (corrección con motivo).',
    cantidad: 'Cantidad con signo: positiva en entradas, negativa en consumos.',
    costo_centavos:
      'Costo total del movimiento en centavos MXN sin IVA. En consumos queda congelado al momento. NULL = pendiente, nunca cero.',
    proveedor_id: 'Proveedor de la entrada (mtto.proveedor). Solo en entradas.',
    motivo: 'Motivo del ajuste. Obligatorio en ajustes.',
    ocurrido_at: 'Momento en que ocurrió físicamente el movimiento.',
    creado_por:
      'Usuario que registró el movimiento (id de auth.users, sin llave foránea).',
    creado_at: 'Momento en que se registró el movimiento.',
  },
  orden_costo: {
    id: 'Identificador interno de la línea de costo.',
    orden_id: 'Orden a la que se atribuye el costo (mtto.orden).',
    tipo: 'REFACCION (consumo de inventario) o SERVICIO_EXTERNO (trabajo contratado).',
    sistema_id:
      'Sistema de esta línea si difiere del de la orden; NULL = el de la orden.',
    item_id: 'Refacción consumida (mtto.item). Solo en líneas de refacción.',
    movimiento_id:
      'Movimiento de consumo de inventario que respalda la línea (mtto.movimiento). Solo en refacciones.',
    cantidad: 'Cantidad de refacción consumida. Solo en refacciones.',
    proveedor_id:
      'Proveedor del servicio externo o de la refacción (mtto.proveedor).',
    concepto:
      'Descripción del servicio externo. Solo en servicios externos. Las refacciones incluidas en la factura del servicio se cuentan aquí, una sola vez.',
    neto_centavos:
      'Monto sin IVA en centavos MXN. NULL = monto pendiente, nunca cero.',
    impuesto_centavos:
      'IVA en centavos MXN. NULL = impuesto desconocido, nunca cero.',
    total_centavos:
      'Neto más impuesto. Calculado; NULL si alguno de los dos falta.',
    reconocido_el:
      'Fecha en que el costo cuenta para reportes: día del consumo, o día en que concluyó el servicio externo.',
    creado_por:
      'Usuario que atribuyó el costo (id de auth.users, sin llave foránea).',
    creado_at: 'Momento en que se registró la línea.',
    actualizado_at: 'Último cambio a la línea.',
  },
};

/** Shared aggregate columns for the cost views. */
const COST_AGGREGATES = `
  count(*)::int AS lineas,
  coalesce(sum(neto_centavos), 0)::bigint AS neto_conocido_centavos,
  coalesce(sum(impuesto_centavos), 0)::bigint AS impuesto_conocido_centavos,
  coalesce(sum(total_centavos), 0)::bigint AS total_conocido_centavos,
  count(*) FILTER (WHERE monto_pendiente)::int AS lineas_monto_pendiente,
  count(*) FILTER (WHERE impuesto_pendiente)::int AS lineas_impuesto_pendiente`;

const COST_AGGREGATE_COMMENTS: Record<string, string> = {
  mes: 'Primer día del mes calendario en que se reconoce el costo.',
  lineas: 'Número de líneas de costo.',
  neto_conocido_centavos:
    'Suma sin IVA, en centavos MXN, de las líneas con monto conocido. Las pendientes no se suman como cero: se cuentan en lineas_monto_pendiente.',
  impuesto_conocido_centavos: 'Suma de IVA conocido, en centavos MXN.',
  total_conocido_centavos:
    'Suma de neto más IVA de las líneas con ambos conocidos, en centavos MXN.',
  lineas_monto_pendiente:
    'Líneas cuyo monto aún no se conoce. Si es mayor que cero, el costo real es mayor que el conocido.',
  lineas_impuesto_pendiente: 'Líneas cuyo IVA aún no se conoce.',
};

const VIEWS = `
CREATE VIEW mtto.v_costo_linea AS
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
WHERE o.estado <> 'CANCELADA';

CREATE VIEW mtto.v_costo_unidad_mes AS
SELECT unidad_id, numero_interno, sucursal_id, mes, ${COST_AGGREGATES}
FROM mtto.v_costo_linea
GROUP BY unidad_id, numero_interno, sucursal_id, mes;

CREATE VIEW mtto.v_costo_sistema_mes AS
SELECT sistema_id, sistema, mes, ${COST_AGGREGATES}
FROM mtto.v_costo_linea
GROUP BY sistema_id, sistema, mes;

CREATE VIEW mtto.v_costo_tipo_orden_mes AS
SELECT tipo_orden, mes, ${COST_AGGREGATES}
FROM mtto.v_costo_linea
GROUP BY tipo_orden, mes;

CREATE VIEW mtto.v_costos_pendientes AS
SELECT orden_costo_id, orden_id, folio, unidad_id, numero_interno, sistema,
       tipo_costo, descripcion, reconocido_el, neto_centavos,
       monto_pendiente, impuesto_pendiente
FROM mtto.v_costo_linea
WHERE monto_pendiente OR impuesto_pendiente;

CREATE VIEW mtto.v_orden_duracion AS
SELECT
  o.id AS orden_id,
  o.folio,
  o.unidad_id,
  u.numero_interno,
  u.sucursal_id,
  o.tipo AS tipo_orden,
  o.sistema_id,
  s.nombre AS sistema,
  o.estado,
  o.retroactiva,
  o.detiene_unidad,
  o.abierta_at,
  o.cerrada_at,
  (o.estado = 'ABIERTA') AS en_curso,
  round((extract(epoch FROM coalesce(o.cerrada_at, now()) - o.abierta_at) / 3600)::numeric, 2)
    AS duracion_horas
FROM mtto.orden o
JOIN mtto.unidad u ON u.id = o.unidad_id
JOIN mtto.sistema s ON s.id = o.sistema_id
WHERE o.estado <> 'CANCELADA';

CREATE VIEW mtto.v_tiempo_fuera_servicio_unidad_mes AS
WITH por_unidad AS (
  SELECT o.unidad_id,
         range_agg(tstzrange(o.abierta_at, coalesce(o.cerrada_at, now()), '[)')) AS periodos
  FROM mtto.orden o
  WHERE o.detiene_unidad AND o.estado <> 'CANCELADA'
  GROUP BY o.unidad_id
), meses AS (
  SELECT p.unidad_id, u.numero_interno, u.sucursal_id, p.periodos, m.mes,
         tstzmultirange(tstzrange(m.mes AT TIME ZONE su.zona_horaria,
                                  (m.mes + interval '1 month') AT TIME ZONE su.zona_horaria,
                                  '[)')) AS rango_mes
  FROM por_unidad p
  JOIN mtto.unidad u ON u.id = p.unidad_id
  JOIN mtto.sucursal su ON su.id = u.sucursal_id
  CROSS JOIN LATERAL generate_series(
    date_trunc('month', lower(p.periodos) AT TIME ZONE su.zona_horaria),
    date_trunc('month', upper(p.periodos) AT TIME ZONE su.zona_horaria),
    interval '1 month') AS m(mes)
)
SELECT unidad_id, numero_interno, sucursal_id, mes::date AS mes,
       round(coalesce((
         SELECT sum(extract(epoch FROM upper(r) - lower(r)))
         FROM unnest(periodos * rango_mes) AS r
       ), 0)::numeric / 3600, 2) AS horas_fuera_servicio
FROM meses;
`;

const VIEW_COMMENTS: Record<
  string,
  { view: string; columns: Record<string, string> }
> = {
  v_costo_linea: {
    view: 'Cada línea de costo con su unidad, orden, sistema efectivo y mes. Base de los demás reportes de costo. Excluye órdenes canceladas.',
    columns: {
      orden_costo_id: 'Línea de costo (mtto.orden_costo).',
      orden_id: 'Orden de la línea.',
      folio: 'Folio de la orden.',
      unidad_id: 'Unidad a la que se atribuye el costo.',
      numero_interno: 'Número interno de la unidad.',
      sucursal_id: 'Sucursal de la unidad.',
      tipo_unidad_id: 'Tipo de la unidad.',
      tipo_orden: 'PREVENTIVO o CORRECTIVO.',
      sistema_id:
        'Sistema efectivo: el de la línea o, si no tiene, el de la orden.',
      sistema: 'Nombre del sistema efectivo.',
      tipo_costo: 'REFACCION o SERVICIO_EXTERNO.',
      descripcion: 'Concepto del servicio o nombre de la refacción.',
      proveedor_id: 'Proveedor de la línea, si hay.',
      reconocido_el: 'Fecha en que cuenta el costo.',
      mes: 'Primer día del mes de reconocido_el.',
      neto_centavos: 'Monto sin IVA en centavos MXN; NULL = pendiente.',
      impuesto_centavos: 'IVA en centavos MXN; NULL = desconocido.',
      total_centavos: 'Neto más IVA; NULL si alguno falta.',
      monto_pendiente: 'Verdadero si el monto aún no se conoce.',
      impuesto_pendiente: 'Verdadero si el IVA aún no se conoce.',
    },
  },
  v_costo_unidad_mes: {
    view: 'Costo de mantenimiento por unidad y mes. Compare con neto; IVA y total aparte; las líneas pendientes se cuentan, no se suman como cero.',
    columns: {
      unidad_id: 'Unidad.',
      numero_interno: 'Número interno de la unidad.',
      sucursal_id: 'Sucursal de la unidad.',
      ...COST_AGGREGATE_COMMENTS,
    },
  },
  v_costo_sistema_mes: {
    view: 'Costo de mantenimiento por sistema y mes, con el sistema efectivo de cada línea.',
    columns: {
      sistema_id: 'Sistema efectivo.',
      sistema: 'Nombre del sistema.',
      ...COST_AGGREGATE_COMMENTS,
    },
  },
  v_costo_tipo_orden_mes: {
    view: 'Costo de mantenimiento preventivo contra correctivo por mes.',
    columns: {
      tipo_orden: 'PREVENTIVO o CORRECTIVO.',
      ...COST_AGGREGATE_COMMENTS,
    },
  },
  v_costos_pendientes: {
    view: 'Líneas de costo con monto o IVA pendiente, para completarlas.',
    columns: {
      orden_costo_id: 'Línea de costo pendiente.',
      orden_id: 'Orden de la línea.',
      folio: 'Folio de la orden.',
      unidad_id: 'Unidad.',
      numero_interno: 'Número interno de la unidad.',
      sistema: 'Sistema efectivo.',
      tipo_costo: 'REFACCION o SERVICIO_EXTERNO.',
      descripcion: 'Concepto del servicio o nombre de la refacción.',
      reconocido_el: 'Fecha en que cuenta el costo.',
      neto_centavos: 'Monto sin IVA si ya se conoce.',
      monto_pendiente: 'Verdadero si falta el monto.',
      impuesto_pendiente: 'Verdadero si falta el IVA.',
    },
  },
  v_orden_duracion: {
    view: 'Órdenes no canceladas con su Duración de orden (apertura a cierre; las abiertas, hasta ahora).',
    columns: {
      orden_id: 'Orden.',
      folio: 'Folio de la orden.',
      unidad_id: 'Unidad.',
      numero_interno: 'Número interno de la unidad.',
      sucursal_id: 'Sucursal de la unidad.',
      tipo_orden: 'PREVENTIVO o CORRECTIVO.',
      sistema_id: 'Sistema principal de la orden.',
      sistema: 'Nombre del sistema.',
      estado: 'ABIERTA o CERRADA.',
      retroactiva: 'Verdadero si se registró después del trabajo.',
      detiene_unidad:
        'Verdadero si la orden cuenta como Tiempo fuera de servicio.',
      abierta_at: 'Apertura.',
      cerrada_at: 'Cierre; NULL si sigue abierta.',
      en_curso: 'Verdadero si la orden sigue abierta y su duración crece.',
      duracion_horas:
        'Horas entre apertura y cierre (o ahora, si sigue abierta).',
    },
  },
  v_tiempo_fuera_servicio_unidad_mes: {
    view: 'Tiempo fuera de servicio por unidad y mes: unión de los periodos de órdenes que detienen la unidad (las que se traslapan no se cuentan dos veces), cortada por mes en la zona horaria de la sucursal.',
    columns: {
      unidad_id: 'Unidad.',
      numero_interno: 'Número interno de la unidad.',
      sucursal_id: 'Sucursal de la unidad.',
      mes: 'Primer día del mes.',
      horas_fuera_servicio:
        'Horas del mes en que la unidad estuvo fuera de servicio por mantenimiento.',
    },
  },
};

function literal(text: string) {
  return `'${text.replace(/'/g, "''")}'`;
}

export function coreSchemaComments(): string[] {
  const out = [`COMMENT ON SCHEMA mtto IS ${literal(TABLE_COMMENTS.schema)}`];
  for (const [table, comment] of Object.entries(TABLE_COMMENTS)) {
    if (table === 'schema') continue;
    out.push(`COMMENT ON TABLE mtto.${table} IS ${literal(comment)}`);
    for (const [column, text] of Object.entries(COLUMN_COMMENTS[table]))
      out.push(`COMMENT ON COLUMN mtto.${table}.${column} IS ${literal(text)}`);
  }
  for (const [view, { view: text, columns }] of Object.entries(VIEW_COMMENTS)) {
    out.push(`COMMENT ON VIEW mtto.${view} IS ${literal(text)}`);
    for (const [column, c] of Object.entries(columns))
      out.push(`COMMENT ON COLUMN mtto.${view}.${column} IS ${literal(c)}`);
  }
  return out;
}

export class CoreSchema1796342400001 implements MigrationInterface {
  name = 'CoreSchema1796342400001';

  async up(q: QueryRunner) {
    await q.query(TABLES);
    for (const s of SUCURSALES)
      await q.query('INSERT INTO mtto.sucursal(id, nombre) VALUES ($1, $2)', [
        s.id,
        s.nombre,
      ]);
    for (const t of TIPOS_UNIDAD)
      await q.query(
        'INSERT INTO mtto.tipo_unidad(id, nombre) VALUES ($1, $2)',
        [t.id, t.nombre],
      );
    for (const s of SISTEMAS)
      await q.query(
        'INSERT INTO mtto.sistema(id, nombre, posicion) VALUES ($1, $2, $3)',
        [s.id, s.nombre, s.posicion],
      );
    await q.query(VIEWS);
    for (const statement of coreSchemaComments()) await q.query(statement);
  }

  async down(q: QueryRunner) {
    const [{ used }] = (await q.query(
      `SELECT (EXISTS (SELECT 1 FROM mtto.unidad)
            OR EXISTS (SELECT 1 FROM mtto.item)
            OR EXISTS (SELECT 1 FROM mtto.proveedor)
            OR EXISTS (SELECT 1 FROM mtto.familia)) AS used`,
    )) as { used: boolean }[];
    if (used)
      throw new Error(
        'FORWARD_RECOVERY_REQUIRED: the core schema already holds data.',
      );
    await q.query('DROP SCHEMA mtto CASCADE');
  }
}
