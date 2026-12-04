'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { MaintenanceTypeBadge } from '@/components/MaintenanceTypeBadge';
import { ReadStatus } from '@/components/ReadStatus';
import { RoleGate } from '@/components/RoleGate';
import { Dato, EstadoOrdenBadge, Vacio } from '@/components/core/CoreBits';
import { RefaccionForm } from '@/components/core/RefaccionForm';
import { ServicioForm } from '@/components/core/ServicioForm';
import { useCapacidades } from '@/components/core/useCapacidades';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FormAlert, PageHeader } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { HttpError } from '@/lib/api';
import { EVENTO_ORDEN, coreApi, dinero, fecha, horas, hoy, type Catalogo, type LineaCosto, type OrdenDetalle } from '@/lib/core';
import { cantidad } from '@/lib/core-inventario';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

/** Orden page: header, actions, cost lines with corrections and bitácora. */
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
  const orden = useReadResource(role ? `${role}|${id}` : null, () => coreApi.orden({ role: role! }, id), true);
  const eventos = useReadResource(role ? `${role}|${id}|eventos` : null, () => coreApi.eventos({ role: role! }, id), true);
  const catalogos = useReadResource(role, () => coreApi.catalogos({ role: role! }));
  const caps = useCapacidades();
  const recargar = () => {
    orden.retry();
    eventos.retry();
  };
  const o = orden.data;
  return (
    <section>
      <PageHeader
        kicker={o ? <Link href={`/expediente/${o.unidadId}`}>{o.numeroInterno} · {o.placas}</Link> : <Link href="/ordenes">Órdenes</Link>}
        title={o ? `Orden ${o.folio}` : 'Orden'}
        actions={o && caps.gestionaOrdenes && o.estado !== 'CANCELADA' ? <Button variant="outline" asChild><Link href={`/ordenes/${o.id}/editar`}>Corregir</Link></Button> : null}
      />
      <ReadStatus loading={orden.loading && !o} error={orden.error} loadingText="Cargando orden…" errorText="No se pudo cargar la orden." retry={orden.retry} />
      {o ? (
        <>
          <Encabezado o={o} />
          {caps.gestionaOrdenes ? <AccionesOrden o={o} onListo={recargar} /> : null}
          <Costos o={o} sistemas={catalogos.data?.sistemas ?? []} puedeAtribuir={caps.atribuyeCostos} onCambio={recargar} />
          <h2 className="mb-2 mt-6 text-[15px] font-semibold text-navy">Bitácora</h2>
          {eventos.data && eventos.data.length > 0 ? (
            <ol className="flex flex-col gap-1 text-[13px]">
              {eventos.data.map((e, i) => (
                <li key={i} className="flex flex-col sm:flex-row sm:gap-2">
                  <span className="text-muted-foreground tabular-nums">{fecha(e.hechoAt)}</span>
                  <span>{e.hechoPor}: {EVENTO_ORDEN[e.evento]}{e.detalle ? ` — ${e.detalle}` : ''}</span>
                </li>
              ))}
            </ol>
          ) : <p className="text-[13px] text-muted-foreground">Sin movimientos registrados.</p>}
        </>
      ) : null}
    </section>
  );
}

function Encabezado({ o }: { o: OrdenDetalle }) {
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
    </>
  );
}

function AccionesOrden({ o, onListo }: { o: OrdenDetalle; onListo: () => void }) {
  const { role } = useRole();
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  if (o.estado === 'CANCELADA') return null;

  async function hacer(op: () => Promise<unknown>) {
    setSaving(true);
    setError('');
    try {
      await op();
      setCancelando(false);
      onListo();
    } catch (e) {
      setError(e instanceof HttpError ? e.message : 'No se pudo completar la acción.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mb-4 flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {o.estado === 'ABIERTA' ? (
          <Button disabled={saving} onClick={() => window.confirm(`¿Cerrar la orden ${o.folio} ahora?`) && void hacer(() => coreApi.cerrarOrden({ role: role! }, o.id))}>
            Cerrar orden
          </Button>
        ) : null}
        {!cancelando ? <Button variant="secondary" disabled={saving} onClick={() => setCancelando(true)}>Cancelar orden</Button> : null}
      </div>
      {cancelando ? (
        <form
          className="flex max-w-md flex-col gap-2 rounded-md border border-border bg-card p-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!motivo.trim()) return setError('Indique el motivo de la cancelación.');
            void hacer(() => coreApi.cancelarOrden({ role: role! }, o.id, motivo.trim()));
          }}
        >
          <p className="text-[13px]">Una orden cancelada y sus costos dejan de contar en los reportes. No se puede deshacer.</p>
          <Field label="Motivo" htmlFor="motivo-cancelacion">
            <Input id="motivo-cancelacion" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} autoComplete="off" />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" disabled={saving}>Confirmar cancelación</Button>
            <Button type="button" variant="outline" onClick={() => setCancelando(false)}>Volver</Button>
          </div>
        </form>
      ) : null}
      <FormAlert>{error}</FormAlert>
    </div>
  );
}

