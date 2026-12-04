'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ReadStatus } from '@/components/ReadStatus';
import { ItemForm } from '@/components/core/ItemForm';
import { PageHeader } from '@/components/ui/field';
import { inventarioApi } from '@/lib/core-inventario';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

/** Corregir una refacción. */
export default function EditarRefaccionPage() {
  const { id } = useParams<{ id: string }>();
  const { role } = useRole();
  const item = useReadResource(role ? `${role}|item|${id}` : null, () => inventarioApi.item({ role: role! }, id), true);
  return (
    <section>
      <PageHeader kicker={<Link href={`/inventario/${id}`}>{item.data?.nombre ?? 'Refacción'}</Link>} title="Corregir refacción" />
      <ReadStatus loading={item.loading && !item.data} error={item.error} loadingText="Cargando refacción…" errorText="No se pudo cargar la refacción." retry={item.retry} />
      {item.data ? <ItemForm key={item.data.id} item={item.data} /> : null}
    </section>
  );
}
