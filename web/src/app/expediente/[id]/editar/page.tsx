'use client';

import { useParams } from 'next/navigation';
import { RoleGate } from '@/components/RoleGate';
import { ReadStatus } from '@/components/ReadStatus';
import { CoreUnidadForm } from '@/components/core/CoreUnidadForm';
import { PageHeader } from '@/components/ui/field';
import { coreApi } from '@/lib/core';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

export default function EditarUnidadPage() {
  return (
    <RoleGate allow={['ADMIN_DIRECTIVO']}>
      <Editar />
    </RoleGate>
  );
}

function Editar() {
  const { id } = useParams<{ id: string }>();
  const { role } = useRole();
  const unidad = useReadResource(role ? `${role}|${id}` : null, () => coreApi.unidad({ role: role! }, id));
  return (
    <>
      <PageHeader title={unidad.data ? `Editar ${unidad.data.numeroInterno}` : 'Editar unidad'} kicker="Unidades" />
      {unidad.data ? <CoreUnidadForm unidad={unidad.data} /> : (
        <ReadStatus loading={unidad.loading} error={unidad.error} loadingText="Cargando unidad…" errorText="No se pudo cargar la unidad." retry={unidad.retry} />
      )}
    </>
  );
}