function Costos({ o, sistemas, puedeAtribuir, onCambio }: { o: OrdenDetalle; sistemas: Catalogo[]; puedeAtribuir: boolean; onCambio: () => void }) {
  const [agregando, setAgregando] = useState<'servicio' | 'refaccion' | null>(null);
  const vigentes = o.lineas.filter((l) => !l.anulada);
  const anuladas = o.lineas.filter((l) => l.anulada);
  const conocidos = vigentes.filter((l) => l.netoCentavos != null);
  const pendientes = vigentes.length - conocidos.length;
  const neto = conocidos.reduce((s, l) => s + (l.netoCentavos ?? 0), 0);
  const editable = puedeAtribuir && o.estado !== 'CANCELADA';
  const fechaSugerida = o.cerradaAt ? new Date(o.cerradaAt).toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' }) : hoy();

  return (
    <>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="text-[15px] font-semibold text-navy">Costos</h2>
        {editable && !agregando ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="secondary" size="compact" onClick={() => setAgregando('refaccion')}>Agregar refacción</Button>
            <Button variant="secondary" size="compact" onClick={() => setAgregando('servicio')}>Agregar servicio externo</Button>
          </div>
        ) : null}
      </div>
      {agregando === 'servicio' ? (
        <div className="mb-3 max-w-md">
          <ServicioForm ordenId={o.id} sistemaOrden={o.sistemaId} sistemas={sistemas} fechaSugerida={fechaSugerida} onListo={() => { setAgregando(null); onCambio(); }} onCancelar={() => setAgregando(null)} />
        </div>
      ) : null}
      {agregando === 'refaccion' ? (
        <div className="mb-3 max-w-md">
          <RefaccionForm ordenId={o.id} sistemas={sistemas} onListo={() => { setAgregando(null); onCambio(); }} onCancelar={() => setAgregando(null)} />
        </div>
      ) : null}
      {vigentes.length === 0 && !agregando ? <Vacio>Esta orden no tiene costos atribuidos.</Vacio> : null}
      <ul className="flex flex-col gap-2">
        {vigentes.map((l) => <Linea key={`${l.id}|${l.version}`} l={l} o={o} sistemas={sistemas} editable={editable} onCambio={onCambio} />)}
      </ul>
      {vigentes.length > 0 ? (
        <p className="mt-2 text-right text-[13px] tabular-nums">
          Conocido sin IVA: <strong>{dinero(neto)}</strong>
          {pendientes > 0 ? <span className="ml-1.5 text-status-warning-fg">+ {pendientes} pendiente{pendientes === 1 ? '' : 's'}</span> : null}
        </p>
      ) : null}
      {anuladas.length > 0 ? (
        <details className="mt-3 text-[13px]">
          <summary className="cursor-pointer text-muted-foreground">{anuladas.length} línea{anuladas.length === 1 ? '' : 's'} anulada{anuladas.length === 1 ? '' : 's'} (no cuentan)</summary>
          <ul className="mt-2 flex flex-col gap-2">
            {anuladas.map((l) => <Linea key={l.id} l={l} o={o} sistemas={sistemas} editable={false} onCambio={onCambio} />)}
          </ul>
        </details>
      ) : null}
    </>
  );
}

