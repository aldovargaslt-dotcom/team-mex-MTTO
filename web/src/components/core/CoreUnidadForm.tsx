'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { ReadStatus } from '@/components/ReadStatus';
import { Button } from '@/components/ui/button';
import { Field, FormAlert } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { HttpError } from '@/lib/api';
import { coreApi, type CoreUnidad } from '@/lib/core';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

const SELECT = 'h-9 rounded-md border border-input bg-background px-2 text-[13px]';

/** Admin form to register or edit a Unidad. Deactivation keeps history. */
export function CoreUnidadForm({ unidad }: { unidad?: CoreUnidad }) {
  const { role } = useRole();
  const router = useRouter();
  const catalogos = useReadResource(role, () => coreApi.catalogos({ role: role! }));
  const [numeroInterno, setNumeroInterno] = useState(unidad?.numeroInterno ?? '');
  const [placas, setPlacas] = useState(unidad?.placas ?? '');
  const [tipoUnidadId, setTipo] = useState(unidad?.tipoUnidadId ?? '');
  const [sucursalId, setSucursal] = useState(unidad?.sucursalId ?? '');
  const [fotoUrl, setFoto] = useState(unidad?.fotoUrl ?? '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const sucursales = catalogos.data?.sucursales ?? [];
  const sucursalElegida = sucursalId || (sucursales.length === 1 ? sucursales[0].id : '');

  async function guardar(body: Record<string, unknown>) {
    setSaving(true);
    setError('');
    try {
      const saved = unidad
        ? await coreApi.editarUnidad({ role: role! }, unidad.id, body)
        : await coreApi.crearUnidad({ role: role! }, body);
      router.push(`/expediente/${saved.id}`);
    } catch (e) {
      setError(e instanceof HttpError ? e.message : 'No se pudo guardar la unidad.');
      setSaving(false);
    }
  }

  function enviar(event: FormEvent) {
    event.preventDefault();
    if (!numeroInterno.trim() || !placas.trim() || !tipoUnidadId || !sucursalElegida) {
      setError('Complete número interno, placas, tipo y sucursal.');
      return;
    }
    void guardar({ numeroInterno, placas, tipoUnidadId, sucursalId: sucursalElegida, fotoUrl: fotoUrl.trim() || (unidad ? null : undefined) });
  }

  if (!catalogos.data)
    return <ReadStatus loading={catalogos.loading} error={catalogos.error} loadingText="Cargando catálogos…" errorText="No se pudieron cargar los catálogos." retry={catalogos.retry} />;

  return (
    <form onSubmit={enviar} className="flex max-w-md flex-col gap-3" noValidate>
      <Field label="Número interno" htmlFor="numero">
        <Input id="numero" value={numeroInterno} onChange={(e) => setNumeroInterno(e.target.value)} maxLength={40} autoComplete="off" />
      </Field>
      <Field label="Placas" htmlFor="placas">
        <Input id="placas" value={placas} onChange={(e) => setPlacas(e.target.value.toUpperCase())} maxLength={20} autoComplete="off" />
      </Field>
      <Field label="Tipo de unidad" htmlFor="tipo">
        <select id="tipo" className={SELECT} value={tipoUnidadId} onChange={(e) => setTipo(e.target.value)}>
          <option value="">Elija un tipo</option>
          {catalogos.data.tipos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
        </select>
      </Field>
      <Field label="Sucursal" htmlFor="sucursal">
        <select id="sucursal" className={SELECT} value={sucursalElegida} onChange={(e) => setSucursal(e.target.value)}>
          <option value="">Elija una sucursal</option>
          {sucursales.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
        </select>
      </Field>
      <Field label="Foto (dirección de la imagen, opcional)" htmlFor="foto">
        <Input id="foto" value={fotoUrl} onChange={(e) => setFoto(e.target.value)} maxLength={500} inputMode="url" autoComplete="off" />
      </Field>
      <FormAlert>{error}</FormAlert>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : unidad ? 'Guardar cambios' : 'Registrar unidad'}</Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>Cancelar</Button>
        {unidad ? (
          <Button
            type="button"
            variant="outline"
            disabled={saving}
            onClick={() => {
              const texto = unidad.activa
                ? `¿Dar de baja ${unidad.numeroInterno}? Su historial se conserva y puede reactivarse después.`
                : `¿Reactivar ${unidad.numeroInterno}?`;
              if (window.confirm(texto)) void guardar({ activa: !unidad.activa });
            }}
          >
            {unidad.activa ? 'Dar de baja' : 'Reactivar'}
          </Button>
        ) : null}
      </div>
    </form>
  );
}
