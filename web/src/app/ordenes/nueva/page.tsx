'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { RoleGate } from '@/components/RoleGate';
import { OrdenForm } from '@/components/core/OrdenForm';
import { PageHeader } from '@/components/ui/field';

/** Abrir orden, o registrar una ya cerrada (retroactiva). */
export default function NuevaOrdenPage() {
  return (
    <RoleGate allow={['SUPERVISOR', 'ADMIN_DIRECTIVO']}>
      <section>
        <PageHeader kicker={<Link href="/ordenes">Órdenes</Link>} title="Nueva orden" lede="Una orden por trabajo. Si el trabajo ya terminó fuera de la app, márquela como retroactiva." />
        <Suspense>
          <Formulario />
        </Suspense>
      </section>
    </RoleGate>
  );
}

function Formulario() {
  const unidad = useSearchParams().get('unidad') ?? undefined;
  return <OrdenForm unidadInicial={unidad} />;
}
