'use client';

import Link from 'next/link';
import { ItemForm } from '@/components/core/ItemForm';
import { PageHeader } from '@/components/ui/field';

/** Registrar una refacción (una sola vez). */
export default function NuevaRefaccionPage() {
  return (
    <section>
      <PageHeader kicker={<Link href="/inventario">Existencias</Link>} title="Nueva refacción" lede="Registre cada refacción una sola vez. La existencia empieza en cero: súmela con una entrada." />
      <ItemForm />
    </section>
  );
}
