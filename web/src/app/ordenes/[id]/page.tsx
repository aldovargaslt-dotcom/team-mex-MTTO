'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { MaintenanceTypeBadge } from '@/components/MaintenanceTypeBadge';
import { ReadStatus } from '@/components/ReadStatus';
import { RoleGate } from '@/components/RoleGate';
import { Dato, EstadoOrdenBadge, Vacio } from '@/components/core/CoreBits';
import { Badge } from '@/components/ui/badge';
import { PageHeader } from '@/components/ui/field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { coreApi, dinero, fecha, horas, type OrdenDetalle } from '@/lib/core';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

/** Orden page, read-only in slice 1. Cost lines show pending amounts as pending. */
export default function OrdenPage() {
  return (
    <RoleGate allow={['SUPERVISOR', 'ADMIN_DIRECTIVO']}>
      <OrdenVista />
    </RoleGate>
  );
}

function OrdenVista() {
  const { id } = useParams<{ id: string }>();
  const { role } = useRole();
  const orden = useReadResource(role ? `${role}|${id}` : null, () => coreApi.orden({ role: role! }, id));
  const o = orden.data;
  return (
    <section>
      <PageHeader
        kicker={o ? <Link href={`/expediente/${o.unidadId}`}>{o.numeroInterno} · {o.placas}</Link> : <Link href="/ordenes">Órdenes</Link>}
        title={o ? `Orden ${o.folio}` : 'Orden'}
      />
      <ReadStatus loading={orden.loading} error={orden.error} loadingText="Cargando orden…" errorText="No se pudo cargar la orden." retry={orden.retry} />
      {o ? <Detalle o={o} /> : null}
    </section>
  );
}

function Detalle({ o }: { o: OrdenDetalle }) {
  const conocidos = o.lineas.filter((l) => l.netoCentavos != null);
  const pendientes = o.lineas.length - conocidos.length;
  const neto = conocidos.reduce((s, l) => s + (l.netoCentavos ?? 0), 0);
  return (
    <>
      <p className="mb-3 flex flex-wrap items-center gap-2">
        <MaintenanceTypeBadge type={o.tipo} />
        <EstadoOrdenBadge estado={o.estado} />
        <span className="text-[13px]">{o.sistema}</span>
        {o.retroactiva ? <Badge variant="secondary">Retroactiva</Badge> : null}
        {!o.detieneUnidad ? <Badge variant="outline">No detiene la unidad</Badge> : null}
      </p>
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Dato label="Apertura">{fecha(o.abiertaAt)}</Dato>
        <Dato label={o.estado === 'CANCELADA' ? 'Cancelación' : 'Cierre'}>{o.estado === 'CANCELADA' ? fecha(o.canceladaAt) : o.cerradaAt ? fecha(o.cerradaAt) : 'Abierta'}</Dato>
        <Dato label="Duración de orden">{o.estado === 'CANCELADA' ? '—' : `${horas(o.duracionHoras)}${o.estado === 'ABIERTA' ? ' (en curso)' : ''}`}</Dato>
        <Dato label="Km al abrir">{o.kmApertura == null ? 'Sin dato' : `${o.kmApertura.toLocaleString('es-MX')} km`}</Dato>
      </div>
      {o.motivoCancelacion ? <p className="mb-3 text-[13px]">Motivo de cancelación: {o.motivoCancelacion}</p> : null}
      {o.descripcion ? <p className="mb-4 whitespace-pre-line text-[13px]">{o.descripcion}</p> : null}

      <h2 className="mb-2 text-[15px] font-semibold text-navy">Costos</h2>
      {o.lineas.length === 0 ? <Vacio>Esta orden no tiene costos atribuidos.</Vacio> : (
        <>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Concepto</TableHead>
                <TableHead>Sistema</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead className="text-right">Sin IVA</TableHead>
                <TableHead className="text-right">IVA</TableHead>
                <TableHead className="text-right">Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {o.lineas.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>
                    {l.descripcion}
                    <span className="block text-[12px] text-muted-foreground">
                      {l.tipo === 'REFACCION' ? `Refacción · ${l.cantidad ?? ''}` : `Servicio externo${l.proveedor ? ` · ${l.proveedor}` : ''}`}
                    </span>
                  </TableCell>
                  <TableCell>{l.sistema}</TableCell>
                  <TableCell className="tabular-nums">{l.reconocidoEl}</TableCell>
                  <TableCell className={`text-right tabular-nums ${l.netoCentavos == null ? 'text-status-warning-fg' : ''}`}>{dinero(l.netoCentavos)}</TableCell>
                  <TableCell className={`text-right tabular-nums ${l.impuestoCentavos == null ? 'text-status-warning-fg' : ''}`}>{dinero(l.impuestoCentavos)}</TableCell>
                  <TableCell className="text-right tabular-nums">{dinero(l.totalCentavos)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <p className="mt-2 text-right text-[13px] tabular-nums">
            Conocido sin IVA: <strong>{dinero(neto)}</strong>
            {pendientes > 0 ? <span className="ml-1.5 text-status-warning-fg">+ {pendientes} pendiente{pendientes === 1 ? '' : 's'}</span> : null}
          </p>
        </>
      )}
    </>
  );
}
