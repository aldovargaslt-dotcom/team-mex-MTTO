/**
 * Reportes (docs/features/reportes/SHAPE.md, EWO-073). Each report is one
 * documented SQL view in schema `mtto`: the app only picks columns, filters by
 * the user's sucursales and the chosen period and filters, and orders. No
 * business rule lives here; it lives in the view.
 */

export type TipoColumna =
  | 'texto'
  | 'entero'
  | 'decimal'
  | 'centavos'
  | 'horas'
  | 'fecha'
  | 'mes'
  | 'momento'
  | 'si_no';

export type Columna = { clave: string; etiqueta: string; tipo: TipoColumna };

export type Filtro = 'unidad' | 'tipo' | 'sistema' | 'refaccion';

/**
 * A chart over the report's own rows (slice 4a). Only reports that compare
 * amounts or hours have one; the value is always net or hours, never IVA.
 */
export type GraficaDef = {
  /** Column whose values are the bars (unidad, sistema, month). */
  categoria: string;
  /** Numeric column summed per bar. */
  valor: string;
  /** Column splitting each bar into fixed series, in this order. */
  serie?: { columna: string; valores: string[] };
  /** Column counting lines with a pending amount; never added to a bar. */
  pendientes?: string;
  /** 'valor': largest first, top 10 + "Otras"; 'categoria': in order (months). */
  orden: 'valor' | 'categoria';
};

export type Reporte = {
  clave: string;
  titulo: string;
  descripcion: string;
  vista: string;
  columnas: Columna[];
  /** Filter → column of the view it applies to. */
  filtros: Partial<Record<Filtro, string>>;
  /**
   * SQL expression (over alias `v`) giving the first day of the month a row
   * belongs to; null = the report has no period.
   */
  periodo: string | null;
  orden: string;
  /**
   * True for inventory: one warehouse, no sucursal, so the report is not
   * limited to the user's sucursales (same as the inventory screens).
   */
  sinSucursal?: boolean;
  grafica?: GraficaDef;
};

const col = (
  clave: string,
  etiqueta: string,
  tipo: TipoColumna = 'texto',
): Columna => ({
  clave,
  etiqueta,
  tipo,
});

const SUCURSAL = col('sucursal_id', 'Sucursal');

const COSTOS: Columna[] = [
  col('lineas', 'Líneas', 'entero'),
  col('neto_conocido_centavos', 'Neto conocido sin IVA', 'centavos'),
  col('impuesto_conocido_centavos', 'IVA conocido', 'centavos'),
  col('total_conocido_centavos', 'Total conocido', 'centavos'),
  col('lineas_monto_pendiente', 'Líneas con monto pendiente', 'entero'),
  col('lineas_impuesto_pendiente', 'Líneas con IVA pendiente', 'entero'),
];

