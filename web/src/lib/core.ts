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
  itemId: string | null;
  unidadMedida: string | null;
  cantidad: number | null;
  proveedor: string | null;
  sistemaId: string;
  sistema: string;
  reconocidoEl: string;
  netoCentavos: number | null;
  impuestoCentavos: number | null;
  totalCentavos: number | null;
  version: number;
  anulada: boolean;
  motivoAnulacion: string | null;
};

export type Capacidad =
  | 'ordenes.gestionar'
  | 'costos.atribuir'
  | 'unidades.administrar'
  | 'inventario.catalogo'
  | 'inventario.entradas';

export type EventoOrden = {
  evento: 'ABIERTA' | 'REGISTRADA_RETROACTIVA' | 'CERRADA' | 'CANCELADA' | 'CORREGIDA';
  detalle: string | null;
  hechoPor: string;
  hechoAt: string;
};

export type VersionCosto = {
  version: number;
  concepto: string | null;
  proveedor: string | null;
  sistemaId: string | null;
  netoCentavos: number | null;
  impuestoCentavos: number | null;
  reconocidoEl: string;
  motivo: string | null;
  hechoPor: string;
  hechoAt: string;
};

export type HistorialCosto = {
  id: string;
  version: number;
  anuladaAt: string | null;
  motivoAnulacion: string | null;
  versiones: VersionCosto[];
};

export type CostoPendiente = {
  id: string;
  ordenId: string;
  folio: number;
  unidadId: string;
  numeroInterno: string;
  sistema: string;
  tipo: 'REFACCION' | 'SERVICIO_EXTERNO';
  descripcion: string;
  proveedor: string | null;
  reconocidoEl: string;
  netoCentavos: number | null;
  montoPendiente: boolean;
  impuestoPendiente: boolean;
  version: number;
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

  // Capture (EWO-071)
  capacidades: (o: Role) => api<Capacidad[]>('/mtto/mis-capacidades', o),
  crearOrden: (o: Role, body: Record<string, unknown>) => enviar<{ id: string }>(o, 'POST', '/mtto/ordenes', body),
  corregirOrden: (o: Role, id: string, body: Record<string, unknown>) => enviar<{ id: string }>(o, 'PATCH', `/mtto/ordenes/${id}`, body),
  cerrarOrden: (o: Role, id: string, body: Record<string, unknown> = {}) => enviar<{ id: string }>(o, 'POST', `/mtto/ordenes/${id}/cerrar`, body),
  cancelarOrden: (o: Role, id: string, motivo: string) => enviar<{ id: string }>(o, 'POST', `/mtto/ordenes/${id}/cancelar`, { motivo }),
  eventos: (o: Role, id: string) => api<EventoOrden[]>(`/mtto/ordenes/${id}/eventos`, o),
  agregarServicio: (o: Role, ordenId: string, body: Record<string, unknown>) =>
    enviar<{ id: string; version: number }>(o, 'POST', `/mtto/ordenes/${ordenId}/servicios`, body),
  corregirCosto: (o: Role, id: string, body: Record<string, unknown>) =>
    enviar<{ id: string; version: number }>(o, 'PATCH', `/mtto/costos/${id}`, body),
  anularCosto: (o: Role, id: string, version: number, motivo: string) =>
    enviar<{ id: string }>(o, 'POST', `/mtto/costos/${id}/anular`, { version, motivo }),
  historial: (o: Role, id: string) => api<HistorialCosto>(`/mtto/costos/${id}/historial`, o),
  pendientes: (o: Role) => api<CostoPendiente[]>('/mtto/costos/pendientes', o),
  proveedores: (o: Role, q: string) =>
    api<Catalogo[]>(`/mtto/proveedores?q=${encodeURIComponent(q)}`, o),
};

function enviar<T>(o: Role, method: string, path: string, body: unknown) {
  return api<T>(path, { ...o, method, body: JSON.stringify(body) });
}

/**
 * Pesos typed by a person → integer cents. Empty is `null` (pending, never 0);
 * `undefined` means the text is not a valid amount.
 */
export function centavosDe(texto: string): number | null | undefined {
  const limpio = texto.replace(/[\s$,]/g, '');
  if (!limpio) return null;
  if (!/^\d+(\.\d{1,2})?$/.test(limpio)) return undefined;
  return Math.round(Number(limpio) * 100);
}

/** Cents → editable pesos text ("1234.50"); null → empty (pending). */
export function pesosDe(centavos: number | null | undefined): string {
  return centavos == null ? '' : (centavos / 100).toFixed(2);
}

/** IVA 16 % of a net amount in cents, rounded to the cent. */
export function iva16(netoCentavos: number): number {
  return Math.round(netoCentavos * 0.16);
}

/** Date-time for an <input type="datetime-local"> in the device's time zone. */
export function paraInputFecha(d: Date = new Date()): string {
  const local = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

/** Today as AAAA-MM-DD in Mexico City. */
export function hoy(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' });
}

export const EVENTO_ORDEN: Record<EventoOrden['evento'], string> = {
  ABIERTA: 'Abrió la orden',
  REGISTRADA_RETROACTIVA: 'Registró la orden ya cerrada',
  CERRADA: 'Cerró la orden',
  CANCELADA: 'Canceló la orden',
  CORREGIDA: 'Corrigió la orden',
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
