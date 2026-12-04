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