export const REPORTES: Reporte[] = [
  {
    clave: 'costo-unidad',
    titulo: 'Costo por unidad y mes',
    descripcion:
      'Costo de mantenimiento de cada unidad por mes. Compare con el neto; las líneas pendientes se cuentan, no se suman como cero.',
    vista: 'v_costo_unidad_mes',
    columnas: [
      col('mes', 'Mes', 'mes'),
      col('numero_interno', 'Unidad'),
      SUCURSAL,
      ...COSTOS,
    ],
    filtros: { unidad: 'unidad_id' },
    periodo: 'v.mes',
    orden: 'v.mes, v.numero_interno',
    grafica: {
      categoria: 'numero_interno',
      valor: 'neto_conocido_centavos',
      pendientes: 'lineas_monto_pendiente',
      orden: 'valor',
    },
  },
  {
    clave: 'costo-sistema',
    titulo: 'Costo por sistema y mes',
    descripcion:
      'Costo de mantenimiento por sistema (frenos, motor…) y mes, con el sistema efectivo de cada línea.',
    vista: 'v_costo_sistema_mes',
    columnas: [
      col('mes', 'Mes', 'mes'),
      col('sistema', 'Sistema'),
      SUCURSAL,
      ...COSTOS,
    ],
    filtros: { sistema: 'sistema_id' },
    periodo: 'v.mes',
    orden: 'v.mes, v.neto_conocido_centavos DESC, v.sistema',
    grafica: {
      categoria: 'sistema',
      valor: 'neto_conocido_centavos',
      pendientes: 'lineas_monto_pendiente',
      orden: 'valor',
    },
  },
  {
    clave: 'costo-tipo',
    titulo: 'Preventivo contra correctivo',
    descripcion: 'Costo de mantenimiento preventivo y correctivo por mes.',
    vista: 'v_costo_tipo_orden_mes',
    columnas: [
      col('mes', 'Mes', 'mes'),
      col('tipo_orden', 'Tipo'),
      SUCURSAL,
      ...COSTOS,
    ],
    filtros: { tipo: 'tipo_orden' },
    periodo: 'v.mes',
    orden: 'v.mes, v.tipo_orden DESC',
    grafica: {
      categoria: 'mes',
      valor: 'neto_conocido_centavos',
      serie: { columna: 'tipo_orden', valores: ['PREVENTIVO', 'CORRECTIVO'] },
      pendientes: 'lineas_monto_pendiente',
      orden: 'categoria',
    },
  },
  {
    clave: 'costo-lineas',
    titulo: 'Detalle de costos',
    descripcion:
      'Cada línea de costo vigente con su unidad, orden, sistema y montos. Las pendientes no tienen monto.',
    vista: 'v_costo_linea',
    columnas: [
      col('reconocido_el', 'Fecha del costo', 'fecha'),
      col('folio', 'Orden', 'entero'),
      col('numero_interno', 'Unidad'),
      col('tipo_orden', 'Tipo'),
      col('sistema', 'Sistema'),
      col('tipo_costo', 'Clase de costo'),
      col('descripcion', 'Descripción'),
      col('neto_centavos', 'Neto sin IVA', 'centavos'),
      col('impuesto_centavos', 'IVA', 'centavos'),
      col('total_centavos', 'Total', 'centavos'),
      col('monto_pendiente', 'Monto pendiente', 'si_no'),
      col('impuesto_pendiente', 'IVA pendiente', 'si_no'),
    ],
    filtros: { unidad: 'unidad_id', tipo: 'tipo_orden', sistema: 'sistema_id' },
    periodo: 'v.mes',
    orden: 'v.reconocido_el, v.folio',
  },
  {
    clave: 'costos-pendientes',
    titulo: 'Costos pendientes',
    descripcion:
      'Líneas con monto o IVA pendiente, de cualquier fecha, para completarlas.',
    vista: 'v_costos_pendientes',
    columnas: [
      col('reconocido_el', 'Fecha del costo', 'fecha'),
      col('folio', 'Orden', 'entero'),
      col('numero_interno', 'Unidad'),
      col('sistema', 'Sistema'),
      col('tipo_costo', 'Clase de costo'),
      col('descripcion', 'Descripción'),
      col('neto_centavos', 'Neto sin IVA', 'centavos'),
      col('monto_pendiente', 'Falta el monto', 'si_no'),
      col('impuesto_pendiente', 'Falta el IVA', 'si_no'),
    ],
    filtros: { unidad: 'unidad_id' },
    periodo: null,
    orden: 'v.reconocido_el, v.folio',
  },
  {
    clave: 'ordenes-duracion',
    titulo: 'Órdenes y su duración',
    descripcion:
      'Órdenes no canceladas con su Duración de orden, por el mes en que abrieron. Las abiertas cuentan hasta ahora.',
    vista: 'v_orden_duracion',
    columnas: [
      col('folio', 'Orden', 'entero'),
      col('numero_interno', 'Unidad'),
      col('tipo_orden', 'Tipo'),
      col('sistema', 'Sistema'),
      col('estado', 'Estado'),
      col('retroactiva', 'Retroactiva', 'si_no'),
      col('detiene_unidad', 'Detiene la unidad', 'si_no'),
      col('abierta_at', 'Apertura', 'momento'),
      col('cerrada_at', 'Cierre', 'momento'),
      col('duracion_horas', 'Duración (horas)', 'horas'),
      col('en_curso', 'En curso', 'si_no'),
    ],
    filtros: { unidad: 'unidad_id', tipo: 'tipo_orden', sistema: 'sistema_id' },
    periodo: `(SELECT date_trunc('month', v.abierta_at AT TIME ZONE su.zona_horaria)::date
               FROM mtto.sucursal su WHERE su.id = v.sucursal_id)`,
    orden: 'v.abierta_at',
  },
  {
    clave: 'tiempo-fuera-servicio',
    titulo: 'Tiempo fuera de servicio',
    descripcion:
      'Horas por mes en que cada unidad estuvo fuera de servicio por mantenimiento. Las órdenes que se traslapan no se cuentan dos veces.',
    vista: 'v_tiempo_fuera_servicio_unidad_mes',
    columnas: [
      col('mes', 'Mes', 'mes'),
      col('numero_interno', 'Unidad'),
      SUCURSAL,
      col('horas_fuera_servicio', 'Horas fuera de servicio', 'horas'),
    ],
    filtros: { unidad: 'unidad_id' },
    periodo: 'v.mes',
    orden: 'v.mes, v.numero_interno',
    grafica: {
      categoria: 'numero_interno',
      valor: 'horas_fuera_servicio',
      orden: 'valor',
    },
  },
  {
    clave: 'movimientos-inventario',
    titulo: 'Movimientos de inventario',
    descripcion:
      'Cada entrada y salida de refacciones (kardex), con la orden y la unidad a la que fue. Un solo almacén: no se separa por sucursal.',
    vista: 'v_movimiento_inventario',
    columnas: [
      col('ocurrido_at', 'Fecha', 'momento'),
      col('refaccion', 'Refacción'),
      col('sku', 'Código'),
      col('tipo_movimiento', 'Movimiento'),
      col('cantidad', 'Cantidad', 'decimal'),
      col('unidad_medida', 'Unidad de medida'),
      col('costo_unitario_centavos', 'Costo unitario sin IVA', 'centavos'),
      col('valor_centavos', 'Valor sin IVA', 'centavos'),
      col('costo_pendiente', 'Costo pendiente', 'si_no'),
      col('folio', 'Orden', 'entero'),
      col('numero_interno', 'Unidad'),
      col('documento', 'Documento'),
      col('proveedor', 'Proveedor'),
      col('motivo', 'Motivo'),
      col('creado_por_nombre', 'Registró'),
      col('costo_completado_por_nombre', 'Completó el costo'),
    ],
    filtros: { refaccion: 'item_id', unidad: 'unidad_id' },
    periodo: 'v.mes',
    orden: 'v.ocurrido_at, v.movimiento_id',
    sinSucursal: true,
  },
];

