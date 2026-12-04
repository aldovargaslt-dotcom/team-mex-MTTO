'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ReadStatus } from '@/components/ReadStatus';
import { RoleGate } from '@/components/RoleGate';
import { OrdenForm } from '@/components/core/OrdenForm';
import { PageHeader } from '@/components/ui/field';
import { coreApi } from '@/lib/core';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

/** Corregir una orden. Cada corrección queda en la bitácora. */
export default function CorregirOrdenPage() {
  return (
    <RoleGate allow={['SUPERVISOR', 'ADMIN_DIRECTIVO']}>
      <Correccion />
    </RoleGate>
  );
}

function Correccion() {
  const { id } = useParams<{ id: string }>();
  const { role } = useRole();
  const orden = useReadResource(role ? `${role}|${id}` : null, () => coreApi.orden({ role: role! }, id));
  const o = orden.data;
  return (
    <section>
      <PageHeader kicker={<Link href={`/ordenes/${id}`}>{o ? `Orden ${o.folio}` : 'Orden'}</Link>} title="Corregir orden" lede={o ? `${o.numeroInterno} · ${o.placas}. La corrección queda en la bitácora de la orden.` : undefined} />
      <ReadStatus loading={orden.loading} error={orden.error} loadingText="Cargando orden…" errorText="No se pudo cargar la orden." retry={orden.retry} />
      {o ? (o.estado === 'CANCELADA' ? <p className="text-[13px]">Una orden cancelada no se corrige.</p> : <OrdenForm orden={o} />) : null}
    </section>
  );
}