function Linea({ l, o, sistemas, editable, onCambio }: { l: LineaCosto; o: OrdenDetalle; sistemas: Catalogo[]; editable: boolean; onCambio: () => void }) {
  const { role } = useRole();
  const [modo, setModo] = useState<'ver' | 'corregir' | 'anular'>('ver');
  const [verHistorial, setVerHistorial] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const historial = useReadResource(verHistorial && role ? `${role}|hist|${l.id}|${l.version}` : null, () => coreApi.historial({ role: role! }, l.id));

  if (modo === 'corregir')
    return (
      <li className="max-w-md">
        <ServicioForm ordenId={o.id} sistemaOrden={o.sistemaId} sistemas={sistemas} linea={l} onListo={onCambio} onCancelar={() => setModo('ver')} />
      </li>
    );

  const pendiente = (v: number | null) => (v == null ? 'text-status-warning-fg' : '');
  return (
    <li className={`rounded-md border border-border bg-card p-3 ${l.anulada ? 'opacity-70' : ''}`}>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className={`font-medium ${l.anulada ? 'line-through' : ''}`}>{l.descripcion}</p>
          <p className="text-[12px] text-muted-foreground">
            {l.tipo === 'REFACCION' ? `Refacción · ${cantidad(l.cantidad, l.unidadMedida ?? undefined)}` : `Servicio externo${l.proveedor ? ` · ${l.proveedor}` : ''}`} · {l.sistema} · {l.reconocidoEl}
            {l.version > 1 ? ` · corregida (v${l.version})` : ''}
          </p>
          {l.anulada ? <p className="text-[12px]">Anulada: {l.motivoAnulacion}</p> : null}
          {!l.anulada && l.tipo === 'REFACCION' && l.netoCentavos == null ? (
            <p className="text-[12px] text-status-warning-fg">
              Salió de una entrada sin costo. <Link href="/inventario/pendientes" className="underline">Complete el costo de la entrada</Link> y esta línea se llena sola.
            </p>
          ) : null}
        </div>
        <div className="text-[13px] tabular-nums sm:text-right">
          <p>Sin IVA <span className={pendiente(l.netoCentavos)}>{dinero(l.netoCentavos)}</span></p>
          {l.tipo === 'REFACCION' ? (
            l.netoCentavos != null ? <p className="text-muted-foreground">Costo promedio de inventario</p> : null
          ) : (
            <p className="text-muted-foreground">IVA <span className={pendiente(l.impuestoCentavos)}>{dinero(l.impuestoCentavos)}</span> · Total {dinero(l.totalCentavos)}</p>
          )}
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {editable ? (
          <>
            <Button variant="secondary" size="compact" onClick={() => setModo('corregir')}>{l.tipo === 'SERVICIO_EXTERNO' && (l.netoCentavos == null || l.impuestoCentavos == null) ? 'Completar' : 'Corregir'}</Button>
            <Button variant="secondary" size="compact" onClick={() => setModo(modo === 'anular' ? 'ver' : 'anular')}>Anular</Button>
          </>
        ) : null}
        <Button variant="secondary" size="compact" aria-expanded={verHistorial} onClick={() => setVerHistorial((v) => !v)}>Historial</Button>
      </div>
      {modo === 'anular' ? (
        <form
          className="mt-2 flex max-w-md flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (!motivo.trim()) return setError('Indique por qué anula la línea.');
            coreApi.anularCosto({ role: role! }, l.id, l.version, motivo.trim()).then(onCambio, (err: unknown) =>
              setError(err instanceof HttpError ? err.message : 'No se pudo anular la línea.'),
            );
          }}
        >
          <p className="text-[13px]">
            La línea deja de contar en los reportes; se conserva en el historial.
            {l.tipo === 'REFACCION' ? ' La refacción regresa al inventario con su costo.' : ''}
          </p>
          <Field label="Motivo" htmlFor={`anular-${l.id}`}>
            <Input id={`anular-${l.id}`} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} autoComplete="off" placeholder="Ej. Capturada dos veces" />
          </Field>
          <div className="flex gap-2">
            <Button type="submit" size="compact">Confirmar anulación</Button>
            <Button type="button" variant="outline" size="compact" onClick={() => setModo('ver')}>Volver</Button>
          </div>
        </form>
      ) : null}
      <FormAlert>{error}</FormAlert>
      {verHistorial ? (
        historial.data ? (
          <ol className="mt-2 flex flex-col gap-1 border-t border-border pt-2 text-[12px]">
            {historial.data.versiones.map((v) => (
              <li key={v.version}>
                <span className="text-muted-foreground tabular-nums">v{v.version} · {fecha(v.hechoAt)} · {v.hechoPor}</span>
                <span className="block tabular-nums">Sin IVA {dinero(v.netoCentavos)} · IVA {dinero(v.impuestoCentavos)} · {v.reconocidoEl}{v.motivo ? ` — ${v.motivo}` : ' — captura original'}</span>
              </li>
            ))}
          </ol>
        ) : <ReadStatus loading={historial.loading} error={historial.error} loadingText="Cargando historial…" errorText="No se pudo cargar el historial." retry={historial.retry} />
      ) : null}
    </li>
  );
}