export function reporte(clave: string): Reporte | undefined {
  return REPORTES.find((r) => r.clave === clave);
}

export type Fila = Record<string, string | number | boolean | null>;

export type Grafica = {
  categoria: Columna;
  valor: Columna;
  /** Series present in the rows, in the catalog's fixed order; [] = one series. */
  series: string[];
  barras: { categoria: string; valores: number[]; pendientes: number }[];
  /** How many categories were folded into the last bar, "Otras" (0 = none). */
  otras: number;
};

export const MAX_BARRAS = 10;

/**
 * The chart of a report, from the same rows as its table: sums the value per
 * category (months add up), keeps the 10 largest plus "Otras", and carries
 * how many lines are pending per bar. A pending line is counted, never added.
 * No chart for fewer than two bars.
 */
export function graficaDe(r: Reporte, filas: Fila[]): Grafica | null {
  const g = r.grafica;
  if (!g || filas.length === 0) return null;
  const columna = (clave: string) => r.columnas.find((c) => c.clave === clave)!;
  const series = g.serie
    ? g.serie.valores.filter((v) =>
        filas.some((f) => f[g.serie!.columna] === v),
      )
    : [];
  const ancho = Math.max(series.length, 1);
  const porCategoria = new Map<
    string,
    { valores: number[]; pendientes: number }
  >();
  for (const f of filas) {
    const categoria = f[g.categoria] === null ? '—' : String(f[g.categoria]);
    const barra = porCategoria.get(categoria) ?? {
      valores: Array<number>(ancho).fill(0),
      pendientes: 0,
    };
    const i = g.serie ? series.indexOf(String(f[g.serie.columna])) : 0;
    barra.valores[i] += Number(f[g.valor] ?? 0);
    if (g.pendientes) barra.pendientes += Number(f[g.pendientes] ?? 0);
    porCategoria.set(categoria, barra);
  }
  const total = (v: number[]) => v.reduce((a, b) => a + b, 0);
  let barras = [...porCategoria].map(([categoria, b]) => ({
    categoria,
    ...b,
  }));
  let otras = 0;
  if (g.orden === 'categoria')
    barras.sort((a, b) => a.categoria.localeCompare(b.categoria));
  else {
    barras.sort(
      (a, b) =>
        total(b.valores) - total(a.valores) ||
        a.categoria.localeCompare(b.categoria, 'es'),
    );
    if (barras.length > MAX_BARRAS + 1) {
      const resto = barras.slice(MAX_BARRAS);
      otras = resto.length;
      barras = [
        ...barras.slice(0, MAX_BARRAS),
        {
          categoria: 'Otras',
          valores: resto.reduce(
            (acc, b) => acc.map((v, i) => v + b.valores[i]),
            Array<number>(ancho).fill(0),
          ),
          pendientes: resto.reduce((a, b) => a + b.pendientes, 0),
        },
      ];
    }
  }
  // One bar compares nothing: the table and its total already say it.
  if (barras.length * ancho < 2) return null;
  return {
    categoria: columna(g.categoria),
    valor: columna(g.valor),
    series,
    barras,
    otras,
  };
}

