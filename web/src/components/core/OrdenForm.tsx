'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { ReadStatus } from '@/components/ReadStatus';
import { Button } from '@/components/ui/button';
import { Field, FormAlert } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { HttpError } from '@/lib/api';
import { coreApi, paraInputFecha, type OrdenDetalle, type TipoOrden } from '@/lib/core';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

const SELECT = 'h-11 rounded-md border border-input bg-background px-2 text-[14px] md:h-9 md:text-[13px]';

/**
 * Open an orden, register one that already ended (retroactiva), or correct an
 * existing one. docs/features/ordenes/SHAPE.md.
 */
export function OrdenForm({ orden, unidadInicial }: { orden?: OrdenDetalle; unidadInicial?: string }) {
  const { role } = useRole();
  const router = useRouter();
  const catalogos = useReadResource(role, () => coreApi.catalogos({ role: role! }));
  const unidades = useReadResource(orden ? null : role, () => coreApi.unidades({ role: role! }, new URLSearchParams()));
  const [unidadId, setUnidad] = useState(orden?.unidadId ?? unidadInicial ?? '');
  const [tipo, setTipo] = useState<TipoOrden | ''>(orden?.tipo ?? '');
  const [sistemaId, setSistema] = useState(orden?.sistemaId ?? '');
  const [descripcion, setDescripcion] = useState(orden?.descripcion ?? '');
  const [km, setKm] = useState(orden?.kmApertura == null ? '' : String(orden.kmApertura));
  const [detiene, setDetiene] = useState(orden?.detieneUnidad ?? true);
  const [yaTermino, setYaTermino] = useState(false);
  const [abierta, setAbierta] = useState(orden ? paraInputFecha(new Date(orden.abiertaAt)) : paraInputFecha());
  const [cerrada, setCerrada] = useState(orden?.cerradaAt ? paraInputFecha(new Date(orden.cerradaAt)) : paraInputFecha());
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const unidad = unidades.data?.find((u) => u.id === unidadId);
  const retroactiva = !orden && (yaTermino || unidad?.activa === false);
  const conFechas = !orden ? retroactiva : true;
  const conCierre = orden ? orden.estado === 'CERRADA' : retroactiva;

  async function enviar(event: FormEvent) {
    event.preventDefault();
    if (!unidadId || !tipo || !sistemaId) return setError('Elija unidad, tipo y sistema.');
    if (km && !/^\d+$/.test(km.trim())) return setError('El kilometraje debe ser un número entero.');
    const iso = (v: string) => new Date(v).toISOString();
    if (conFechas && !abierta) return setError('Indique la fecha de apertura.');
    if (conCierre && !cerrada) return setError('Indique la fecha de cierre.');
    if (conCierre && new Date(cerrada) < new Date(abierta)) return setError('El cierre no puede ser antes de la apertura.');
    const body: Record<string, unknown> = {
      tipo,
      sistemaId,
      descripcion: descripcion.trim() || (orden ? null : undefined),
      kmApertura: km.trim() ? Number(km) : orden ? null : undefined,
      detieneUnidad: detiene,
    };
    if (conFechas) body.abiertaAt = iso(abierta);
    if (conCierre) body.cerradaAt = iso(cerrada);
    if (orden) {
      // A correction sends only what changed, so the bitácora names it.
      const antes: Record<string, unknown> = {
        tipo: orden.tipo,
        sistemaId: orden.sistemaId,
        descripcion: orden.descripcion,
        kmApertura: orden.kmApertura,
        detieneUnidad: orden.detieneUnidad,
      };
      for (const k of Object.keys(antes)) if (body[k] === antes[k]) delete body[k];
      if (abierta === paraInputFecha(new Date(orden.abiertaAt))) delete body.abiertaAt;
      if (orden.cerradaAt && cerrada === paraInputFecha(new Date(orden.cerradaAt))) delete body.cerradaAt;
      if (!Object.keys(body).length) return router.push(`/ordenes/${orden.id}`);
    }
    setSaving(true);
    setError('');
    try {
      const { id } = orden
        ? await coreApi.corregirOrden({ role: role! }, orden.id, body)
        : await coreApi.crearOrden({ role: role! }, { ...body, unidadId });
      router.push(`/ordenes/${id}`);
    } catch (e) {
      setError(e instanceof HttpError ? e.message : 'No se pudo guardar la orden.');
      setSaving(false);
    }
  }

  if (!catalogos.data || (!orden && !unidades.data))
    return <ReadStatus loading={catalogos.loading || unidades.loading} error={catalogos.error ?? unidades.error} loadingText="Cargando…" errorText="No se pudieron cargar los catálogos." retry={catalogos.error ? catalogos.retry : unidades.retry} />;

  return (
    <form onSubmit={enviar} className="flex max-w-md flex-col gap-3" noValidate>
      {orden ? null : (
        <Field label="Unidad" htmlFor="unidad">
          <select id="unidad" className={SELECT} value={unidadId} onChange={(e) => setUnidad(e.target.value)}>
            <option value="">Elija una unidad</option>
            {unidades.data!.map((u) => (
              <option key={u.id} value={u.id}>{u.numeroInterno} · {u.placas}{u.activa ? '' : ' (dada de baja)'}</option>
            ))}
          </select>
        </Field>
      )}
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1 text-[13px] font-medium">Tipo</legend>
        <div className="flex gap-2">
          {(['CORRECTIVO', 'PREVENTIVO'] as const).map((t) => (
            <Button key={t} type="button" variant={tipo === t ? 'default' : 'secondary'} aria-pressed={tipo === t} onClick={() => setTipo(t)}>
              {t === 'CORRECTIVO' ? 'Correctivo' : 'Preventivo'}
            </Button>
          ))}
        </div>
      </fieldset>
      <Field label="Sistema" htmlFor="sistema">
        <select id="sistema" className={SELECT} value={sistemaId} onChange={(e) => setSistema(e.target.value)}>
          <option value="">Elija un sistema</option>
          {catalogos.data.sistemas.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
        </select>
      </Field>
      <Field label="Trabajo a realizar (opcional)" htmlFor="descripcion">
        <textarea id="descripcion" rows={3} maxLength={2000} value={descripcion} onChange={(e) => setDescripcion(e.target.value)} className="rounded-md border border-input bg-background p-2 text-[14px] md:text-[13px]" />
      </Field>
      <Field label="Km al abrir (opcional)" htmlFor="km">
        <Input id="km" inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value)} autoComplete="off" />
      </Field>
      <label className="flex items-start gap-2 text-[13px]">
        <input type="checkbox" className="mt-0.5 size-4" checked={!detiene} onChange={(e) => setDetiene(!e.target.checked)} />
        <span>No detiene la unidad<span className="block text-[12px] text-muted-foreground">La unidad sigue trabajando; esta orden no cuenta como tiempo fuera de servicio.</span></span>
      </label>
      {orden ? null : (
        <label className="flex items-start gap-2 text-[13px]">
          <input type="checkbox" className="mt-0.5 size-4" checked={retroactiva} disabled={unidad?.activa === false} onChange={(e) => setYaTermino(e.target.checked)} />
          <span>El trabajo ya terminó (orden retroactiva)<span className="block text-[12px] text-muted-foreground">Para trabajo hecho fuera de la app, por ejemplo en un taller externo. Se registra cerrada con sus fechas reales.{unidad?.activa === false ? ' La unidad está dada de baja: solo admite órdenes ya cerradas.' : ''}</span></span>
        </label>
      )}
      {conFechas ? (
        <Field label="Apertura" htmlFor="abierta">
          <Input id="abierta" type="datetime-local" value={abierta} max={paraInputFecha()} onChange={(e) => setAbierta(e.target.value)} />
        </Field>
      ) : null}
      {conCierre ? (
        <Field label="Cierre" htmlFor="cerrada">
          <Input id="cerrada" type="datetime-local" value={cerrada} max={paraInputFecha()} onChange={(e) => setCerrada(e.target.value)} />
        </Field>
      ) : null}
      <FormAlert>{error}</FormAlert>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : orden ? 'Guardar corrección' : retroactiva ? 'Registrar orden cerrada' : 'Abrir orden'}</Button>
        <Button type="button" variant="outline" onClick={() => router.back()}>Cancelar</Button>
      </div>
    </form>
  );
}
