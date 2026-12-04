'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { EntradaForm } from '@/components/core/EntradaForm';
import { PageHeader } from '@/components/ui/field';

/** Registrar una entrada de inventario. */
export default function EntradaPage() {
  return (
    <section>
      <PageHeader kicker={<Link href="/inventario">Existencias</Link>} title="Registrar entrada" lede="Suma existencia. El costo sin IVA alimenta el costo promedio ponderado." />
      <Suspense>
        <Formulario />
      </Suspense>
    </section>
  );
}

function Formulario() {
  const item = useSearchParams().get('item') ?? undefined;
  return <EntradaForm itemInicial={item} />;
}
