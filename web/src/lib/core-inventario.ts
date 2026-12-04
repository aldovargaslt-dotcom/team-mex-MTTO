// Core Inventario (schema `mtto`, EWO-072): types, reads and writes. Stock
// rules (weighted average, pending costs) live in the API; this file only
// shapes what the screens show.
import { api } from './api';
import type { Catalogo } from './core';

export type Existencia = {
  id: string;
  nombre: string;
  sku: string | null;
  familiaId: string;
  familia: string;
  unidadMedida: string;
  activo: boolean;
  cantidad: number;
  cantidadSinCosto: number;
  valorCentavos: number;
  costoPromedioCentavos: number | null;
  minQty: number | null;
  bajoMinimo: boolean;
};

export type TipoMovimiento = 'ENTRADA' | 'CONSUMO' | 'AJUSTE';

export type Movimiento = {
  id: string;
  tipo: TipoMovimiento;
  cantidad: number;
  costoCentavos: number | null;
  motivo: string | null;
  documento: string | null;
  proveedor: string | null;
  ocurridoAt: string;
  hechoPor: string | null;
  pendienteRestante: number | null;
  reversion: boolean;
  costoCompletadoAt: string | null;
  costoCompletadoPor: string | null;
  ordenId: string | null;
  folio: number | null;
  numeroInterno: string | null;
};

export type ItemDetalle = Existencia & { proveedor: string | null; movimientos: Movimiento[] };

export type EntradaPendiente = {
  id: string;
  itemId: string;
  item: string;
  cantidad: number;
  pendienteRestante: number;
  proveedor: string | null;
  documento: string | null;
  ocurridoAt: string;
};

export const UNIDADES_MEDIDA = ['pieza', 'litro', 'kilo', 'metro', 'juego', 'galón'] as const;

type Role = { role: string };

function enviar<T>(o: Role, method: string, path: string, body: unknown) {
  return api<T>(path, { ...o, method, body: JSON.stringify(body) });
}

export const inventarioApi = {
  items: (o: Role, q: URLSearchParams) => api<Existencia[]>(`/mtto/inventario/items?${q.toString()}`, o),
  item: (o: Role, id: string) => api<ItemDetalle>(`/mtto/inventario/items/${id}`, o),
  familias: (o: Role) => api<Catalogo[]>('/mtto/inventario/familias', o),
  crearItem: (o: Role, body: Record<string, unknown>) => enviar<{ id: string }>(o, 'POST', '/mtto/inventario/items', body),
  editarItem: (o: Role, id: string, body: Record<string, unknown>) =>
    enviar<{ id: string }>(o, 'PATCH', `/mtto/inventario/items/${id}`, body),
  entrada: (o: Role, body: Record<string, unknown>) => enviar<{ id: string }>(o, 'POST', '/mtto/inventario/entradas', body),
  pendientes: (o: Role) => api<EntradaPendiente[]>('/mtto/inventario/entradas/pendientes', o),
  completarCosto: (o: Role, id: string, costoCentavos: number) =>
    enviar<{ id: string; salidas: number }>(o, 'POST', `/mtto/inventario/entradas/${id}/costo`, { costoCentavos }),
  salidaAjuste: (o: Role, id: string, cantidad: number, motivo: string) =>
    enviar<{ movimientos: string[] }>(o, 'POST', `/mtto/inventario/items/${id}/salidas`, { cantidad, motivo }),
  agregarRefaccion: (o: Role, ordenId: string, body: Record<string, unknown>) =>
    enviar<{ lineas: { id: string; pendiente: boolean }[] }>(o, 'POST', `/mtto/ordenes/${ordenId}/refacciones`, body),
};

/** A typed quantity → number with at most 3 decimals; undefined if invalid or not positive. */
export function cantidadDe(texto: string): number | undefined {
  const limpio = texto.replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{1,3})?$/.test(limpio)) return undefined;
  const n = Number(limpio);
  return n > 0 ? n : undefined;
}

export function cantidad(n: number | null | undefined, unidad?: string): string {
  if (n == null) return '—';
  const texto = n.toLocaleString('es-MX', { maximumFractionDigits: 3 });
  if (!unidad) return texto;
  return `${texto} ${unidad === 'pieza' ? (Math.abs(n) === 1 ? 'pieza' : 'piezas') : unidad}`;
}

export const TIPO_MOVIMIENTO: Record<TipoMovimiento, string> = {
  ENTRADA: 'Entrada',
  CONSUMO: 'Salida a orden',
  AJUSTE: 'Salida por ajuste',
};
