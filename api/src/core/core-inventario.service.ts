import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { DataSource, EntityManager, QueryFailedError } from 'typeorm';
import { TrustedActor } from '../auth/trusted-actor';
import {
  CompletarCostoDto,
  CrearItemDto,
  EditarItemDto,
  EntradaDto,
  FiltrarItemsDto,
  SalidaAjusteDto,
} from './core-inventario.dto';
import { autor, exigirCapacidad, noEncontrada } from './core-scope';
import { completarCostoEntrada, entrar, retirar } from './inventario-libro';
import { aNumeric, milesimas } from './inventario-reglas';

/** Tolerance for device clocks running slightly ahead of the server. */
const RELOJ_MS = 5 * 60 * 1000;

const EXISTENCIA = `
  e.item_id AS id, e.nombre, e.sku, e.familia_id AS "familiaId", e.familia,
  e.unidad_medida AS "unidadMedida", e.activo, e.cantidad::float AS cantidad,
  e.cantidad_sin_costo::float AS "cantidadSinCosto",
  e.valor_centavos::float AS "valorCentavos",
  e.costo_promedio_centavos::float AS "costoPromedioCentavos",
  e.min_qty::float AS "minQty", e.bajo_minimo AS "bajoMinimo"`;

/**
 * Core Inventario (EWO-072, docs/features/inventario/SHAPE.md): the refacción
 * catalog, entradas with weighted average cost, salidas por ajuste and the
 * pending-cost list. Consumption happens only through a refacción line on an
 * orden (CoreCapturaService). One warehouse: items are not per sucursal.
 */
@Injectable()
export class CoreInventarioService {
  constructor(private readonly db: DataSource) {}

  private exigir(
    rol: string,
    c: 'inventario.catalogo' | 'inventario.entradas',
  ) {
    return exigirCapacidad(this.db.query.bind(this.db), rol, c);
  }

  items(f: FiltrarItemsDto) {
    const params: unknown[] = [];
    const where: string[] = [];
    const estado = f.estado ?? 'activos';
    if (estado !== 'todos')
      where.push(estado === 'activos' ? 'e.activo' : 'NOT e.activo');
    if (f.q) {
      params.push(f.q);
      where.push(
        `(upper(e.nombre) LIKE '%' || upper($${params.length}) || '%'
          OR upper(coalesce(e.sku, '')) LIKE '%' || upper($${params.length}) || '%')`,
      );
    }
    if (f.familia) {
      params.push(f.familia);
      where.push(`e.familia_id = $${params.length}`);
    }
    if (f.bajoMinimo) where.push('e.bajo_minimo');
    return this.db.query(
      `SELECT ${EXISTENCIA} FROM mtto.v_existencias e
       ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
       ORDER BY e.bajo_minimo DESC, e.nombre LIMIT 1000`,
      params,
    );
  }

  async item(id: string) {
    const [item] = await this.db.query<Record<string, unknown>[]>(
      `SELECT ${EXISTENCIA}, p.nombre AS proveedor
       FROM mtto.v_existencias e
       JOIN mtto.item i ON i.id = e.item_id
       LEFT JOIN mtto.proveedor p ON p.id = i.proveedor_id
       WHERE e.item_id = $1`,
      [id],
    );
    if (!item) noEncontrada('La refacción');
    const movimientos = await this.db.query<Record<string, unknown>[]>(
      `SELECT m.id, m.tipo, m.cantidad::float AS cantidad,
              m.costo_centavos::float AS "costoCentavos", m.motivo, m.documento,
              p.nombre AS proveedor, m.ocurrido_at AS "ocurridoAt",
              m.creado_por_nombre AS "hechoPor",
              m.pendiente_restante::float AS "pendienteRestante",
              (m.revierte_id IS NOT NULL) AS reversion,
              m.costo_completado_at AS "costoCompletadoAt",
              m.costo_completado_por_nombre AS "costoCompletadoPor",
              c.orden_id AS "ordenId", o.folio::int AS folio,
              u.numero_interno AS "numeroInterno"
       FROM mtto.movimiento m
       LEFT JOIN mtto.proveedor p ON p.id = m.proveedor_id
       LEFT JOIN mtto.orden_costo c ON c.movimiento_id = coalesce(m.revierte_id, m.id)
       LEFT JOIN mtto.orden o ON o.id = c.orden_id
       LEFT JOIN mtto.unidad u ON u.id = o.unidad_id
       WHERE m.item_id = $1
       ORDER BY m.ocurrido_at DESC, m.creado_at DESC
       LIMIT 300`,
      [id],
    );
    return { ...item, movimientos };
  }

  familias() {
    return this.db.query<{ id: string; nombre: string }[]>(
      'SELECT id, nombre FROM mtto.familia ORDER BY nombre',
    );
  }

