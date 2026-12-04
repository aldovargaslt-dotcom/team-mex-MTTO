'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { MaintenanceTypeBadge } from '@/components/MaintenanceTypeBadge';
import { ReadStatus } from '@/components/ReadStatus';
import { RoleGate } from '@/components/RoleGate';
import { Dato, EstadoOrdenBadge, MontoConocido, Vacio } from '@/components/core/CoreBits';
import { useCapacidades } from '@/components/core/useCapacidades';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, PageHeader } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { coreApi, dinero, fecha, horas, periodoPorDefecto, type Expediente } from '@/lib/core';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

/** Expediente de unidad (docs/features/expediente/SHAPE.md), read-only. */
export default function ExpedientePage() {
  return (
    <RoleGate allow={['SUPERVISOR', 'ADMIN_DIRECTIVO']}>
      <ExpedienteVista />
    </RoleGate>
  );
}

function ExpedienteVista() {
  const { id } = useParams<{ id: string }>();
  const { role, isAdmin } = useRole();
  const [periodo, setPeriodo] = useState(periodoPorDefecto);
  const valido = /^\d{4}-\d{2}$/.test(periodo.desde) && /^\d{4}-\d{2}$/.test(periodo.hasta) && periodo.desde <= periodo.hasta;
  const key = role && valido ? `${role}|${id}|${periodo.desde}|${periodo.hasta}` : null;
  const exp = useReadResource(key, () => coreApi.expediente({ role: role! }, id, periodo.desde, periodo.hasta), true);
  const e = exp.data;
  const caps = useCapacidades();

  return (
    <section>
      <PageHeader
        kicker={<Link href="/unidades">Unidades</Link>}
        title={e ? e.unidad.numeroInterno : 'Expediente'}
        lede={e ? `${e.unidad.placas} · ${e.unidad.tipoUnidad} · ${e.unidad.sucursal}` : undefined}
        actions={
          e ? (
            <>
              {caps.gestionaOrdenes ? <Button asChild><Link href={`/ordenes/nueva?unidad=${id}`}>Nueva orden</Link></Button> : null}
              {isAdmin ? <Button variant="outline" asChild><Link href={`/expediente/${id}/editar`}>Editar unidad</Link></Button> : null}
            </>
          ) : null
        }
      />
      {e && !e.unidad.activa ? <p className="mb-3"><Badge variant="muted">Dada de baja</Badge></p> : null}
      {e?.unidad.fotoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- external URL entered by Admin
        <img src={e.unidad.fotoUrl} alt={`Foto de ${e.unidad.numeroInterno}`} className="mb-3 max-h-48 rounded-md border border-border object-cover" />
      ) : null}

      <div className="mb-4 flex flex-wrap items-end gap-2">
        <Field label="Desde" htmlFor="desde">
          <Input id="desde" type="month" value={periodo.desde} onChange={(ev) => setPeriodo((p) => ({ ...p, desde: ev.target.value }))} />
        </Field>
        <Field label="Hasta" htmlFor="hasta">
          <Input id="hasta" type="month" value={periodo.hasta} onChange={(ev) => setPeriodo((p) => ({ ...p, hasta: ev.target.value }))} />
        </Field>
        {!valido ? <p role="alert" className="text-[13px] text-destructive">“Desde” debe ser igual o anterior a “Hasta”.</p> : null}
      </div>

      <ReadStatus loading={exp.loading && !!key} error={exp.error} loadingText="Cargando expediente…" errorText="No se pudo cargar el expediente." retry={exp.retry} />
      {e ? <Contenido e={e} /> : null}
    </section>
  );
}

function Contenido({ e }: { e: Expediente }) {
  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Dato label="Costo de mantenimiento (sin IVA)"><MontoConocido costos={e.costos} /></Dato>
        <Dato label="Órdenes">{e.ordenes.cantidad}</Dato>
        <Dato label="Duración de órdenes">{horas(e.ordenes.duracionHoras)}</Dato>
        <Dato label="Tiempo fuera de servicio">{horas(e.horasFueraServicio)}</Dato>
      </div>
      {e.costos.lineas > 0 ? (
        <p className="mb-4 text-[12px] text-muted-foreground tabular-nums">
          IVA conocido {dinero(e.costos.impuestoConocidoCentavos)}
          {e.costos.lineasImpuestoPendiente > 0 ? ` · ${e.costos.lineasImpuestoPendiente} ${e.costos.lineasImpuestoPendiente === 1 ? 'línea' : 'líneas'} con IVA pendiente` : ''}
        </p>
      ) : null}

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <div>
          <h2 className="mb-2 text-[15px] font-semibold text-navy">Por tipo</h2>
          <Table>
            <TableHeader><TableRow><TableHead>Tipo</TableHead><TableHead>Órdenes</TableHead><TableHead>Costo sin IVA</TableHead></TableRow></TableHeader>
            <TableBody>
              {e.porTipo.map((t) => (
                <TableRow key={t.tipo}>
                  <TableCell><MaintenanceTypeBadge type={t.tipo} /></TableCell>
                  <TableCell className="tabular-nums">{t.ordenes}</TableCell>
                  <TableCell><MontoConocido costos={t.costos} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <div>
          <h2 className="mb-2 text-[15px] font-semibold text-navy">Por sistema</h2>
          {e.porSistema.length === 0 ? <Vacio>Sin costos en el periodo.</Vacio> : (
            <Table>
              <TableHeader><TableRow><TableHead>Sistema</TableHead><TableHead>Órdenes</TableHead><TableHead>Costo sin IVA</TableHead></TableRow></TableHeader>
              <TableBody>
                {e.porSistema.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>{s.nombre}</TableCell>
                    <TableCell className="tabular-nums">{s.ordenes}</TableCell>
                    <TableCell><MontoConocido costos={s.costos} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </div>

      <h2 className="mb-2 text-[15px] font-semibold text-navy">Órdenes del periodo</h2>
      {e.timeline.length === 0 ? <Vacio>No hay órdenes en el periodo elegido.</Vacio> : (
        <ol className="flex flex-col gap-2">
          {e.timeline.map((o) => (
            <li key={o.id}>
              <Link href={`/ordenes/${o.id}`} className="flex flex-col gap-1 rounded-md border border-border bg-card p-3 hover:bg-muted sm:flex-row sm:items-center sm:justify-between">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-medium tabular-nums">Orden {o.folio}</span>
                  <MaintenanceTypeBadge type={o.tipo} />
                  <EstadoOrdenBadge estado={o.estado} />
                  <span className="text-[13px]">{o.sistema}</span>
                  {o.retroactiva ? <Badge variant="secondary">Retroactiva</Badge> : null}
                </span>
                <span className="text-[12px] text-muted-foreground tabular-nums">
                  {fecha(o.abiertaAt)} · {o.enCurso ? `en curso, ${horas(o.duracionHoras)}` : horas(o.duracionHoras)} · {dinero(o.netoConocidoCentavos)}
                  {o.lineasMontoPendiente > 0 ? ` + ${o.lineasMontoPendiente} pendiente${o.lineasMontoPendiente === 1 ? '' : 's'}` : ''}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </>
  );
}
