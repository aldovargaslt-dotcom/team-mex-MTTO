'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ReadStatus } from '@/components/ReadStatus';
import { RoleGate } from '@/components/RoleGate';
import { Vacio } from '@/components/core/CoreBits';
import { GraficaReporte } from '@/components/core/GraficaReporte';
import { Button } from '@/components/ui/button';
import { Field, FormAlert, PageHeader } from '@/components/ui/field';
import { Input, NativeSelect } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { HttpError } from '@/lib/api';
import { coreApi, dinero, periodoPorDefecto } from '@/lib/core';
import { inventarioApi } from '@/lib/core-inventario';
import { alineadaDerecha, celda, reportesApi, type ReporteInfo, type ReporteTabla } from '@/lib/core-reportes';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';


/**
 * Reportes (docs/features/reportes/SHAPE.md): pick a report, period and
 * filters; see the table and export it as CSV. Every report is one documented
 * SQL view (docs/features/reportes/SQL.md).
 */
export default function ReportesPage() {
  return (
    <RoleGate allow={['SUPERVISOR', 'ADMIN_DIRECTIVO']}>
      <Suspense fallback={null}>
        <Reportes />
      </Suspense>
    </RoleGate>
  );
}

function Reportes() {
  const { role } = useRole();
  const catalogo = useReadResource(role ? `${role}|reportes` : null, () => reportesApi.catalogo({ role: role! }));
  const catalogos = useReadResource(role, () => coreApi.catalogos({ role: role! }));
  const unidades = useReadResource(role, () => coreApi.unidades({ role: role! }, new URLSearchParams()));
  const refacciones = useReadResource(role ? `${role}|reportes-refacciones` : null, () => inventarioApi.items({ role: role! }, new URLSearchParams({ estado: 'todos' })));
  // The address can open a report and filter, e.g. from a refacción's page.
  const inicial = useSearchParams();
  const [clave, setClave] = useState(inicial.get('reporte') ?? 'costo-unidad');
  const [periodo, setPeriodo] = useState(periodoPorDefecto);
  const [filtros, setFiltros] = useState({ unidad: '', tipo: '', sistema: '', refaccion: inicial.get('refaccion') ?? '' });
  const [descargando, setDescargando] = useState(false);
  const [error, setError] = useState('');
  const info = catalogo.data?.find((r) => r.clave === clave);

  const params = new URLSearchParams();
  if (info?.conPeriodo) {
    params.set('desde', periodo.desde);
    params.set('hasta', periodo.hasta);
  }
  for (const f of info?.filtros ?? []) if (filtros[f]) params.set(f, filtros[f]);
  const periodoValido = !info?.conPeriodo || (periodo.desde && periodo.hasta && periodo.desde <= periodo.hasta);
  const tabla = useReadResource(
    role && info && periodoValido ? `${role}|reporte|${clave}|${params.toString()}` : null,
    () => reportesApi.tabla({ role: role! }, clave, params),
    true,
  );

  async function descargar() {
    setDescargando(true);
    setError('');
    try {
      await reportesApi.descargar({ role: role! }, clave, params);
    } catch (e) {
      setError(e instanceof HttpError ? e.message : 'No se pudo descargar el CSV.');
    } finally {
      setDescargando(false);
    }
  }

  return (
    <section>
      <PageHeader
        title="Reportes"
        lede="Costos y tiempos de mantenimiento. Se compara sin IVA; lo pendiente se cuenta aparte, nunca como $0."
        actions={info && tabla.data ? <Button variant="secondary" disabled={descargando} onClick={() => void descargar()}>{descargando ? 'Preparando…' : 'Descargar CSV'}</Button> : null}
      />
      <ReadStatus loading={catalogo.loading} error={catalogo.error} loadingText="Cargando reportes…" errorText="No se pudieron cargar los reportes." retry={catalogo.retry} />
      {catalogo.data ? (
        <div className="mb-3 flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-end">
          <Field label="Reporte" htmlFor="reporte">
            <NativeSelect id="reporte" className="lg:w-auto" value={clave} onChange={(e) => setClave(e.target.value)}>
              {catalogo.data.map((r) => <option key={r.clave} value={r.clave}>{r.titulo}</option>)}
            </NativeSelect>
          </Field>
          {info?.conPeriodo ? (
            <div className="grid grid-cols-2 gap-2">
              <Field label="Desde" htmlFor="desde">
                <Input id="desde" type="month" value={periodo.desde} onChange={(e) => setPeriodo((p) => ({ ...p, desde: e.target.value }))} />
              </Field>
              <Field label="Hasta" htmlFor="hasta">
                <Input id="hasta" type="month" value={periodo.hasta} onChange={(e) => setPeriodo((p) => ({ ...p, hasta: e.target.value }))} />
              </Field>
            </div>
          ) : null}
          {info?.filtros.includes('unidad') ? (
            <Field label="Unidad" htmlFor="f-unidad">
              <NativeSelect id="f-unidad" className="lg:w-auto" value={filtros.unidad} onChange={(e) => setFiltros((f) => ({ ...f, unidad: e.target.value }))}>
                <option value="">Todas</option>
                {unidades.data?.map((u) => <option key={u.id} value={u.id}>{u.numeroInterno}</option>)}
              </NativeSelect>
            </Field>
          ) : null}
          {info?.filtros.includes('refaccion') ? (
            <Field label="Refacción" htmlFor="f-refaccion">
              <NativeSelect id="f-refaccion" className="lg:w-auto" value={filtros.refaccion} onChange={(e) => setFiltros((f) => ({ ...f, refaccion: e.target.value }))}>
                <option value="">Todas</option>
                {refacciones.data?.map((r) => <option key={r.id} value={r.id}>{r.nombre}{r.sku ? ` · ${r.sku}` : ''}</option>)}
              </NativeSelect>
            </Field>
          ) : null}
          {info?.filtros.includes('tipo') ? (
            <Field label="Tipo" htmlFor="f-tipo">
              <NativeSelect id="f-tipo" className="lg:w-auto" value={filtros.tipo} onChange={(e) => setFiltros((f) => ({ ...f, tipo: e.target.value }))}>
                <option value="">Preventivo y correctivo</option>
                <option value="PREVENTIVO">Preventivo</option>
                <option value="CORRECTIVO">Correctivo</option>
              </NativeSelect>
            </Field>
          ) : null}
          {info?.filtros.includes('sistema') ? (
            <Field label="Sistema" htmlFor="f-sistema">
              <NativeSelect id="f-sistema" className="lg:w-auto" value={filtros.sistema} onChange={(e) => setFiltros((f) => ({ ...f, sistema: e.target.value }))}>
                <option value="">Todos</option>
                {catalogos.data?.sistemas.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
              </NativeSelect>
            </Field>
          ) : null}
        </div>
      ) : null}
      {info ? (
        <p className="mb-3 text-[13px] text-muted-foreground">
          {info.descripcion} <span className="whitespace-nowrap">Vista SQL: <code>{info.vista}</code></span>
        </p>
      ) : null}
      {!periodoValido ? <FormAlert>El mes inicial debe ser igual o anterior al final.</FormAlert> : null}
      <FormAlert>{error}</FormAlert>
      <ReadStatus loading={tabla.loading && !tabla.data} error={tabla.error} loadingText="Cargando reporte…" errorText="No se pudo cargar el reporte." retry={tabla.retry} />
      {tabla.data && info ? <Resultado t={tabla.data} info={info} /> : null}
    </section>
  );
}

function Resultado({ t, info }: { t: ReporteTabla; info: ReporteInfo }) {
  if (t.filas.length === 0) return <Vacio>No hay datos para este periodo y filtros.</Vacio>;
  const sumables = t.columnas.filter((c) => c.tipo === 'centavos' || c.clave.startsWith('lineas'));
  const total = (clave: string) => t.filas.reduce((s, f) => s + (typeof f[clave] === 'number' ? (f[clave] as number) : 0), 0);
  const pendientes = t.columnas.some((c) => c.clave === 'lineas_monto_pendiente') ? total('lineas_monto_pendiente') : 0;
  const conTotal = sumables.length > 0 && info.clave !== 'costos-pendientes' && t.columnas.some((c) => c.clave === 'lineas');
  return (
    <>
      <p className="mb-2 text-[13px] tabular-nums text-muted-foreground">
        {t.filas.length.toLocaleString('es-MX')} fila{t.filas.length === 1 ? '' : 's'}
        {conTotal ? <> · neto conocido {dinero(total('neto_conocido_centavos'))}</> : null}
        {pendientes > 0 ? <span className="ml-1.5 text-status-warning-fg">+ {pendientes} línea{pendientes === 1 ? '' : 's'} con monto pendiente</span> : null}
        {t.truncado ? <span className="ml-1.5">· se muestran las primeras 20,000; acote el periodo</span> : null}
      </p>
      {t.grafica ? <GraficaReporte g={t.grafica} /> : null}
      <Table>
        <TableHeader>
          <TableRow>
            {t.columnas.map((c) => <TableHead key={c.clave} className={alineadaDerecha(c) ? 'text-right' : undefined}>{c.etiqueta}</TableHead>)}
          </TableRow>
        </TableHeader>
        <TableBody>
          {t.filas.map((f, i) => (
            <TableRow key={i}>
              {t.columnas.map((c) => {
                const pendiente = (c.tipo === 'centavos' && f[c.clave] === null) || (c.clave === 'lineas_monto_pendiente' && (f[c.clave] as number) > 0);
                return (
                  <TableCell key={c.clave} className={`${alineadaDerecha(c) ? 'text-right tabular-nums' : ''} ${pendiente ? 'text-status-warning-fg' : ''} whitespace-nowrap`}>
                    {celda(c, f[c.clave])}
                  </TableCell>
                );
              })}
            </TableRow>
          ))}
          {conTotal ? (
            <TableRow className="font-semibold">
              {t.columnas.map((c, i) => (
                <TableCell key={c.clave} className={alineadaDerecha(c) ? 'text-right tabular-nums' : undefined}>
                  {i === 0 ? 'Total' : sumables.includes(c) ? celda(c, total(c.clave)) : ''}
                </TableCell>
              ))}
            </TableRow>
          ) : null}
        </TableBody>
      </Table>
    </>
  );
}
