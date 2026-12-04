// Core (schema `mtto`, EWO-070): types, reads and formatting for Unidades,
// Expediente and Órdenes. Business rules live in the API and SQL views; this
// file only shapes what the screens show.
import { api } from './api';

export type Catalogo = { id: string; nombre: string };
export type Catalogos = { sucursales: Catalogo[]; tipos: Catalogo[]; sistemas: Catalogo[] };

export type CoreUnidad = {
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

export type Costos = {
  lineas: number;
  netoConocidoCentavos: number;
  impuestoConocidoCentavos: number;
  totalConocidoCentavos: number;
  lineasMontoPendiente: number;
  lineasImpuestoPendiente: number;
};

export type TipoOrden = 'PREVENTIVO' | 'CORRECTIVO';
export type EstadoOrden = 'ABIERTA' | 'CERRADA' | 'CANCELADA';

export type OrdenResumen = {
  id: string;
  folio: number;
  tipo: TipoOrden;
  estado: EstadoOrden;
  retroactiva: boolean;
  sistemaId: string;
  sistema: string;
  abiertaAt: string;
  cerradaAt: string | null;
  duracionHoras: number | null;
};

export type Expediente = {
  unidad: CoreUnidad;
  periodo: { desde: string; hasta: string };
  costos: Costos;
  ordenes: { cantidad: number; duracionHoras: number };
  horasFueraServicio: number;
  porSistema: { id: string; nombre: string; ordenes: number; costos: Costos }[];
  porTipo: { tipo: TipoOrden; ordenes: number; costos: Costos }[];
  timeline: (OrdenResumen & {
    enCurso: boolean;
    netoConocidoCentavos: number;
    lineasMontoPendiente: number;
  })[];
};

export type OrdenListada = OrdenResumen & { unidadId: string; numeroInterno: string };

export type LineaCosto = {
  id: string;
  tipo: 'REFACCION' | 'SERVICIO_EXTERNO';
  descripcion: string;
  cantidad: number | null;
  proveedor: string | null;
  sistemaId: string;
  sistema: string;
  reconocidoEl: string;
  netoCentavos: number | null;
  impuestoCentavos: number | null;
  totalCentavos: number | null;
};

export type OrdenDetalle = OrdenListada & {
  placas: string;
  detieneUnidad: boolean;
  descripcion: string | null;
  kmApertura: number | null;
  motivoCancelacion: string | null;
  canceladaAt: string | null;
  lineas: LineaCosto[];
};

type Role = { role: string };

export const coreApi = {
  catalogos: (o: Role) => api<Catalogos>('/mtto/catalogos', o),
  unidades: (o: Role, q: URLSearchParams) =>
    api<CoreUnidad[]>(`/mtto/unidades?${q.toString()}`, o),
  unidad: (o: Role, id: string) => api<CoreUnidad>(`/mtto/unidades/${id}`, o),
  crearUnidad: (o: Role, body: Record<string, unknown>) =>
    api<CoreUnidad>('/mtto/unidades', { ...o, method: 'POST', body: JSON.stringify(body) }),
  editarUnidad: (o: Role, id: string, body: Record<string, unknown>) =>
    api<CoreUnidad>(`/mtto/unidades/${id}`, { ...o, method: 'PATCH', body: JSON.stringify(body) }),
  expediente: (o: Role, id: string, desde: string, hasta: string) =>
    api<Expediente>(`/mtto/unidades/${id}/expediente?desde=${desde}&hasta=${hasta}`, o),
  ordenes: (o: Role, q: URLSearchParams) =>
    api<OrdenListada[]>(`/mtto/ordenes?${q.toString()}`, o),
  orden: (o: Role, id: string) => api<OrdenDetalle>(`/mtto/ordenes/${id}`, o),
};

const MXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });

/** Money from integer cents. `null` is pending and is never shown as $0. */
export function dinero(centavos: number | null | undefined): string {
  return centavos == null ? 'Pendiente' : MXN.format(centavos / 100);
}

export function horas(h: number | null | undefined): string {
  if (h == null) return '—';
  if (h < 48) return `${h.toLocaleString('es-MX', { maximumFractionDigits: 1 })} h`;
  return `${(h / 24).toLocaleString('es-MX', { maximumFractionDigits: 1 })} días`;
}

export function fecha(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'America/Mexico_City',
  });
}

export const ESTADO_ORDEN: Record<EstadoOrden, { label: string; variant: 'info' | 'success' | 'muted' }> = {
  ABIERTA: { label: 'Abierta', variant: 'info' },
  CERRADA: { label: 'Cerrada', variant: 'success' },
  CANCELADA: { label: 'Cancelada', variant: 'muted' },
};

/** Current month and the eleven before it, as AAAA-MM, in Mexico City time. */
export function periodoPorDefecto(hoy = new Date()): { desde: string; hasta: string } {
  const [y, m] = hoy
    .toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' })
    .split('-')
    .map(Number);
  const desde = new Date(Date.UTC(y, m - 12, 1));
  const mes = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  return { desde: mes(desde), hasta: mes(new Date(Date.UTC(y, m - 1, 1))) };
}
