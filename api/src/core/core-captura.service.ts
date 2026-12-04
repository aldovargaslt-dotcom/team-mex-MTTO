import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { DataSource, EntityManager, QueryFailedError } from 'typeorm';
import { TrustedActor } from '../auth/trusted-actor';
import { AgregarRefaccionDto } from './core-inventario.dto';
import { retirar, revertir } from './inventario-libro';
import { milesimas } from './inventario-reglas';
import {
  AgregarServicioDto,
  AnularCostoDto,
  CancelarOrdenDto,
  CerrarOrdenDto,
  CorregirCostoDto,
  CorregirOrdenDto,
  CrearOrdenDto,
} from './core-captura.dto';
import {
  Capacidad,
  autor,
  capacidadesDe,
  exigirCapacidad,
  noEncontrada,
  sucursalesDe,
} from './core-scope';

type OrdenFila = {
  id: string;
  estado: 'ABIERTA' | 'CERRADA' | 'CANCELADA';
  abierta_at: Date;
  cerrada_at: Date | null;
  unidad_activa: boolean;
};

type CostoFila = {
  id: string;
  orden_id: string;
  tipo: 'REFACCION' | 'SERVICIO_EXTERNO';
  movimiento_id: string | null;
  version: number;
  anulada_at: Date | null;
  estado_orden: string;
  sistema_id: string | null;
  proveedor_id: string | null;
  concepto: string | null;
  cantidad: string | null;
  neto_centavos: string | null;
  impuesto_centavos: string | null;
  reconocido_el: string;
};

/** Tolerance for device clocks running slightly ahead of the server. */
const RELOJ_MS = 5 * 60 * 1000;

const malo = (code: string, message: string) =>
  new BadRequestException({ code, message });

/**
 * Capture on the core schema (EWO-071, slice 2a): órdenes and servicios
 * externos. Every write checks the selected role's capability in
 * mtto.rol_capacidad and the actor's sucursales, and leaves history.
 */
@Injectable()
export class CoreCapturaService {
  constructor(private readonly db: DataSource) {}

  capacidades(rol: string): Promise<Capacidad[]> {
    return capacidadesDe(this.db.query.bind(this.db), rol);
  }

  exigir(rol: string, capacidad: Capacidad) {
    return exigirCapacidad(this.db.query.bind(this.db), rol, capacidad);
  }

  // ---- Órdenes -------------------------------------------------------------

