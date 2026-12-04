'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { ReadStatus } from '@/components/ReadStatus';
import { Dato, Vacio } from '@/components/core/CoreBits';
import { useCapacidades } from '@/components/core/useCapacidades';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Field, FormAlert, PageHeader } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { HttpError } from '@/lib/api';
import { dinero, fecha } from '@/lib/core';
import { TIPO_MOVIMIENTO, cantidad, cantidadDe, inventarioApi, type ItemDetalle, type Movimiento } from '@/lib/core-inventario';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

/** Item page: stock, weighted average, actions and every movimiento. */
export default function RefaccionPage() {
  const { id } = useParams<{ id: string }>();
  const { role } = useRole();
  const caps = useCapacidades();
  const item = useReadResource(role ? `${role}|item|${id}` : null, () => inventarioApi.item({ role: role! }, id), true);
  const [ajustando, setAjustando] = useState(false);
  const i = item.data;
  return (
    <section>
      <PageHeader
        kicker={<Link href="/inventario">Existencias</Link>}
        title={i?.nombre ?? 'Refacción'}
        actions={
          i ? (
            <>
              {caps.entradasInventario && i.activo ? <Button asChild><Link href={`/inventario/entrada?item=${i.id}`}>Registrar entrada</Link></Button> : null}
              {caps.catalogoInventario ? <Button variant="secondary" asChild><Link href={`/inventario/${i.id}/editar`}>Corregir</Link></Button> : null}
            </>
          ) : null
        }
      />
      <ReadStatus loading={item.loading && !i} error={item.error} loadingText="Cargando refacción…" errorText="No se pudo cargar la refacción." retry={item.retry} />
      {i ? (
        <>
          <p className="mb-3 flex flex-wrap items-center gap-2 text-[13px]">
            <span>{i.familia}</span>
            {i.sku ? <span className="text-muted-foreground">· {i.sku}</span> : null}
            {i.proveedor ? <span className="text-muted-foreground">· Proveedor habitual: {i.proveedor}</span> : null}
            {i.bajoMinimo ? <Badge variant="warning">Stock bajo</Badge> : null}
            {!i.activo ? <Badge variant="muted">Desactivada</Badge> : null}
          </p>
          <div className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
            <Dato label="Existencia">{cantidad(i.cantidad, i.unidadMedida)}</Dato>
            <Dato label="Costo promedio sin IVA">{dinero(i.costoPromedioCentavos)}</Dato>
            <Dato label="Valor conocido sin IVA">{dinero(i.valorCentavos)}</Dato>
            <Dato label="Mínimo">{i.minQty == null ? 'Sin aviso' : cantidad(i.minQty)}</Dato>
          </div>
          {i.cantidadSinCosto > 0 ? (
            <p className="mb-3 rounded-md bg-status-warning-bg px-3 py-2 text-[13px] text-status-warning-fg">
              {cantidad(i.cantidadSinCosto, i.unidadMedida)} entraron sin costo y no cuentan en el promedio.{' '}
              <Link href="/inventario/pendientes" className="underline">Completar costos</Link>
            </p>
          ) : null}
          {caps.entradasInventario && i.cantidad > 0 ? (
            ajustando ? (
              <Ajuste item={i} onListo={() => { setAjustando(false); item.retry(); }} onCancelar={() => setAjustando(false)} />
            ) : (
              <Button variant="secondary" size="compact" className="mb-4" onClick={() => setAjustando(true)}>Salida por ajuste</Button>
            )
          ) : null}
          <div className="mb-2 mt-2 flex items-baseline justify-between gap-3">
            <h2 className="text-[15px] font-semibold text-navy">Movimientos</h2>
            <Link href={`/reportes?reporte=movimientos-inventario&refaccion=${i.id}`} className="text-[13px] underline underline-offset-4">
              Ver en Reportes y descargar
            </Link>
          </div>
          {i.movimientos.length === 0 ? <Vacio>Sin movimientos. Registre una entrada para sumar existencia.</Vacio> : (
            <ul className="flex flex-col gap-2">
              {i.movimientos.map((m) => <MovimientoFila key={m.id} m={m} unidad={i.unidadMedida} />)}
            </ul>
          )}
        </>
      ) : null}
    </section>
  );
}

