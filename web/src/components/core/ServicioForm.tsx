'use client';

import { FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field, FormAlert } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { HttpError } from '@/lib/api';
import { centavosDe, coreApi, iva16, pesosDe, type Catalogo, type LineaCosto } from '@/lib/core';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

const SELECT = 'h-11 rounded-md border border-input bg-background px-2 text-[14px] md:h-9 md:text-[13px]';

/**
 * Add a servicio externo to an orden, or correct an existing line (with a
 * reason, versioned). Empty amounts stay pending; they are never saved as $0.
 * docs/features/atribucion-costos/SHAPE.md.
 */
export function ServicioForm({
  ordenId,
  sistemaOrden,
  sistemas,
  fechaSugerida,
  linea,
  onListo,
  onCancelar,
}: {
  ordenId: string;
  sistemaOrden: string;
  sistemas: Catalogo[];
  fechaSugerida?: string;
  linea?: LineaCosto;
  onListo: () => void;
  onCancelar: () => void;
}) {
  const { role } = useRole();
  const esServicio = !linea || linea.tipo === 'SERVICIO_EXTERNO';
  const [concepto, setConcepto] = useState(linea?.descripcion ?? '');
  const [proveedor, setProveedor] = useState(linea?.proveedor ?? '');
  const [sistemaId, setSistema] = useState(linea && linea.sistemaId !== sistemaOrden ? linea.sistemaId : '');
  const [neto, setNeto] = useState(pesosDe(linea?.netoCentavos));
  const [iva, setIva] = useState(pesosDe(linea?.impuestoCentavos));
  const [fecha, setFecha] = useState(linea?.reconocidoEl ?? fechaSugerida ?? '');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const busqueda = proveedor.trim().length >= 2 ? proveedor.trim() : null;
  const sugeridos = useReadResource(esServicio && busqueda && role ? `prov|${role}|${busqueda}` : null, () => coreApi.proveedores({ role: role! }, busqueda!), true);
  const listaId = `proveedores-${linea?.id ?? 'nuevo'}`;
  const netoCentavos = centavosDe(neto);

  async function enviar(event: FormEvent) {
    event.preventDefault();
    const impuesto = centavosDe(iva);
    if (esServicio && !concepto.trim()) return setError('Describa el servicio.');
    if (esServicio && (netoCentavos === undefined || impuesto === undefined)) return setError('Escriba los montos en pesos, por ejemplo 1250.50.');
    if (esServicio && impuesto !== null && netoCentavos === null) return setError('Capture el monto sin IVA antes del IVA.');
    if (linea && !motivo.trim()) return setError('Indique por qué corrige la línea.');
    const body: Record<string, unknown> = {
      ...(esServicio ? { netoCentavos, impuestoCentavos: impuesto } : {}),
      ...(fecha ? { reconocidoEl: fecha } : {}),
    };
    if (esServicio) {
      body.concepto = concepto.trim();
      body.proveedor = proveedor.trim() || (linea ? null : undefined);
    }
    if (linea) {
      body.sistemaId = sistemaId || null;
      body.version = linea.version;
      body.motivo = motivo.trim();
    } else if (sistemaId) body.sistemaId = sistemaId;
    setSaving(true);
    setError('');
    try {
      if (linea) await coreApi.corregirCosto({ role: role! }, linea.id, body);
      else await coreApi.agregarServicio({ role: role! }, ordenId, body);
      onListo();
    } catch (e) {
      setError(e instanceof HttpError ? e.message : 'No se pudo guardar la línea.');
      setSaving(false);
    }
  }

  return (
    <form onSubmit={enviar} className="flex flex-col gap-3 rounded-md border border-border bg-card p-3" noValidate>
      <h3 className="text-[14px] font-semibold text-navy">{linea ? 'Corregir línea' : 'Agregar servicio externo'}</h3>
      {esServicio ? (
        <>
          <Field label="Servicio" htmlFor={`concepto-${listaId}`}>
            <Input id={`concepto-${listaId}`} value={concepto} onChange={(e) => setConcepto(e.target.value)} maxLength={500} autoComplete="off" placeholder="Ej. Rectificado de discos" />
          </Field>
          <Field label="Proveedor (opcional)" htmlFor={`prov-${listaId}`}>
            <Input id={`prov-${listaId}`} list={listaId} value={proveedor} onChange={(e) => setProveedor(e.target.value)} maxLength={200} autoComplete="off" />
            <datalist id={listaId}>{sugeridos.data?.map((p) => <option key={p.id} value={p.nombre} />)}</datalist>
          </Field>
        </>
      ) : null}
      <Field label="Sistema" htmlFor={`sistema-${listaId}`}>
        <select id={`sistema-${listaId}`} className={SELECT} value={sistemaId} onChange={(e) => setSistema(e.target.value)}>
          <option value="">El de la orden</option>
          {sistemas.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
        </select>
      </Field>
      {esServicio ? (
      <>
      <div className="grid grid-cols-2 gap-2">
        <Field label="Monto sin IVA" htmlFor={`neto-${listaId}`}>
          <Input id={`neto-${listaId}`} inputMode="decimal" value={neto} onChange={(e) => setNeto(e.target.value)} placeholder="Pendiente" autoComplete="off" />
        </Field>
        <Field label="IVA" htmlFor={`iva-${listaId}`}>
          <div className="flex gap-1">
            <Input id={`iva-${listaId}`} inputMode="decimal" value={iva} onChange={(e) => setIva(e.target.value)} placeholder="Pendiente" autoComplete="off" />
            <Button type="button" variant="secondary" size="compact" disabled={netoCentavos == null} onClick={() => netoCentavos != null && setIva(pesosDe(iva16(netoCentavos)))} aria-label="Calcular IVA al 16 %">16 %</Button>
          </div>
        </Field>
      </div>
      <p className="-mt-1 text-[12px] text-muted-foreground">Deje vacío lo que aún no sabe: queda pendiente, nunca cuenta como $0.</p>
      </>
      ) : (
        <p className="text-[12px] text-muted-foreground">El costo de una refacción viene del inventario; aquí se corrige el sistema o la fecha.</p>
      )}
      <Field label={esServicio ? 'Fecha del costo (cuando terminó el trabajo)' : 'Fecha del costo (día del consumo)'} htmlFor={`fecha-${listaId}`}>
        <Input id={`fecha-${listaId}`} type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </Field>
      {linea ? (
        <Field label="Motivo de la corrección" htmlFor={`motivo-${listaId}`}>
          <Input id={`motivo-${listaId}`} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={500} autoComplete="off" placeholder="Ej. Llegó la factura" />
        </Field>
      ) : null}
      <FormAlert>{error}</FormAlert>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={saving}>{saving ? 'Guardando…' : linea ? 'Guardar corrección' : 'Agregar'}</Button>
        <Button type="button" variant="outline" onClick={onCancelar}>Cancelar</Button>
      </div>
    </form>
  );
}
