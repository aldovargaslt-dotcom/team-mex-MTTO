'use client';

import { coreApi, type Capacidad } from '@/lib/core';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

/**
 * What the selected role may do in the core (mtto.rol_capacidad). The API
 * checks again on every write; this only decides which buttons to show.
 */
export function useCapacidades() {
  const { role } = useRole();
  const caps = useReadResource(role ? `caps|${role}` : null, () => coreApi.capacidades({ role: role! }));
  const tiene = (c: Capacidad) => !!caps.data?.includes(c);
  return {
    gestionaOrdenes: tiene('ordenes.gestionar'),
    atribuyeCostos: tiene('costos.atribuir'),
    catalogoInventario: tiene('inventario.catalogo'),
    entradasInventario: tiene('inventario.entradas'),
  };
}
