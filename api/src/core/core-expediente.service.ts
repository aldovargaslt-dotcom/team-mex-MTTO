import { BadRequestException, Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { TrustedActor } from '../auth/trusted-actor';
import { noEncontrada, sucursalesDe } from './core-scope';
import { CoreUnidadesService } from './core-unidades.service';
import { FiltrarOrdenesDto, PeriodoDto } from './core-unidades.dto';

/** Cost totals as the report views give them: known amounts plus pending counts. */
export type Costos = {
  lineas: number;
  netoConocidoCentavos: number;
  impuestoConocidoCentavos: number;
  totalConocidoCentavos: number;
  lineasMontoPendiente: number;
  lineasImpuestoPendiente: number;
};

const COSTOS = `
  count(*)::int AS lineas,
  coalesce(sum(neto_centavos), 0)::bigint AS neto,
  coalesce(sum(impuesto_centavos), 0)::bigint AS impuesto,
  coalesce(sum(total_centavos), 0)::bigint AS total,
  count(*) FILTER (WHERE monto_pendiente)::int AS pend,
  count(*) FILTER (WHERE impuesto_pendiente)::int AS iva_pend`;

type CostosFila = {
  lineas: number;
  neto: string;
  impuesto: string;
  total: string;
  pend: number;
  iva_pend: number;
};

function costos(f?: CostosFila): Costos {
  return {
    lineas: f?.lineas ?? 0,
    netoConocidoCentavos: Number(f?.neto ?? 0),
    impuestoConocidoCentavos: Number(f?.impuesto ?? 0),
    totalConocidoCentavos: Number(f?.total ?? 0),
    lineasMontoPendiente: f?.pend ?? 0,
    lineasImpuestoPendiente: f?.iva_pend ?? 0,
  };
}

const MAX_MESES = 36;

/**
 * Expediente de unidad and read-only Órdenes. Every number comes from the
 * documented views in schema `mtto` (docs/features/expediente/SHAPE.md).
 */
@Injectable()
export class CoreExpedienteService {
  constructor(
    private readonly db: DataSource,
    private readonly unidades: CoreUnidadesService,
  ) {}

  async expediente(actor: TrustedActor, unidadId: string, p: PeriodoDto) {
    const desde = `${p.desde}-01`;
    const hasta = `${p.hasta}-01`;
    const meses =
      (Number(p.hasta.slice(0, 4)) - Number(p.desde.slice(0, 4))) * 12 +
      Number(p.hasta.slice(5)) -
      Number(p.desde.slice(5)) +
      1;
    if (meses < 1 || meses > MAX_MESES)
      throw new BadRequestException({
        code: 'PERIODO_INVALIDO',
        message: `El periodo debe ir de un mes a otro igual o posterior, máximo ${MAX_MESES} meses.`,
      });
    const unidad = await this.unidades.obtener(actor, unidadId);
    const args = [unidadId, desde, hasta];
    // Órdenes belong to the month they opened in, in the sucursal's time zone.
    const ordenesEnPeriodo = `
      FROM mtto.v_orden_duracion d
      JOIN mtto.sucursal su ON su.id = d.sucursal_id
      WHERE d.unidad_id = $1
        AND date_trunc('month', d.abierta_at AT TIME ZONE su.zona_horaria)::date
            BETWEEN $2::date AND $3::date`;

    // Totals sum the monthly view itself, so they equal v_costo_unidad_mes.
    const [total] = await this.db.query<CostosFila[]>(
      `SELECT coalesce(sum(lineas), 0)::int AS lineas,
              coalesce(sum(neto_conocido_centavos), 0)::bigint AS neto,
              coalesce(sum(impuesto_conocido_centavos), 0)::bigint AS impuesto,
              coalesce(sum(total_conocido_centavos), 0)::bigint AS total,
              coalesce(sum(lineas_monto_pendiente), 0)::int AS pend,
              coalesce(sum(lineas_impuesto_pendiente), 0)::int AS iva_pend
       FROM mtto.v_costo_unidad_mes
       WHERE unidad_id = $1 AND mes BETWEEN $2::date AND $3::date`,
      args,
    );
    const porSistema = await this.db.query<
      (CostosFila & { id: string; nombre: string })[]
    >(
      `SELECT sistema_id AS id, sistema AS nombre, ${COSTOS}
       FROM mtto.v_costo_linea
       WHERE unidad_id = $1 AND mes BETWEEN $2::date AND $3::date
       GROUP BY sistema_id, sistema ORDER BY neto DESC, sistema`,
      args,
    );
    const porTipo = await this.db.query<(CostosFila & { tipo: string })[]>(
      `SELECT tipo_orden AS tipo, ${COSTOS}
       FROM mtto.v_costo_linea
       WHERE unidad_id = $1 AND mes BETWEEN $2::date AND $3::date
       GROUP BY tipo_orden ORDER BY tipo_orden DESC`,
      args,
    );
    const [ordenes] = await this.db.query<{ n: number; horas: string }[]>(
      `SELECT count(*)::int AS n, coalesce(sum(d.duracion_horas), 0) AS horas
       ${ordenesEnPeriodo}`,
      args,
    );
    const [fuera] = await this.db.query<{ horas: string }[]>(
      `SELECT coalesce(sum(horas_fuera_servicio), 0) AS horas
       FROM mtto.v_tiempo_fuera_servicio_unidad_mes
       WHERE unidad_id = $1 AND mes BETWEEN $2::date AND $3::date`,
      args,
    );
    const ordenesPorGrupo = await this.db.query<
      { grupo: string; clave: string; n: number }[]
    >(
      `SELECT 'sistema' AS grupo, d.sistema_id AS clave, count(*)::int AS n ${ordenesEnPeriodo}
       GROUP BY d.sistema_id
       UNION ALL
       SELECT 'tipo', d.tipo_orden, count(*)::int ${ordenesEnPeriodo}
       GROUP BY d.tipo_orden`,
      args,
    );
    const nOrdenes = (grupo: string, clave: string) =>
      ordenesPorGrupo.find((o) => o.grupo === grupo && o.clave === clave)?.n ??
      0;
    const timeline = await this.db.query<Record<string, unknown>[]>(
      `SELECT d.orden_id AS id, d.folio::int AS folio, d.tipo_orden AS tipo,
              d.sistema_id AS "sistemaId", d.sistema, d.estado, d.retroactiva,
              d.abierta_at AS "abiertaAt", d.cerrada_at AS "cerradaAt",
              d.en_curso AS "enCurso", d.duracion_horas::float AS "duracionHoras",
              coalesce(c.neto, 0)::bigint::text AS neto, coalesce(c.pend, 0)::int AS pend
       ${ordenesEnPeriodo.replace(
         'WHERE',
         `LEFT JOIN (SELECT orden_id, sum(neto_centavos) AS neto,
                       count(*) FILTER (WHERE monto_pendiente) AS pend
                     FROM mtto.v_costo_linea GROUP BY orden_id) c
                ON c.orden_id = d.orden_id
         WHERE`,
       )}
       ORDER BY d.abierta_at DESC`,
      args,
    );

    return {
      unidad,
      periodo: { desde: p.desde, hasta: p.hasta },
      costos: costos(total),
      ordenes: {
        cantidad: ordenes.n,
        duracionHoras: Number(ordenes.horas),
      },
      horasFueraServicio: Number(fuera.horas),
      porSistema: porSistema.map((s) => ({
        id: s.id,
        nombre: s.nombre,
        ordenes: nOrdenes('sistema', s.id),
        costos: costos(s),
      })),
      porTipo: ['PREVENTIVO', 'CORRECTIVO'].map((tipo) => ({
        tipo,
        ordenes: nOrdenes('tipo', tipo),
        costos: costos(porTipo.find((t) => t.tipo === tipo)),
      })),
      timeline: timeline.map(({ neto, pend, ...o }) => ({
        ...o,
        netoConocidoCentavos: Number(neto),
        lineasMontoPendiente: pend as number,
      })),
    };
  }

  listarOrdenes(actor: TrustedActor, f: FiltrarOrdenesDto) {
    const params: unknown[] = [sucursalesDe(actor)];
    const where = ['u.sucursal_id = ANY($1)'];
    const add = (col: string, v?: string) => {
      if (!v) return;
      params.push(v);
      where.push(`${col} = $${params.length}`);
    };
    add('o.unidad_id', f.unidad);
    add('o.tipo', f.tipo);
    add('o.sistema_id', f.sistema);
    add('o.estado', f.estado);
    return this.db.query(
      `SELECT o.id, o.folio::int AS folio, o.tipo, o.estado, o.retroactiva,
              o.sistema_id AS "sistemaId", s.nombre AS sistema,
              o.unidad_id AS "unidadId", u.numero_interno AS "numeroInterno",
              o.abierta_at AS "abiertaAt", o.cerrada_at AS "cerradaAt",
              d.duracion_horas::float AS "duracionHoras"
       FROM mtto.orden o
       JOIN mtto.unidad u ON u.id = o.unidad_id
       JOIN mtto.sistema s ON s.id = o.sistema_id
       LEFT JOIN mtto.v_orden_duracion d ON d.orden_id = o.id
       WHERE ${where.join(' AND ')}
       ORDER BY (o.estado = 'ABIERTA') DESC, o.abierta_at DESC
       LIMIT 500`,
      params,
    );
  }

  async orden(actor: TrustedActor, id: string) {
    const [orden] = await this.db.query<Record<string, unknown>[]>(
      `SELECT o.id, o.folio::int AS folio, o.tipo, o.estado, o.retroactiva,
              o.detiene_unidad AS "detieneUnidad", o.descripcion,
              o.km_apertura AS "kmApertura", o.motivo_cancelacion AS "motivoCancelacion",
              o.sistema_id AS "sistemaId", s.nombre AS sistema,
              o.unidad_id AS "unidadId", u.numero_interno AS "numeroInterno",
              u.placas, o.abierta_at AS "abiertaAt", o.cerrada_at AS "cerradaAt",
              o.cancelada_at AS "canceladaAt", d.duracion_horas::float AS "duracionHoras"
       FROM mtto.orden o
       JOIN mtto.unidad u ON u.id = o.unidad_id
       JOIN mtto.sistema s ON s.id = o.sistema_id
       LEFT JOIN mtto.v_orden_duracion d ON d.orden_id = o.id
       WHERE o.id = $1 AND u.sucursal_id = ANY($2)`,
      [id, sucursalesDe(actor)],
    );
    if (!orden) noEncontrada('La orden');
    const lineas = await this.db.query<Record<string, unknown>[]>(
      `SELECT c.id, c.tipo, coalesce(c.concepto, i.nombre) AS descripcion,
              c.item_id AS "itemId", i.unidad_medida AS "unidadMedida",
              c.cantidad::float AS cantidad, p.nombre AS proveedor,
              coalesce(c.sistema_id, o.sistema_id) AS "sistemaId", s.nombre AS sistema,
              c.reconocido_el::text AS "reconocidoEl",
              c.neto_centavos::text AS neto, c.impuesto_centavos::text AS impuesto,
              c.total_centavos::text AS total, c.version,
              (c.anulada_at IS NOT NULL) AS anulada,
              c.motivo_anulacion AS "motivoAnulacion"
       FROM mtto.orden_costo c
       JOIN mtto.orden o ON o.id = c.orden_id
       JOIN mtto.sistema s ON s.id = coalesce(c.sistema_id, o.sistema_id)
       LEFT JOIN mtto.item i ON i.id = c.item_id
       LEFT JOIN mtto.proveedor p ON p.id = c.proveedor_id
       WHERE c.orden_id = $1
       ORDER BY (c.anulada_at IS NOT NULL), c.reconocido_el, c.creado_at`,
      [id],
    );
    const num = (v: unknown) => (v === null ? null : Number(v));
    return {
      ...orden,
      lineas: lineas.map(({ neto, impuesto, total, ...l }) => ({
        ...l,
        netoCentavos: num(neto),
        impuestoCentavos: num(impuesto),
        totalCentavos: num(total),
      })),
    };
  }
}
