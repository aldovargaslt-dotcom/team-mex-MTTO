'use client';

import Link from 'next/link';
import { ReadStatus } from '@/components/ReadStatus';
import { RoleGate } from '@/components/RoleGate';
import { Vacio } from '@/components/core/CoreBits';
import { PageHeader } from '@/components/ui/field';
import { coreApi, dinero } from '@/lib/core';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

/** Costos pendientes: lines with an unknown amount or IVA, to complete later. */
export default function CostosPendientesPage() {
  return (
    <RoleGate allow={['SUPERVISOR', 'ADMIN_DIRECTIVO']}>
      <Lista />
    </RoleGate>
  );
}

function Lista() {
  const { role } = useRole();
  const pendientes = useReadResource(role ? `${role}|pendientes` : null, () => coreApi.pendientes({ role: role! }), true);
  return (
    <section>
      <PageHeader kicker={<Link href="/ordenes">Órdenes</Link>} title="Costos pendientes" lede="Líneas sin monto o sin IVA. Cuentan en los reportes como pendientes, nunca como $0. Ábralas para completarlas." />
      <p className="mb-3 text-[13px] text-muted-foreground">
        Las refacciones pendientes se completan solas al capturar el costo de su entrada en{' '}
        <Link href="/inventario/pendientes" className="underline">Entradas sin costo</Link>.
      </p>
      <ReadStatus loading={pendientes.loading && !pendientes.data} error={pendientes.error} loadingText="Cargando costos pendientes…" errorText="No se pudieron cargar los costos pendientes." retry={pendientes.retry} />
      {pendientes.data && pendientes.data.length === 0 ? <Vacio>No hay costos pendientes.</Vacio> : null}
      {pendientes.data && pendientes.data.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {pendientes.data.map((p) => (
            <li key={p.id}>
              <Link href={`/ordenes/${p.ordenId}`} className="flex flex-col gap-1 rounded-md border border-border bg-card p-3 hover:bg-muted sm:flex-row sm:items-center sm:justify-between">
                <span>
                  <span className="font-medium">{p.descripcion}</span>
                  <span className="block text-[12px] text-muted-foreground">
                    Orden {p.folio} · {p.numeroInterno} · {p.sistema}{p.proveedor ? ` · ${p.proveedor}` : ''} · {p.reconocidoEl}
                  </span>
                </span>
                <span className="text-[13px] tabular-nums text-status-warning-fg">
                  {p.tipo === 'REFACCION'
                    ? 'Refacción de una entrada sin costo'
                    : p.montoPendiente ? 'Falta el monto' : `${dinero(p.netoCentavos)} · falta el IVA`}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
