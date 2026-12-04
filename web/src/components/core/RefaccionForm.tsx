'use client';

import { FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FormAlert } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { HttpError } from '@/lib/api';
import { dinero, type Catalogo } from '@/lib/core';
import { cantidad as mostrarCantidad, cantidadDe, inventarioApi } from '@/lib/core-inventario';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

const SELECT = 'h-11 rounded-md border border-input bg-background px-2 text-[14px] md:h-9 md:text-[13px]';

/**
 * Consume a refacción from Inventario on an orden. Its cost is the weighted
 * average at this moment; units that came in without cost stay pending.
 * docs/features/atribucion-costos/SHAPE.md.
 */
export function RefaccionForm({
  ordenId,
  sistemas,
  onListo,
  onCancelar,
}: {
  ordenId: string;
  sistemas: Catalogo[];
  onListo: () => void;
  onCancelar: () => void;
}) {
  const { role } = useRole();
  const items = useReadResource(role ? `${role}|items|activos` : null, () => inventarioApi.items({ role: role! }, new URLSearchParams({ estado: 'activos' })), true);
  const [itemId, setItem] = useState('');
  const [texto, setTexto] = useState('1');
  const [sistemaId, setSistema] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const conExistencia = items.data?.filter((i) => i.cantidad > 0) ?? [];
  const item = conExistencia.find((i) => i.id === itemId);
  const n = cantidadDe(texto);
  const conCosto = item ? item.cantidad - item.cantidadSinCosto : 0;

  async function enviar(event: FormEvent) {
    event.preventDefault();
    if (!item) return setError('Elija la refacción.');
    if (n === undefined) return setError('La cantidad debe ser mayor que cero, con hasta 3 decimales.');
    if (n > item.cantidad) return setError(`Solo hay ${mostrarCantidad(item.cantidad, item.unidadMedida)}.`);
    setSaving(true);
    setError('');
    try {
      await inventarioApi.agregarRefaccion({ role: role! }, ordenId, {
        itemId,
        cantidad: n,
        ...(sistemaId ? { sistemaId } : {}),
      });
      onListo();
    } catch (e) {
      setError(e instanceof HttpError ? e.message : 'No se pudo agregar la refacción.');
      setSaving(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3 rounded-md border border-border bg-card p-3" noValidate>
      <h3 className="text-[14px] font-semibold text-navy">Agregar refacción</h3>
      <Field label="Refacción" htmlFor="refaccion-item">
        <select id="refaccion-item" className={SELECT} value={itemId} onChange={(e) => setItem(e.target.value)}>
          <option value="">{items.loading ? 'Cargando…' : conExistencia.length ? 'Elija la refacción' : 'No hay refacciones con existencia'}</option>
          {conExistencia.map((i) => (
            <option key={i.id} value={i.id}>{i.nombre} · hay {mostrarCantidad(i.cantidad)}</option>
          ))}
        </select>
      </Field>
      {item ? (
        <p className="-mt-1 text-[12px] text-muted-foreground tabular-nums">
          Costo promedio {dinero(item.costoPromedioCentavos)} sin IVA
          {n !== undefined && n > conCosto
            ? ` · ${mostrarCantidad(Math.min(n, item.cantidad) - conCosto)} entraron sin costo: quedarán pendientes hasta capturar el costo de su entrada`
            : ''}
        </p>
      ) : null}
      <div className="grid grid-cols-2 gap-2">
        <Field label={`Cantidad${item ? ` (${item.unidadMedida})` : ''}`} htmlFor="refaccion-cantidad">
          <Input id="refaccion-cantidad" inputMode="decimal" value={texto} onChange={(e) => setTexto(e.target.value)} autoComplete="off" />
        </Field>
        <Field label="Sistema" htmlFor="refaccion-sistema">
          <select id="refaccion-sistema" className={SELECT} value={sistemaId} onChange={(e) => setSistema(e.target.value)}>
            <option value="">El de la orden</option>
            {sistemas.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
          </select>
        </Field>
      </div>
      <FormAlert>{error}</FormAlert>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Agregar'}</Button>
        <Button type="button" variant="outline" onClick={onCancelar}>Cancelar</Button>
      </div>
    </form>
  );
}
