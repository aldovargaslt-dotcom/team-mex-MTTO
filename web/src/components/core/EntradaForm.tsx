'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FormAlert } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { HttpError } from '@/lib/api';
import { centavosDe, coreApi, dinero, paraInputFecha } from '@/lib/core';
import { cantidad as mostrarCantidad, cantidadDe, inventarioApi } from '@/lib/core-inventario';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

const SELECT = 'h-11 rounded-md border border-input bg-background px-2 text-[14px] md:h-9 md:text-[13px]';

/**
 * Entrada de inventario: quantity and its cost without IVA. An unknown cost is
 * left empty and stays pending (never $0) until it is completed.
 */
export function EntradaForm({ itemInicial }: { itemInicial?: string }) {
  const { role } = useRole();
  const router = useRouter();
  const items = useReadResource(role ? `${role}|items|activos` : null, () => inventarioApi.items({ role: role! }, new URLSearchParams({ estado: 'activos' })));
  const [itemId, setItem] = useState(itemInicial ?? '');
  const [cantidad, setCantidad] = useState('');
  const [modo, setModo] = useState<'unitario' | 'total'>('unitario');
  const [costo, setCosto] = useState('');
  const [proveedor, setProveedor] = useState('');
  const [documento, setDocumento] = useState('');
  const [fecha, setFecha] = useState(paraInputFecha());
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const busqueda = proveedor.trim().length >= 2 ? proveedor.trim() : null;
  const sugeridos = useReadResource(busqueda && role ? `prov|${role}|${busqueda}` : null, () => coreApi.proveedores({ role: role! }, busqueda!), true);

  const item = items.data?.find((i) => i.id === itemId);
  const n = cantidadDe(cantidad);
  const monto = centavosDe(costo);
  const total = monto == null || n === undefined ? monto : modo === 'total' ? monto : Math.round(monto * n);

  async function enviar(event: FormEvent) {
    event.preventDefault();
    if (!itemId) return setError('Elija la refacción.');
    if (n === undefined) return setError('La cantidad debe ser mayor que cero, con hasta 3 decimales.');
    if (monto === undefined) return setError('Escriba el costo en pesos, por ejemplo 1250.50, o déjelo vacío si aún no lo sabe.');
    if (!fecha) return setError('Indique la fecha de la entrada.');
    setSaving(true);
    setError('');
    try {
      await inventarioApi.entrada({ role: role! }, {
        itemId,
        cantidad: n,
        costoCentavos: total ?? null,
        ...(proveedor.trim() ? { proveedor: proveedor.trim() } : {}),
        ...(documento.trim() ? { documento: documento.trim() } : {}),
        ocurridoAt: new Date(fecha).toISOString(),
      });
      router.push(`/inventario/${itemId}`);
    } catch (e) {
      setError(e instanceof HttpError ? e.message : 'No se pudo registrar la entrada.');
      setSaving(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex max-w-md flex-col gap-3" noValidate>
      <Field label="Refacción" htmlFor="entrada-item">
        <select id="entrada-item" className={SELECT} value={itemId} onChange={(e) => setItem(e.target.value)}>
          <option value="">{items.loading ? 'Cargando…' : 'Elija la refacción'}</option>
          {items.data?.map((i) => <option key={i.id} value={i.id}>{i.nombre}{i.sku ? ` (${i.sku})` : ''}</option>)}
        </select>
      </Field>
      {item ? (
        <p className="-mt-1 text-[12px] text-muted-foreground tabular-nums">
          Hay {mostrarCantidad(item.cantidad, item.unidadMedida)} · costo promedio {dinero(item.costoPromedioCentavos)}
        </p>
      ) : null}
      <Field label={`Cantidad${item ? ` (${item.unidadMedida})` : ''}`} htmlFor="entrada-cantidad">
        <Input id="entrada-cantidad" inputMode="decimal" value={cantidad} onChange={(e) => setCantidad(e.target.value)} autoComplete="off" />
      </Field>
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-[13px] font-medium">Costo sin IVA</legend>
        <div className="flex gap-2">
          <select aria-label="Tipo de costo" className={SELECT} value={modo} onChange={(e) => setModo(e.target.value as 'unitario' | 'total')}>
            <option value="unitario">Por unidad</option>
            <option value="total">Total de la entrada</option>
          </select>
          <Input aria-label="Costo sin IVA" inputMode="decimal" value={costo} onChange={(e) => setCosto(e.target.value)} placeholder="Pendiente" autoComplete="off" />
        </div>
        <p className="text-[12px] text-muted-foreground tabular-nums">
          {total == null
            ? 'Vacío si aún no llega la factura: queda pendiente, nunca cuenta como $0.'
            : `Total de la entrada: ${dinero(total)}`}
        </p>
      </fieldset>
      <Field label="Proveedor (opcional)" htmlFor="entrada-proveedor">
        <Input id="entrada-proveedor" list="entrada-proveedores" value={proveedor} onChange={(e) => setProveedor(e.target.value)} maxLength={200} autoComplete="off" />
        <datalist id="entrada-proveedores">{sugeridos.data?.map((p) => <option key={p.id} value={p.nombre} />)}</datalist>
      </Field>
      <Field label="Factura o remisión (opcional)" htmlFor="entrada-documento">
        <Input id="entrada-documento" value={documento} onChange={(e) => setDocumento(e.target.value)} maxLength={100} autoComplete="off" />
      </Field>
      <Field label="Fecha en que llegó" htmlFor="entrada-fecha">
        <Input id="entrada-fecha" type="datetime-local" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </Field>
      <FormAlert>{error}</FormAlert>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : 'Registrar entrada'}</Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>Cancelar</Button>
      </div>
    </form>
  );
}
