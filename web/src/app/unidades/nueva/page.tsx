'use client';

import { RoleGate } from '@/components/RoleGate';
import { CoreUnidadForm } from '@/components/core/CoreUnidadForm';
import { PageHeader } from '@/components/ui/field';

export default function NuevaUnidadPage() {
  return (
    <RoleGate allow={['ADMIN_DIRECTIVO']}>
      <PageHeader title="Registrar unidad" kicker="Unidades" />
      <CoreUnidadForm />
    </RoleGate>
  );
}
