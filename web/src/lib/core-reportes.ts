// Reportes (EWO-073): each report is a documented view in schema `mtto`. The
// API filters and exports; this file types the answers and formats cells.
import { api, authenticatedFetch, HttpError } from './api';
import { dinero } from './core';

export type TipoColumna = 'texto' | 'entero' | 'decimal' | 'centavos' | 'horas' | 'fecha' | 'mes' | 'momento' | 'si_no';
export type Columna = { clave: string; etiqueta: string; tipo: TipoColumna };
export type Filtro = 'unidad' | 'tipo' | 'sistema' | 'refaccion';
export type Valor = string | number | boolean | null;

export type ReporteInfo = {
  clave: string;
  titulo: string;
  descripcion: string;
  vista: string;
  filtros: Filtro[];
  conPeriodo: boolean;
  columnas: Columna[];
};

/** A report's chart, built by the API from the table's rows (slice 4). */
export type Grafica = {
  categoria: Columna;
  valor: Columna;
  /** [] = one series; else the series present, in a fixed order. */
  series: string[];
  barras: { categoria: string; valores: number[]; pendientes: number }[];
  /** Categories folded into the last bar, "Otras" (0 = none). */
  otras: number;
};

export type ReporteTabla = {
  clave: string;
  titulo: string;
  vista: string;
  columnas: Columna[];
  filas: Record<string, Valor>[];
  truncado: boolean;
  grafica: Grafica | null;
};

type Role = { role: string };

export const reportesApi = {
  catalogo: (o: Role) => api<ReporteInfo[]>('/mtto/reportes', o),
  tabla: (o: Role, clave: string, q: URLSearchParams) =>
    api<ReporteTabla>(`/mtto/reportes/${clave}?${q.toString()}`, o),
  /** Downloads the CSV through the authenticated proxy and saves it. */
  async descargar(o: Role, clave: string, q: URLSearchParams) {
    const res = await authenticatedFetch(`/backend/mtto/reportes/${clave}/csv?${q.toString()}`, {
      headers: { 'X-Role': o.role },
    });
    if (!res.ok) throw new HttpError(res.status, 'No se pudo descargar el CSV.');
    const nombre = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? `${clave}.csv`;
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = nombre;
    a.click();
    URL.revokeObjectURL(url);
  },
};

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const TIPOS: Record<string, string> = {
  PREVENTIVO: 'Preventivo',
  CORRECTIVO: 'Correctivo',
  REFACCION: 'Refacción',
  SERVICIO_EXTERNO: 'Servicio externo',
  ABIERTA: 'Abierta',
  CERRADA: 'Cerrada',
  ENTRADA: 'Entrada',
  SALIDA_ORDEN: 'Salida a orden',
  SALIDA_AJUSTE: 'Salida por ajuste',
  DEVOLUCION: 'Devolución',
};

/** A cell as people read it. A pending amount (null) shows as "Pendiente", never $0. */
export function celda(c: Columna, v: Valor): string {
  if (v === null) return c.tipo === 'centavos' ? 'Pendiente' : '—';
  switch (c.tipo) {
    case 'centavos':
      return dinero(v as number);
    case 'horas':
      return `${(v as number).toLocaleString('es-MX', { maximumFractionDigits: 1 })} h`;
    case 'entero':
      return (v as number).toLocaleString('es-MX');
    case 'decimal':
      return (v as number).toLocaleString('es-MX', { maximumFractionDigits: 3 });
    case 'si_no':
      return v ? 'Sí' : 'No';
    case 'mes': {
      const [y, m] = String(v).split('-');
      return `${MESES[Number(m) - 1]} ${y}`;
    }
    default:
      return TIPOS[String(v)] ?? String(v);
  }
}

export function alineadaDerecha(c: Columna): boolean {
  return c.tipo === 'centavos' || c.tipo === 'entero' || c.tipo === 'decimal' || c.tipo === 'horas';
}