/** The SELECT expression for a column, as text the client can trust. */
export function seleccion(c: Columna): string {
  const v = `v.${c.clave}`;
  switch (c.tipo) {
    case 'si_no':
      return `${v} AS ${c.clave}`;
    case 'momento':
      return `to_char(${v} AT TIME ZONE 'America/Mexico_City', 'YYYY-MM-DD HH24:MI') AS ${c.clave}`;
    case 'mes':
      return `to_char(${v}, 'YYYY-MM') AS ${c.clave}`;
    default:
      return `${v}::text AS ${c.clave}`;
  }
}

/** Database text → JSON value: numbers for amounts and counts, text otherwise. */
export function valor(
  c: Columna,
  v: unknown,
): string | number | boolean | null {
  if (v === null || v === undefined) return null;
  if (
    c.tipo === 'entero' ||
    c.tipo === 'decimal' ||
    c.tipo === 'centavos' ||
    c.tipo === 'horas'
  )
    return Number(v);
  if (c.tipo === 'si_no') return v === true || v === 't' || v === 'true';
  return typeof v === 'string' ? v : JSON.stringify(v);
}

function celda(c: Columna, v: string | number | boolean | null): string {
  if (v === null) return '';
  switch (c.tipo) {
    case 'centavos':
      return ((v as number) / 100).toFixed(2);
    case 'horas':
      return (v as number).toFixed(2);
    case 'si_no':
      return v ? 'Sí' : 'No';
    default:
      return String(v);
  }
}

function escapar(texto: string): string {
  return /[",\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

/**
 * CSV for a spreadsheet: UTF-8 with BOM (so Excel reads accents), comma
 * separated, amounts in pesos with two decimals. A pending amount is an empty
 * cell, never 0; its "pendiente" column says so.
 */
export function aCsv(
  columnas: Columna[],
  filas: Record<string, string | number | boolean | null>[],
): string {
  const etiqueta = (c: Columna) =>
    c.tipo === 'centavos' ? `${c.etiqueta} (MXN)` : c.etiqueta;
  const lineas = [columnas.map((c) => escapar(etiqueta(c))).join(',')];
  for (const f of filas)
    lineas.push(columnas.map((c) => escapar(celda(c, f[c.clave]))).join(','));
  return `\uFEFF${lineas.join('\r\n')}\r\n`;
}