  async crearOrden(actor: TrustedActor, rol: string, dto: CrearOrdenDto) {
    await this.exigir(rol, 'ordenes.gestionar');
    const ahora = Date.now();
    const abierta = dto.abiertaAt ? new Date(dto.abiertaAt) : new Date(ahora);
    const cerrada = dto.cerradaAt ? new Date(dto.cerradaAt) : null;
    noFutura(abierta, ahora, 'apertura');
    if (cerrada) {
      noFutura(cerrada, ahora, 'cierre');
      if (cerrada < abierta)
        throw malo(
          'CIERRE_ANTES_DE_APERTURA',
          'El cierre no puede ser antes de la apertura.',
        );
    }
    return this.db.transaction(async (m) => {
      const [unidad] = await m.query<{ activa: boolean }[]>(
        `SELECT activa FROM mtto.unidad WHERE id = $1 AND sucursal_id = ANY($2)`,
        [dto.unidadId, sucursalesDe(actor)],
      );
      if (!unidad) noEncontrada();
      if (!unidad.activa && !cerrada)
        throw malo(
          'UNIDAD_INACTIVA',
          'La unidad está dada de baja; solo se le pueden registrar órdenes ya cerradas.',
        );
      const quien = await autor(m.query.bind(m), actor);
      const [{ id }] = await escribir(() =>
        m.query<{ id: string }[]>(
          `INSERT INTO mtto.orden(unidad_id, tipo, sistema_id, estado, descripcion,
             km_apertura, detiene_unidad, abierta_at, cerrada_at, retroactiva, creado_por)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
          [
            dto.unidadId,
            dto.tipo,
            dto.sistemaId,
            cerrada ? 'CERRADA' : 'ABIERTA',
            dto.descripcion ?? null,
            dto.kmApertura ?? null,
            dto.detieneUnidad ?? true,
            abierta,
            cerrada,
            !!cerrada,
            quien.id,
          ],
        ),
      );
      await evento(
        m,
        id,
        cerrada ? 'REGISTRADA_RETROACTIVA' : 'ABIERTA',
        null,
        quien,
      );
      return { id };
    });
  }

  async cerrarOrden(
    actor: TrustedActor,
    rol: string,
    id: string,
    dto: CerrarOrdenDto,
  ) {
    await this.exigir(rol, 'ordenes.gestionar');
    const ahora = Date.now();
    const cerrada = dto.cerradaAt ? new Date(dto.cerradaAt) : new Date(ahora);
    noFutura(cerrada, ahora, 'cierre');
    return this.db.transaction(async (m) => {
      const orden = await this.ordenBloqueada(m, actor, id);
      if (orden.estado !== 'ABIERTA')
        throw new ConflictException({
          code: 'ORDEN_NO_ABIERTA',
          message: 'Solo se puede cerrar una orden abierta.',
        });
      if (cerrada < orden.abierta_at)
        throw malo(
          'CIERRE_ANTES_DE_APERTURA',
          'El cierre no puede ser antes de la apertura.',
        );
      await m.query(
        `UPDATE mtto.orden SET estado = 'CERRADA', cerrada_at = $2, actualizado_at = now()
         WHERE id = $1`,
        [id, cerrada],
      );
      await evento(m, id, 'CERRADA', null, await autor(m.query.bind(m), actor));
      return { id };
    });
  }

  async cancelarOrden(
    actor: TrustedActor,
    rol: string,
    id: string,
    dto: CancelarOrdenDto,
  ) {
    await this.exigir(rol, 'ordenes.gestionar');
    return this.db.transaction(async (m) => {
      const orden = await this.ordenBloqueada(m, actor, id);
      if (orden.estado === 'CANCELADA')
        throw new ConflictException({
          code: 'ORDEN_CANCELADA',
          message: 'La orden ya está cancelada.',
        });
      const [{ refacciones }] = await m.query<{ refacciones: number }[]>(
        `SELECT count(*)::int AS refacciones FROM mtto.orden_costo
         WHERE orden_id = $1 AND tipo = 'REFACCION' AND anulada_at IS NULL`,
        [id],
      );
      if (refacciones > 0)
        throw new ConflictException({
          code: 'ORDEN_CON_REFACCIONES',
          message:
            'La orden tiene refacciones consumidas. Anúlelas primero para que regresen al inventario.',
        });
      await m.query(
        `UPDATE mtto.orden SET estado = 'CANCELADA', cancelada_at = now(),
           motivo_cancelacion = $2, actualizado_at = now()
         WHERE id = $1`,
        [id, dto.motivo],
      );
      await evento(
        m,
        id,
        'CANCELADA',
        dto.motivo,
        await autor(m.query.bind(m), actor),
      );
      return { id };
    });
  }

  async corregirOrden(
    actor: TrustedActor,
    rol: string,
    id: string,
    dto: CorregirOrdenDto,
  ) {
    await this.exigir(rol, 'ordenes.gestionar');
    const ahora = Date.now();
    return this.db.transaction(async (m) => {
      const orden = await this.ordenBloqueada(m, actor, id);
      if (orden.estado === 'CANCELADA')
        throw new ConflictException({
          code: 'ORDEN_CANCELADA',
          message: 'Una orden cancelada no se corrige.',
        });
      const cambios: [string, string, unknown][] = [];
      if (dto.tipo) cambios.push(['tipo', 'tipo', dto.tipo]);
      if (dto.sistemaId) cambios.push(['sistema_id', 'sistema', dto.sistemaId]);
      if (dto.descripcion !== undefined)
        cambios.push([
          'descripcion',
          'descripción',
          dto.descripcion?.trim() || null,
        ]);
      if (dto.kmApertura !== undefined)
        cambios.push(['km_apertura', 'km', dto.kmApertura]);
      if (dto.detieneUnidad !== undefined)
        cambios.push([
          'detiene_unidad',
          'detiene la unidad',
          dto.detieneUnidad,
        ]);
      const abierta = dto.abiertaAt
        ? new Date(dto.abiertaAt)
        : orden.abierta_at;
      let cerrada = orden.cerrada_at;
      if (dto.abiertaAt) {
        noFutura(abierta, ahora, 'apertura');
        cambios.push(['abierta_at', 'apertura', abierta]);
      }
      if (dto.cerradaAt) {
        if (orden.estado !== 'CERRADA')
          throw malo(
            'ORDEN_NO_CERRADA',
            'La fecha de cierre solo se corrige en una orden cerrada.',
          );
        cerrada = new Date(dto.cerradaAt);
        noFutura(cerrada, ahora, 'cierre');
        cambios.push(['cerrada_at', 'cierre', cerrada]);
      }
      if (cerrada && cerrada < abierta)
        throw malo(
          'CIERRE_ANTES_DE_APERTURA',
          'El cierre no puede ser antes de la apertura.',
        );
      if (!cambios.length) return { id };
      const set = cambios.map(([col], i) => `${col} = $${i + 2}`).join(', ');
      await escribir(() =>
        m.query(
          `UPDATE mtto.orden SET ${set}, actualizado_at = now() WHERE id = $1`,
          [id, ...cambios.map(([, , v]) => v)],
        ),
      );
      await evento(
        m,
        id,
        'CORREGIDA',
        `Cambió: ${cambios.map(([, etiqueta]) => etiqueta).join(', ')}.`,
        await autor(m.query.bind(m), actor),
      );
      return { id };
    });
  }

  async eventos(actor: TrustedActor, id: string) {
    await this.ordenVisible(actor, id);
    return this.db.query<Record<string, unknown>[]>(
      `SELECT evento, detalle, hecho_por_nombre AS "hechoPor", hecho_at AS "hechoAt"
       FROM mtto.orden_evento WHERE orden_id = $1 ORDER BY hecho_at, id`,
      [id],
    );
  }

  // ---- Costos --------------------------------------------------------------

  async agregarServicio(
    actor: TrustedActor,
    rol: string,
    ordenId: string,
    dto: AgregarServicioDto,
  ) {
    await this.exigir(rol, 'costos.atribuir');
    montosCoherentes(dto.netoCentavos ?? null, dto.impuestoCentavos ?? null);
    return this.db.transaction(async (m) => {
      const orden = await this.ordenBloqueada(m, actor, ordenId);
      if (orden.estado === 'CANCELADA')
        throw new ConflictException({
          code: 'ORDEN_CANCELADA',
          message: 'No se agregan costos a una orden cancelada.',
        });
      const quien = await autor(m.query.bind(m), actor);
      const proveedorId = await proveedor(m, dto.proveedor);
      const reconocido = dto.reconocidoEl ?? (await fechaLocal(m, orden));
      const [{ id }] = await escribir(() =>
        m.query<{ id: string }[]>(
          `INSERT INTO mtto.orden_costo(orden_id, tipo, sistema_id, proveedor_id,
             concepto, neto_centavos, impuesto_centavos, reconocido_el, creado_por)
           VALUES ($1, 'SERVICIO_EXTERNO', $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
          [
            ordenId,
            dto.sistemaId ?? null,
            proveedorId,
            dto.concepto,
            dto.netoCentavos ?? null,
            dto.impuestoCentavos ?? null,
            reconocido,
            quien.id,
          ],
        ),
      );
      await m.query(
        `INSERT INTO mtto.orden_costo_version(orden_costo_id, version, sistema_id,
           proveedor_id, concepto, cantidad, neto_centavos, impuesto_centavos,
           reconocido_el, hecho_por, hecho_por_nombre)
         SELECT id, 1, sistema_id, proveedor_id, concepto, cantidad, neto_centavos,
                impuesto_centavos, reconocido_el, $2, $3
         FROM mtto.orden_costo WHERE id = $1`,
        [id, quien.id, quien.nombre],
      );
      return { id, version: 1 };
    });
  }

  /**
   * Consumes a refacción from Inventario on an orden. Units with a known cost
   * leave at the weighted average; units from an entrada without cost become a
   * separate pending line, completed when that entrada's cost is.
   */
  async agregarRefaccion(
    actor: TrustedActor,
    rol: string,
    ordenId: string,
    dto: AgregarRefaccionDto,
  ) {
    await this.exigir(rol, 'costos.atribuir');
    const cantidad = milesimas(dto.cantidad);
    if (!cantidad || cantidad <= 0)
      throw malo('CANTIDAD_INVALIDA', 'La cantidad admite hasta 3 decimales.');
    return this.db.transaction(async (m) => {
      const orden = await this.ordenBloqueada(m, actor, ordenId);
      if (orden.estado === 'CANCELADA')
        throw new ConflictException({
          code: 'ORDEN_CANCELADA',
          message: 'No se agregan costos a una orden cancelada.',
        });
      const quien = await autor(m.query.bind(m), actor);
      const piezas = await retirar(m, {
        itemId: dto.itemId,
        cantidad,
        tipo: 'CONSUMO',
        motivo: null,
        quien,
      });
      const reconocido = await fechaLocal(m, { ...orden, cerrada_at: null });
      const lineas: { id: string; version: number; pendiente: boolean }[] = [];
      for (const p of piezas) {
        const [{ id }] = await escribir(() =>
          m.query<{ id: string }[]>(
            `INSERT INTO mtto.orden_costo(orden_id, tipo, sistema_id, item_id, movimiento_id,
               cantidad, neto_centavos, impuesto_centavos, reconocido_el, creado_por)
             VALUES ($1, 'REFACCION', $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
            [
              ordenId,
              dto.sistemaId ?? null,
              dto.itemId,
              p.movimientoId,
              p.cantidad / 1000,
              p.costo,
              p.costo === null ? null : 0,
              reconocido,
              quien.id,
            ],
          ),
        );
        await m.query(
          `INSERT INTO mtto.orden_costo_version(orden_costo_id, version, sistema_id,
             proveedor_id, concepto, cantidad, neto_centavos, impuesto_centavos,
             reconocido_el, hecho_por, hecho_por_nombre)
           SELECT id, 1, sistema_id, proveedor_id, concepto, cantidad, neto_centavos,
                  impuesto_centavos, reconocido_el, $2, $3
           FROM mtto.orden_costo WHERE id = $1`,
          [id, quien.id, quien.nombre],
        );
        lineas.push({ id, version: 1, pendiente: p.costo === null });
      }
      return { lineas };
    });
  }

  async corregirCosto(
    actor: TrustedActor,
    rol: string,
    id: string,
    dto: CorregirCostoDto,
  ) {
    await this.exigir(rol, 'costos.atribuir');
    return this.db.transaction(async (m) => {
      const c = await this.costoBloqueado(m, actor, id, dto.version);
      const neto =
        dto.netoCentavos !== undefined
          ? dto.netoCentavos
          : num(c.neto_centavos);
      const impuesto =
        dto.impuestoCentavos !== undefined
          ? dto.impuestoCentavos
          : num(c.impuesto_centavos);
      montosCoherentes(neto, impuesto);
      if (c.tipo !== 'SERVICIO_EXTERNO' && (dto.concepto || dto.proveedor))
        throw malo(
          'LINEA_DE_REFACCION',
          'El concepto y el proveedor solo aplican a servicios externos.',
        );
      if (
        c.tipo === 'REFACCION' &&
        (dto.netoCentavos !== undefined || dto.impuestoCentavos !== undefined)
      )
        throw malo(
          'MONTO_DE_INVENTARIO',
          'El costo de una refacción viene del inventario. Si falta, complete el costo de su entrada.',
        );
      const proveedorId =
        dto.proveedor === undefined
          ? c.proveedor_id
          : await proveedor(m, dto.proveedor ?? undefined);
      const quien = await autor(m.query.bind(m), actor);
      const version = c.version + 1;
      await escribir(() =>
        m.query(
          `UPDATE mtto.orden_costo SET sistema_id = $2, proveedor_id = $3, concepto = $4,
             neto_centavos = $5, impuesto_centavos = $6, reconocido_el = $7,
             version = $8, actualizado_at = now()
           WHERE id = $1`,
          [
            id,
            dto.sistemaId !== undefined ? dto.sistemaId : c.sistema_id,
            proveedorId,
            dto.concepto ?? c.concepto,
            neto,
            impuesto,
            dto.reconocidoEl ?? c.reconocido_el,
            version,
          ],
        ),
      );
      await m.query(
        `INSERT INTO mtto.orden_costo_version(orden_costo_id, version, sistema_id,
           proveedor_id, concepto, cantidad, neto_centavos, impuesto_centavos,
           reconocido_el, motivo, hecho_por, hecho_por_nombre)
         SELECT id, version, sistema_id, proveedor_id, concepto, cantidad, neto_centavos,
                impuesto_centavos, reconocido_el, $2, $3, $4
         FROM mtto.orden_costo WHERE id = $1`,
        [id, dto.motivo, quien.id, quien.nombre],
      );
      return { id, version };
    });
  }

  async anularCosto(
    actor: TrustedActor,
    rol: string,
    id: string,
    dto: AnularCostoDto,
  ) {
    await this.exigir(rol, 'costos.atribuir');
    return this.db.transaction(async (m) => {
      const c = await this.costoBloqueado(m, actor, id, dto.version);
      const quien = await autor(m.query.bind(m), actor);
      if (c.tipo === 'REFACCION' && c.movimiento_id)
        await revertir(m, c.movimiento_id, dto.motivo, quien);
      await m.query(
        `UPDATE mtto.orden_costo SET anulada_at = now(), anulada_por = $2,
           motivo_anulacion = $3, actualizado_at = now()
         WHERE id = $1`,
        [id, quien.id, dto.motivo],
      );
      return { id };
    });
  }

  async historial(actor: TrustedActor, id: string) {
    const [linea] = await this.db.query<Record<string, unknown>[]>(
      `SELECT c.id, c.version, c.anulada_at AS "anuladaAt",
              c.motivo_anulacion AS "motivoAnulacion"
       FROM mtto.orden_costo c
       JOIN mtto.orden o ON o.id = c.orden_id
       JOIN mtto.unidad u ON u.id = o.unidad_id
       WHERE c.id = $1 AND u.sucursal_id = ANY($2)`,
      [id, sucursalesDe(actor)],
    );
    if (!linea) noEncontrada('La línea de costo');
    const versiones = await this.db.query<
      ({ neto: string | null; impuesto: string | null } & Record<
        string,
        unknown
      >)[]
    >(
      `SELECT v.version, v.concepto, p.nombre AS proveedor, v.sistema_id AS "sistemaId",
              v.neto_centavos::text AS neto, v.impuesto_centavos::text AS impuesto,
              v.reconocido_el::text AS "reconocidoEl", v.motivo,
              v.hecho_por_nombre AS "hechoPor", v.hecho_at AS "hechoAt"
       FROM mtto.orden_costo_version v
       LEFT JOIN mtto.proveedor p ON p.id = v.proveedor_id
       WHERE v.orden_costo_id = $1 ORDER BY v.version DESC`,
      [id],
    );
    return {
      ...linea,
      versiones: versiones.map(({ neto, impuesto, ...v }) => ({
        ...v,
        netoCentavos: num(neto),
        impuestoCentavos: num(impuesto),
      })),
    };
  }

  /** Lines with an unknown amount or IVA, in órdenes that count (not cancelled). */
  async pendientes(actor: TrustedActor) {
    const filas = await this.db.query<
      ({ neto: string | null } & Record<string, unknown>)[]
    >(
      `SELECT l.orden_costo_id AS id, l.orden_id AS "ordenId", l.folio::int AS folio,
              l.unidad_id AS "unidadId", l.numero_interno AS "numeroInterno",
              l.sistema, l.tipo_costo AS tipo, l.descripcion,
              p.nombre AS proveedor, l.reconocido_el::text AS "reconocidoEl",
              l.neto_centavos::text AS neto, l.monto_pendiente AS "montoPendiente",
              l.impuesto_pendiente AS "impuestoPendiente", c.version
       FROM mtto.v_costo_linea l
       JOIN mtto.orden_costo c ON c.id = l.orden_costo_id
       LEFT JOIN mtto.proveedor p ON p.id = l.proveedor_id
       WHERE (l.monto_pendiente OR l.impuesto_pendiente)
         AND l.sucursal_id = ANY($1)
       ORDER BY l.reconocido_el, l.folio
       LIMIT 500`,
      [sucursalesDe(actor)],
    );
    return filas.map(({ neto, ...f }) => ({ ...f, netoCentavos: num(neto) }));
  }

  proveedores(q?: string) {
    return this.db.query<{ id: string; nombre: string }[]>(
      `SELECT id, nombre FROM mtto.proveedor
       WHERE activo AND ($1::text IS NULL OR upper(nombre) LIKE '%' || upper($1) || '%')
       ORDER BY nombre LIMIT 20`,
      [q || null],
    );
  }

  // ---- Helpers -------------------------------------------------------------

  private async ordenVisible(actor: TrustedActor, id: string) {
    const [fila] = await this.db.query<{ id: string }[]>(
      `SELECT o.id FROM mtto.orden o JOIN mtto.unidad u ON u.id = o.unidad_id
       WHERE o.id = $1 AND u.sucursal_id = ANY($2)`,
      [id, sucursalesDe(actor)],
    );
    if (!fila) noEncontrada('La orden');
  }

  private async ordenBloqueada(
    m: EntityManager,
    actor: TrustedActor,
    id: string,
  ): Promise<OrdenFila> {
    const [orden] = await m.query<OrdenFila[]>(
      `SELECT o.id, o.estado, o.abierta_at, o.cerrada_at, u.activa AS unidad_activa
       FROM mtto.orden o JOIN mtto.unidad u ON u.id = o.unidad_id
       WHERE o.id = $1 AND u.sucursal_id = ANY($2)
       FOR UPDATE OF o`,
      [id, sucursalesDe(actor)],
    );
    return orden ?? noEncontrada('La orden');
  }

  private async costoBloqueado(
    m: EntityManager,
    actor: TrustedActor,
    id: string,
    version: number,
  ): Promise<CostoFila> {
    const [c] = await m.query<CostoFila[]>(
      `SELECT c.id, c.orden_id, c.tipo, c.movimiento_id, c.version, c.anulada_at, o.estado AS estado_orden,
              c.sistema_id, c.proveedor_id, c.concepto, c.cantidad::text AS cantidad,
              c.neto_centavos::text AS neto_centavos,
              c.impuesto_centavos::text AS impuesto_centavos,
              c.reconocido_el::text AS reconocido_el
       FROM mtto.orden_costo c
       JOIN mtto.orden o ON o.id = c.orden_id
       JOIN mtto.unidad u ON u.id = o.unidad_id
       WHERE c.id = $1 AND u.sucursal_id = ANY($2)
       FOR UPDATE OF c`,
      [id, sucursalesDe(actor)],
    );
    if (!c) noEncontrada('La línea de costo');
    if (c.anulada_at)
      throw new ConflictException({
        code: 'LINEA_ANULADA',
        message: 'La línea ya está anulada.',
      });
    if (c.estado_orden === 'CANCELADA')
      throw new ConflictException({
        code: 'ORDEN_CANCELADA',
        message: 'La orden está cancelada; sus costos no se modifican.',
      });
    if (c.version !== version)
      throw new ConflictException({
        code: 'VERSION_DESACTUALIZADA',
        message:
          'Alguien más modificó esta línea. Recargue para ver los cambios.',
      });
    return c;
  }
}

function num(v: string | null): number | null {
  return v === null ? null : Number(v);
}

function noFutura(fecha: Date, ahora: number, que: string) {
  if (fecha.getTime() > ahora + RELOJ_MS)
    throw malo(
      'FECHA_FUTURA',
      `La fecha de ${que} no puede estar en el futuro.`,
    );
}

function montosCoherentes(neto: number | null, impuesto: number | null) {
  if (impuesto !== null && neto === null)
    throw malo('IVA_SIN_MONTO', 'Capture el monto sin IVA antes del IVA.');
}

async function evento(
  m: EntityManager,
  ordenId: string,
  tipo: string,
  detalle: string | null,
  quien: { id: string | null; nombre: string },
) {
  await m.query(
    `INSERT INTO mtto.orden_evento(orden_id, evento, detalle, hecho_por, hecho_por_nombre)
     VALUES ($1, $2, $3, $4, $5)`,
    [ordenId, tipo, detalle, quien.id, quien.nombre],
  );
}

/** Finds a proveedor by name (case-insensitive) or registers it. */
async function proveedor(m: EntityManager, nombre?: string | null) {
  const limpio = nombre?.trim();
  if (!limpio) return null;
  const [{ id }] = await m.query<{ id: string }[]>(
    `INSERT INTO mtto.proveedor(nombre) VALUES ($1)
     ON CONFLICT ((upper(nombre))) DO UPDATE SET nombre = mtto.proveedor.nombre
     RETURNING id`,
    [limpio],
  );
  return id;
}

/** Default recognition date: the day the work concluded (closing date, else today), local to the sucursal. */
async function fechaLocal(m: EntityManager, orden: OrdenFila) {
  const [{ dia }] = await m.query<{ dia: string }[]>(
    `SELECT (coalesce($2::timestamptz, now()) AT TIME ZONE s.zona_horaria)::date::text AS dia
     FROM mtto.orden o JOIN mtto.unidad u ON u.id = o.unidad_id
     JOIN mtto.sucursal s ON s.id = u.sucursal_id WHERE o.id = $1`,
    [orden.id, orden.cerrada_at],
  );
  return dia;
}

/** Catalog and check violations become messages the user can act on. */
async function escribir<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op();
  } catch (error) {
    const d = (error as QueryFailedError & { driverError?: { code?: string } })
      .driverError;
    if (error instanceof QueryFailedError && d?.code === '23503')
      throw malo('CATALOGO_INVALIDO', 'El sistema indicado no existe.');
    if (error instanceof QueryFailedError && d?.code === '23514')
      throw malo(
        'DATOS_INCONSISTENTES',
        'Los datos no cumplen las reglas de la orden.',
      );
    throw error;
  }
}
