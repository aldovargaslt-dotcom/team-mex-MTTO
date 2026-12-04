import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { DataSource, QueryFailedError } from 'typeorm';
import { TrustedActor } from '../auth/trusted-actor';
import { exigirSucursal, noEncontrada, sucursalesDe } from './core-scope';
import {
  CrearUnidadDto,
  EditarUnidadDto,
  FiltrarUnidadesDto,
} from './core-unidades.dto';

export type UnidadFila = {
  id: string;
  numeroInterno: string;
  placas: string;
  tipoUnidadId: string;
  tipoUnidad: string;
  sucursalId: string;
  sucursal: string;
  activa: boolean;
  fotoUrl: string | null;
};

const SELECT_UNIDAD = `
  SELECT u.id, u.numero_interno AS "numeroInterno", u.placas,
         u.tipo_unidad_id AS "tipoUnidadId", t.nombre AS "tipoUnidad",
         u.sucursal_id AS "sucursalId", s.nombre AS sucursal,
         u.activa, u.foto_url AS "fotoUrl"
  FROM mtto.unidad u
  JOIN mtto.tipo_unidad t ON t.id = u.tipo_unidad_id
  JOIN mtto.sucursal s ON s.id = u.sucursal_id`;

/** Unidades registry on the core schema (docs/features/unidades/SHAPE.md). */
@Injectable()
export class CoreUnidadesService {
  constructor(private readonly db: DataSource) {}

  async catalogos(actor: TrustedActor) {
    const [sucursales, tipos, sistemas] = await Promise.all([
      this.db.query<{ id: string; nombre: string }[]>(
        `SELECT id, nombre FROM mtto.sucursal
         WHERE activa AND id = ANY($1) ORDER BY nombre`,
        [sucursalesDe(actor)],
      ),
      this.db.query<{ id: string; nombre: string }[]>(
        'SELECT id, nombre FROM mtto.tipo_unidad WHERE activo ORDER BY nombre',
      ),
      this.db.query<{ id: string; nombre: string }[]>(
        'SELECT id, nombre FROM mtto.sistema WHERE activo ORDER BY posicion, nombre',
      ),
    ]);
    return { sucursales, tipos, sistemas };
  }

  listar(actor: TrustedActor, f: FiltrarUnidadesDto) {
    const params: unknown[] = [sucursalesDe(actor)];
    const where = ['u.sucursal_id = ANY($1)'];
    if (f.q) {
      params.push(`%${f.q.toUpperCase()}%`);
      where.push(
        `(upper(u.numero_interno) LIKE $${params.length} OR upper(u.placas) LIKE $${params.length})`,
      );
    }
    if (f.tipo) {
      params.push(f.tipo);
      where.push(`u.tipo_unidad_id = $${params.length}`);
    }
    if (f.activa !== undefined) {
      params.push(f.activa);
      where.push(`u.activa = $${params.length}`);
    }
    return this.db.query<UnidadFila[]>(
      `${SELECT_UNIDAD} WHERE ${where.join(' AND ')}
       ORDER BY u.activa DESC, u.numero_interno`,
      params,
    );
  }

  async obtener(actor: TrustedActor, id: string): Promise<UnidadFila> {
    const [fila] = await this.db.query<UnidadFila[]>(
      `${SELECT_UNIDAD} WHERE u.id = $1 AND u.sucursal_id = ANY($2)`,
      [id, sucursalesDe(actor)],
    );
    return fila ?? noEncontrada();
  }

  async crear(actor: TrustedActor, dto: CrearUnidadDto) {
    exigirSucursal(actor, dto.sucursalId);
    const creadoPor = await this.usuarioId(actor);
    const [{ id }] = await this.escribir(() =>
      this.db.query<{ id: string }[]>(
        `INSERT INTO mtto.unidad(numero_interno, placas, tipo_unidad_id,
           sucursal_id, foto_url, creado_por)
         VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
        [
          dto.numeroInterno,
          dto.placas.toUpperCase(),
          dto.tipoUnidadId,
          dto.sucursalId,
          dto.fotoUrl ?? null,
          creadoPor,
        ],
      ),
    );
    return this.obtener(actor, id);
  }

  async editar(actor: TrustedActor, id: string, dto: EditarUnidadDto) {
    await this.obtener(actor, id);
    if (dto.sucursalId) exigirSucursal(actor, dto.sucursalId);
    const cambios: [string, unknown][] = [];
    if (dto.numeroInterno) cambios.push(['numero_interno', dto.numeroInterno]);
    if (dto.placas) cambios.push(['placas', dto.placas.toUpperCase()]);
    if (dto.tipoUnidadId) cambios.push(['tipo_unidad_id', dto.tipoUnidadId]);
    if (dto.sucursalId) cambios.push(['sucursal_id', dto.sucursalId]);
    if (dto.fotoUrl !== undefined)
      cambios.push(['foto_url', dto.fotoUrl?.trim() || null]);
    if (dto.activa !== undefined) cambios.push(['activa', dto.activa]);
    if (cambios.length) {
      const set = cambios.map(([col], i) => `${col} = $${i + 2}`).join(', ');
      await this.escribir(() =>
        this.db.query(
          `UPDATE mtto.unidad SET ${set}, actualizado_at = now() WHERE id = $1`,
          [id, ...cambios.map(([, v]) => v)],
        ),
      );
    }
    return this.obtener(actor, id);
  }

  private async usuarioId(actor: TrustedActor): Promise<string | null> {
    const [fila] = await this.db.query<{ id: string }[]>(
      'SELECT id FROM auth.users WHERE subject = $1 LIMIT 1',
      [actor.subject],
    );
    return fila?.id ?? null;
  }

  /** Turns constraint errors into messages the Admin can act on. */
  private async escribir<T>(op: () => Promise<T>): Promise<T> {
    try {
      return await op();
    } catch (error) {
      const code = (
        error as QueryFailedError & {
          driverError?: { code?: string; constraint?: string };
        }
      ).driverError;
      if (error instanceof QueryFailedError && code?.code === '23505')
        throw new ConflictException({
          code: 'UNIDAD_DUPLICADA',
          message:
            code.constraint === 'unidad_placas_unique'
              ? 'Ya existe una unidad con esas placas.'
              : 'Ya existe una unidad con ese número interno en la sucursal.',
        });
      if (error instanceof QueryFailedError && code?.code === '23503')
        throw new BadRequestException({
          code: 'CATALOGO_INVALIDO',
          message: 'El tipo de unidad o la sucursal no existen.',
        });
      throw error;
    }
  }
}
