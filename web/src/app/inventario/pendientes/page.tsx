'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import { ReadStatus } from '@/components/ReadStatus';
import { Vacio } from '@/components/core/CoreBits';
import { useCapacidades } from '@/components/core/useCapacidades';
import { Button } from '@/components/ui/button';
import { Field, FormAlert, PageHeader } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { HttpError } from '@/lib/api';
import { centavosDe, dinero, fecha } from '@/lib/core';
import { cantidad, inventarioApi, type EntradaPendiente } from '@/lib/core-inventario';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

/**
 * Entradas sin costo. Completing one values the units still on hand and fills
 * the pending refacción lines of the órdenes that used them.
 */
export default function EntradasPendientesPage() {
  const { role } = useRole();
  const caps = useCapacidades();
  const lista = useReadResource(role ? `${role}|entradas-pendientes` : null, () => inventarioApi.pendientes({ role: role! }), true);
  return (
    <section>
      <PageHeader
        kicker={<Link href="/inventario">Existencias</Link>}
        title="Entradas sin costo"
        lede="Refacciones que llegaron sin factura. Al capturar el costo se valoran las que quedan y se completan las órdenes que ya las usaron."
      />
      <ReadStatus loading={lista.loading && !lista.data} error={lista.error} loadingText="Cargando entradas…" errorText="No se pudieron cargar las entradas sin costo." retry={lista.retry} />
      {lista.data && lista.data.length === 0 ? <Vacio>Todas las entradas tienen costo.</Vacio> : null}
      {lista.data && lista.data.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {lista.data.map((e) => <Pendiente key={e.id} e={e} puede={caps.entradasInventario} onListo={lista.retry} />)}
        </ul>
      ) : null}
    </section>
  );
}

function Pendiente({ e, puede, onListo }: { e: EntradaPendiente; puede: boolean; onListo: () => void }) {
  const { role } = useRole();
  const [abierto, setAbierto] = useState(false);
  const [modo, setModo] = useState<'unitario' | 'total'>('unitario');
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const monto = centavosDe(texto);
  const total = monto == null ? monto : modo === 'total' ? monto : Math.round(monto * e.cantidad);
  const usadas = e.cantidad - e.pendienteRestante;

  async function enviar(event: FormEvent) {
    event.preventDefault();
    if (total == null) return setError('Escriba el costo en pesos, por ejemplo 1250.50.');
    setSaving(true);
    setError('');
    try {
      await inventarioApi.completarCosto({ role: role! }, e.id, total);
      onListo();
    } catch (err) {
      setError(err instanceof HttpError ? err.message : 'No se pudo completar el costo.');
      setSaving(false);
    }
  }

  return (
    <li className="rounded-md border border-border bg-card p-3 text-[13px]">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link href={`/inventario/${e.itemId}`} className="font-medium underline-offset-4 hover:underline">{e.item}</Link>
          <p className="text-[12px] text-muted-foreground">
            {fecha(e.ocurridoAt)}{e.proveedor ? ` · ${e.proveedor}` : ''}{e.documento ? ` · ${e.documento}` : ''}
          </p>
        </div>
        <div className="tabular-nums sm:text-right">
          <p className="font-semibold">{cantidad(e.cantidad)} entraron</p>
          {usadas > 0 ? <p className="text-status-warning-fg">{cantidad(usadas)} ya salieron con costo pendiente</p> : null}
        </div>
      </div>
      {puede && !abierto ? <Button variant="secondary" size="compact" className="mt-2" onClick={() => setAbierto(true)}>Completar costo</Button> : null}
      {abierto ? (
        <form onSubmit={enviar} className="mt-2 flex max-w-md flex-col gap-2" noValidate>
          <Field label="Costo sin IVA" htmlFor={`costo-${e.id}`}>
            <div className="flex gap-2">
              <select aria-label="Tipo de costo" className="h-11 rounded-md border border-input bg-background px-2 text-[14px] md:h-9 md:text-[13px]" value={modo} onChange={(x) => setModo(x.target.value as 'unitario' | 'total')}>
                <option value="unitario">Por unidad</option>
                <option value="total">Total de la entrada</option>
              </select>
              <Input id={`costo-${e.id}`} inputMode="decimal" value={texto} onChange={(x) => setTexto(x.target.value)} autoComplete="off" />
            </div>
          </Field>
          {total != null ? <p className="text-[12px] tabular-nums text-muted-foreground">Total de la entrada: {dinero(total)}. Se captura una sola vez.</p> : null}
          <FormAlert>{error}</FormAlert>
          <div className="flex gap-2">
            <Button type="submit" size="compact" disabled={saving}>{saving ? 'Guardando…' : 'Guardar costo'}</Button>
            <Button type="button" variant="outline" size="compact" onClick={() => setAbierto(false)}>Cancelar</Button>
          </div>
        </form>
      ) : null}
    </li>
  );
}