function MovimientoFila({ m, unidad }: { m: Movimiento; unidad: string }) {
  const titulo = m.reversion ? 'Devolución' : TIPO_MOVIMIENTO[m.tipo];
  return (
    <li className="flex flex-col gap-1 rounded-md border border-border bg-card p-3 text-[13px] sm:flex-row sm:items-start sm:justify-between">
      <div>
        <p className="font-medium">
          {titulo}
          {m.ordenId ? <> · <Link href={`/ordenes/${m.ordenId}`} className="underline">Orden {m.folio}</Link> ({m.numeroInterno})</> : null}
        </p>
        <p className="text-[12px] text-muted-foreground">
          {fecha(m.ocurridoAt)}{m.hechoPor ? ` · ${m.hechoPor}` : ''}
          {m.proveedor ? ` · ${m.proveedor}` : ''}{m.documento ? ` · ${m.documento}` : ''}
        </p>
        {m.motivo ? <p className="text-[12px]">{m.motivo}</p> : null}
        {m.costoCompletadoAt ? <p className="text-[12px] text-muted-foreground">Costo completado {fecha(m.costoCompletadoAt)}{m.costoCompletadoPor ? ` por ${m.costoCompletadoPor}` : ''}</p> : null}
      </div>
      <div className="tabular-nums sm:text-right">
        <p className="font-semibold">{m.cantidad > 0 ? '+' : ''}{cantidad(m.cantidad, unidad)}</p>
        <p className={m.costoCentavos == null ? 'text-status-warning-fg' : 'text-muted-foreground'}>
          {m.costoCentavos == null ? 'Costo pendiente' : dinero(m.costoCentavos)}
        </p>
      </div>
    </li>
  );
}

function Ajuste({ item, onListo, onCancelar }: { item: ItemDetalle; onListo: () => void; onCancelar: () => void }) {
  const { role } = useRole();
  const [texto, setTexto] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function enviar(event: FormEvent) {
    event.preventDefault();
    const n = cantidadDe(texto);
    if (n === undefined) return setError('La cantidad debe ser mayor que cero, con hasta 3 decimales.');
    if (n > item.cantidad) return setError(`Solo hay ${cantidad(item.cantidad, item.unidadMedida)}.`);
    if (!motivo.trim()) return setError('Indique el motivo del ajuste.');
    setSaving(true);
    setError('');
    try {
      await inventarioApi.salidaAjuste({ role: role! }, item.id, n, motivo.trim());
      onListo();
    } catch (e) {
      setError(e instanceof HttpError ? e.message : 'No se pudo registrar el ajuste.');
      setSaving(false);
    }
  }

  return (
    <form onSubmit={enviar} className="mb-4 flex max-w-md flex-col gap-2 rounded-md border border-border bg-card p-3" noValidate>
      <h3 className="text-[14px] font-semibold text-navy">Salida por ajuste</h3>
      <p className="text-[13px]">Para conteos, mermas o una entrada capturada de más. No cuenta como costo de ninguna unidad. Para usar una refacción en una unidad, agréguela en la orden.</p>
      <Field label={`Cantidad (${item.unidadMedida})`} htmlFor="ajuste-cantidad">
        <Input id="ajuste-cantidad" inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" />
      </Field>
      <Field label="Motivo" htmlFor="ajuste-motivo">
        <Input id="ajuste-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} autoComplete="off" placeholder="Ej. Conteo físico" />
      </Field>
      <FormAlert>{error}</FormAlert>
      <div className="flex gap-2">
        <Button type="submit" size="compact" disabled={saving}>{saving ? 'Guardando…' : 'Registrar salida'}</Button>
        <Button type="button" variant="outline" size="compact" onClick={onCancelar}>Cancelar</Button>
      </div>
    </form>
  );
}
