'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FormAlert } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { HttpError } from '@/lib/api';
import { coreApi } from '@/lib/core';
import { UNIDADES_MEDIDA, inventarioApi, type ItemDetalle } from '@/lib/core-inventario';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

const SELECT = 'h-11 rounded-md border border-input bg-background px-2 text-[14px] md:h-9 md:text-[13px]';

/**
 * Register a refacción once, or correct it. Familia and proveedor are typed:
 * an existing one is reused by name, a new one is created.
 * docs/features/inventario/SHAPE.md.
 */
export function ItemForm({ item }: { item?: ItemDetalle }) {
  const { role } = useRole();
  const router = useRouter();
  const familias = useReadResource(role ? `${role}|familias` : null, () => inventarioApi.familias({ role: role! }));
  const [nombre, setNombre] = useState(item?.nombre ?? '');
  const [familia, setFamilia] = useState(item?.familia ?? '');
  const [proveedor, setProveedor] = useState(item?.proveedor ?? '');
  const [sku, setSku] = useState(item?.sku ?? '');
  const [unidad, setUnidad] = useState(item?.unidadMedida ?? 'pieza');
  const [minimo, setMinimo] = useState(item?.minQty == null ? '' : String(item.minQty));
  const [activo, setActivo] = useState(item?.activo ?? true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const busqueda = proveedor.trim().length >= 2 ? proveedor.trim() : null;
  const sugeridos = useReadResource(busqueda && role ? `prov|${role}|${busqueda}` : null, () => coreApi.proveedores({ role: role! }, busqueda!), true);

  async function enviar(event: FormEvent) {
    event.preventDefault();
    if (!nombre.trim()) return setError('Escriba el nombre de la refacción.');
    if (!familia.trim()) return setError('Indique la familia.');
    const min = minimo.trim().replace(',', '.');
    if (min && !/^\d+(\.\d{1,3})?$/.test(min)) return setError('El mínimo debe ser un número con hasta 3 decimales.');
    const body: Record<string, unknown> = {
      nombre: nombre.trim(),
      familia: familia.trim(),
      unidadMedida: unidad,
      minQty: min ? Number(min) : null,
    };
    if (item) {
      body.proveedor = proveedor.trim() || null;
      body.sku = sku.trim() || null;
      body.activo = activo;
    } else {
      if (proveedor.trim()) body.proveedor = proveedor.trim();
      if (sku.trim()) body.sku = sku.trim();
    }
    setSaving(true);
    setError('');
    try {
      const { id } = item
        ? await inventarioApi.editarItem({ role: role! }, item.id, body)
        : await inventarioApi.crearItem({ role: role! }, body);
      router.push(`/inventario/${id}`);
    } catch (e) {
      setError(e instanceof HttpError ? e.message : 'No se pudo guardar la refacción.');
      setSaving(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex max-w-md flex-col gap-3" noValidate>
      <Field label="Nombre" htmlFor="item-nombre">
        <Input id="item-nombre" value={nombre} onChange={(e) => setNombre(e.target.value)} maxLength={200} autoComplete="off" placeholder="Ej. Filtro de aceite" />
      </Field>
      <Field label="Familia" htmlFor="item-familia">
        <Input id="item-familia" list="familias" value={familia} onChange={(e) => setFamilia(e.target.value)} maxLength={100} autoComplete="off" placeholder="Ej. Filtros" />
        <datalist id="familias">{familias.data?.map((f) => <option key={f.id} value={f.nombre} />)}</datalist>
      </Field>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Código o número de parte (opcional)" htmlFor="item-sku">
          <Input id="item-sku" value={sku} onChange={(e) => setSku(e.target.value)} maxLength={100} autoComplete="off" />
        </Field>
        <Field label="Se cuenta por" htmlFor="item-unidad">
          <select id="item-unidad" className={SELECT} value={unidad} onChange={(e) => setUnidad(e.target.value)}>
            {UNIDADES_MEDIDA.map((u) => <option key={u} value={u}>{u}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Proveedor habitual (opcional)" htmlFor="item-proveedor">
        <Input id="item-proveedor" list="item-proveedores" value={proveedor} onChange={(e) => setProveedor(e.target.value)} maxLength={200} autoComplete="off" />
        <datalist id="item-proveedores">{sugeridos.data?.map((p) => <option key={p.id} value={p.nombre} />)}</datalist>
      </Field>
      <Field label="Existencia mínima (opcional)" htmlFor="item-minimo" hint={<p className="text-[12px] text-muted-foreground">En el mínimo o por debajo aparece como stock bajo. Vacío = sin aviso.</p>}>
        <Input id="item-minimo" inputMode="decimal" value={minimo} onChange={(e) => setMinimo(e.target.value)} autoComplete="off" />
      </Field>
      {item ? (
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" className="size-4" checked={activo} onChange={(e) => setActivo(e.target.checked)} />
          Activa (desactívela si ya no se usa; su historial se conserva)
        </label>
      ) : null}
      <FormAlert>{error}</FormAlert>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : item ? 'Guardar cambios' : 'Registrar refacción'}</Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>Cancelar</Button>
      </div>
    </form>
  );
}
