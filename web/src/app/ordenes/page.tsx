'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { MaintenanceTypeBadge } from '@/components/MaintenanceTypeBadge';
import { ReadStatus } from '@/components/ReadStatus';
import { RoleGate } from '@/components/RoleGate';
import { EstadoOrdenBadge, Vacio } from '@/components/core/CoreBits';
import { useCapacidades } from '@/components/core/useCapacidades';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/field';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { coreApi, fecha, horas } from '@/lib/core';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

const SELECT = 'h-9 rounded-md border border-input bg-background px-2 text-[13px]';

/** Órdenes list (docs/features/ordenes/SHAPE.md). Open first. */
export default function OrdenesPage() {
  return (
    <RoleGate allow={['SUPERVISOR', 'ADMIN_DIRECTIVO']}>
      <OrdenesLista />
    </RoleGate>
  );
}

function OrdenesLista() {
  const { role } = useRole();
  const router = useRouter();
  const [filtros, setFiltros] = useState({ unidad: '', tipo: '', sistema: '', estado: '' });
  const params = new URLSearchParams(Object.entries(filtros).filter(([, v]) => v));
  const key = role ? `${role}|${params.toString()}` : null;
  const ordenes = useReadResource(key, () => coreApi.ordenes({ role: role! }, params), true);
  const catalogos = useReadResource(role, () => coreApi.catalogos({ role: role! }));
  const unidades = useReadResource(role, () => coreApi.unidades({ role: role! }, new URLSearchParams()));
  const set = (k: keyof typeof filtros) => (e: React.ChangeEvent<HTMLSelectElement>) => setFiltros((f) => ({ ...f, [k]: e.target.value }));
  const filtrando = Object.values(filtros).some(Boolean);
  const caps = useCapacidades();

  return (
    <section>
      <PageHeader
        title="Órdenes"
        lede="Primero las abiertas. Cada orden muestra su duración y sus costos."
        actions={
          <>
            <Button variant="secondary" asChild><Link href="/ordenes/pendientes">Costos pendientes</Link></Button>
            {caps.gestionaOrdenes ? <Button asChild><Link href={`/ordenes/nueva${filtros.unidad ? `?unidad=${filtros.unidad}` : ''}`}>Nueva orden</Link></Button> : null}
          </>
        }
      />
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <select aria-label="Unidad" className={SELECT} value={filtros.unidad} onChange={set('unidad')}>
          <option value="">Todas las unidades</option>
          {unidades.data?.map((u) => <option key={u.id} value={u.id}>{u.numeroInterno}</option>)}
        </select>
        <select aria-label="Tipo" className={SELECT} value={filtros.tipo} onChange={set('tipo')}>
          <option value="">Preventivo y correctivo</option>
          <option value="PREVENTIVO">Preventivo</option>
          <option value="CORRECTIVO">Correctivo</option>
        </select>
        <select aria-label="Sistema" className={SELECT} value={filtros.sistema} onChange={set('sistema')}>
          <option value="">Todos los sistemas</option>
          {catalogos.data?.sistemas.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
        </select>
        <select aria-label="Estado" className={SELECT} value={filtros.estado} onChange={set('estado')}>
          <option value="">Todos los estados</option>
          <option value="ABIERTA">Abiertas</option>
          <option value="CERRADA">Cerradas</option>
          <option value="CANCELADA">Canceladas</option>
        </select>
      </div>
      <ReadStatus loading={ordenes.loading} error={ordenes.error} loadingText="Cargando órdenes…" errorText="No se pudieron cargar las órdenes." retry={ordenes.retry} />
      {ordenes.data && ordenes.data.length === 0 ? (
        <Vacio>{filtrando ? 'Ninguna orden coincide con los filtros.' : 'Todavía no hay órdenes registradas.'}</Vacio>
      ) : null}
      {ordenes.data && ordenes.data.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Orden</TableHead>
              <TableHead>Unidad</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Sistema</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Apertura</TableHead>
              <TableHead>Duración</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {ordenes.data.map((o) => (
              <TableRow key={o.id} className="cursor-pointer" onClick={() => router.push(`/ordenes/${o.id}`)}>
                <TableCell className="font-medium tabular-nums"><Link href={`/ordenes/${o.id}`}>{o.folio}</Link></TableCell>
                <TableCell>{o.numeroInterno}</TableCell>
                <TableCell><MaintenanceTypeBadge type={o.tipo} /></TableCell>
                <TableCell>{o.sistema}</TableCell>
                <TableCell><EstadoOrdenBadge estado={o.estado} /></TableCell>
                <TableCell className="tabular-nums">{fecha(o.abiertaAt)}</TableCell>
                <TableCell className="tabular-nums">{o.estado === 'CANCELADA' ? '—' : horas(o.duracionHoras)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
    </section>
  );
}