  async crearItem(rol: string, dto: CrearItemDto) {
    await this.exigir(rol, 'inventario.catalogo');
    const min = cantidadOpcional(dto.minQty);
    return this.db.transaction(async (m) => {
      const familiaId = await familia(m, dto.familia);
      const proveedorId = await proveedor(m, dto.proveedor);
      const [{ id }] = await unico(() =>
        m.query<{ id: string }[]>(
          `INSERT INTO mtto.item(nombre, familia_id, proveedor_id, sku, unidad_medida, min_qty)
           VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
          [
            dto.nombre,
            familiaId,
            proveedorId,
            dto.sku || null,
            dto.unidadMedida ?? 'pieza',
            min,
          ],
        ),
      );
      await m.query('INSERT INTO mtto.stock(item_id) VALUES ($1)', [id]);
      return { id };
    });
  }

  async editarItem(rol: string, id: string, dto: EditarItemDto) {
    await this.exigir(rol, 'inventario.catalogo');
    return this.db.transaction(async (m) => {
      const [actual] = await m.query<{ id: string }[]>(
        'SELECT id FROM mtto.item WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (!actual) noEncontrada('La refacción');
      const cambios: [string, unknown][] = [];
      if (dto.nombre) cambios.push(['nombre', dto.nombre]);
      if (dto.familia)
        cambios.push(['familia_id', await familia(m, dto.familia)]);
      if (dto.proveedor !== undefined)
        cambios.push(['proveedor_id', await proveedor(m, dto.proveedor)]);
      if (dto.sku !== undefined) cambios.push(['sku', dto.sku?.trim() || null]);
      if (dto.unidadMedida) cambios.push(['unidad_medida', dto.unidadMedida]);
      if (dto.minQty !== undefined)
        cambios.push(['min_qty', cantidadOpcional(dto.minQty)]);
      if (dto.activo !== undefined) cambios.push(['activo', dto.activo]);
      if (cambios.length) {
        const set = cambios.map(([c], i) => `${c} = $${i + 2}`).join(', ');
        await unico(() =>
          m.query(`UPDATE mtto.item SET ${set} WHERE id = $1`, [
            id,
            ...cambios.map(([, v]) => v),
          ]),
        );
      }
      return { id };
    });
  }

  async registrarEntrada(actor: TrustedActor, rol: string, dto: EntradaDto) {
    await this.exigir(rol, 'inventario.entradas');
    const ocurrido = dto.ocurridoAt ? new Date(dto.ocurridoAt) : new Date();
    if (ocurrido.getTime() > Date.now() + RELOJ_MS)
      throw malo(
        'FECHA_FUTURA',
        'La fecha de entrada no puede estar en el futuro.',
      );
    return this.db.transaction(async (m) => {
      const id = await entrar(m, {
        itemId: dto.itemId,
        cantidad: cantidad(dto.cantidad),
        costo: dto.costoCentavos ?? null,
        proveedorId: await proveedor(m, dto.proveedor),
        documento: dto.documento || null,
        ocurridoAt: ocurrido,
        quien: await autor(m.query.bind(m), actor),
      });
      return { id };
    });
  }

  async completarCosto(
    actor: TrustedActor,
    rol: string,
    entradaId: string,
    dto: CompletarCostoDto,
  ) {
    await this.exigir(rol, 'inventario.entradas');
    return this.db.transaction(async (m) => {
      const r = await completarCostoEntrada(
        m,
        entradaId,
        dto.costoCentavos,
        await autor(m.query.bind(m), actor),
      );
      return { id: entradaId, ...r };
    });
  }

  async salidaAjuste(
    actor: TrustedActor,
    rol: string,
    itemId: string,
    dto: SalidaAjusteDto,
  ) {
    await this.exigir(rol, 'inventario.entradas');
    return this.db.transaction(async (m) => {
      const piezas = await retirar(m, {
        itemId,
        cantidad: cantidad(dto.cantidad),
        tipo: 'AJUSTE',
        motivo: dto.motivo,
        quien: await autor(m.query.bind(m), actor),
      });
      return { movimientos: piezas.map((p) => p.movimientoId) };
    });
  }

  entradasPendientes() {
    return this.db.query(
      `SELECT movimiento_id AS id, item_id AS "itemId", item, cantidad::float AS cantidad,
              pendiente_restante::float AS "pendienteRestante", proveedor, documento,
              ocurrido_at AS "ocurridoAt"
       FROM mtto.v_entradas_pendientes ORDER BY ocurrido_at LIMIT 500`,
    );
  }
}

const malo = (code: string, message: string) =>
  new BadRequestException({ code, message });

function cantidad(v: number) {
  const m = milesimas(v);
  if (m === undefined || m <= 0)
    throw malo('CANTIDAD_INVALIDA', 'La cantidad admite hasta 3 decimales.');
  return m;
}

function cantidadOpcional(v: number | null | undefined) {
  if (v === null || v === undefined) return null;
  const m = milesimas(v);
  if (m === undefined)
    throw malo('CANTIDAD_INVALIDA', 'El mínimo admite hasta 3 decimales.');
  return aNumeric(m);
}

async function familia(m: EntityManager, nombre: string) {
  const [{ id }] = await m.query<{ id: string }[]>(
    `INSERT INTO mtto.familia(nombre) VALUES ($1)
     ON CONFLICT ((upper(nombre))) DO UPDATE SET nombre = mtto.familia.nombre
     RETURNING id`,
    [nombre.trim()],
  );
  return id;
}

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

/** A duplicate name or SKU becomes a message the user can act on. */
async function unico<T>(op: () => Promise<T>): Promise<T> {
  try {
    return await op();
  } catch (error) {
    const d = (
      error as QueryFailedError & {
        driverError?: { code?: string; constraint?: string };
      }
    ).driverError;
    if (error instanceof QueryFailedError && d?.code === '23505')
      throw new ConflictException({
        code: 'ITEM_DUPLICADO',
        message: d.constraint?.includes('sku')
          ? 'Ya existe una refacción con ese código.'
          : 'Ya existe una refacción con ese nombre.',
      });
    throw error;
  }
}
