import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { TrustedActor } from '../auth/trusted-actor';

/** Sucursales an actor may see. Every core query is filtered by these. */
export function sucursalesDe(actor: TrustedActor): string[] {
  return [...new Set(actor.facilityScopes)];
}

export function exigirSucursal(actor: TrustedActor, sucursalId: string) {
  if (!sucursalesDe(actor).includes(sucursalId))
    throw new ForbiddenException({
      code: 'SUCURSAL_FUERA_DE_ALCANCE',
      message: 'No tiene acceso a esa sucursal.',
    });
}

export function noEncontrada(what = 'La unidad'): never {
  throw new NotFoundException({
    code: 'NO_ENCONTRADA',
    message: `${what} no existe o no está en sus sucursales.`,
  });
}

type Consulta = <T>(sql: string, params?: unknown[]) => Promise<T>;

/** Who did it: auth.users id (may be null for an unlinked actor) and display name. */
export async function autor(query: Consulta, actor: TrustedActor) {
  const [fila] = await query<{ id: string }[]>(
    'SELECT id FROM auth.users WHERE subject = $1 LIMIT 1',
    [actor.subject],
  );
  return { id: fila?.id ?? null, nombre: actor.displayName || actor.subject };
}

/** Capabilities a role can hold in mtto.rol_capacidad (EWO-071, EWO-072). */
export type Capacidad =
  | 'ordenes.gestionar'
  | 'costos.atribuir'
  | 'unidades.administrar'
  | 'inventario.catalogo'
  | 'inventario.entradas';

export async function capacidadesDe(
  query: Consulta,
  rol: string,
): Promise<Capacidad[]> {
  const filas = await query<{ capacidad: Capacidad }[]>(
    'SELECT capacidad FROM mtto.rol_capacidad WHERE rol = $1 ORDER BY capacidad',
    [rol],
  );
  return filas.map((f) => f.capacidad);
}

export async function exigirCapacidad(
  query: Consulta,
  rol: string,
  capacidad: Capacidad,
) {
  if (!(await capacidadesDe(query, rol)).includes(capacidad))
    throw new ForbiddenException({
      code: 'SIN_CAPACIDAD',
      message: 'Su rol no tiene permiso para esta acción.',
    });
}
