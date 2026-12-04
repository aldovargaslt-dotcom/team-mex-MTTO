'use client';

import { RoleGate } from '@/components/RoleGate';

/** Core Inventario (docs/features/inventario/SHAPE.md). */
export default function InventarioLayout({ children }: { children: React.ReactNode }) {
  return <RoleGate allow={['SUPERVISOR', 'ADMIN_DIRECTIVO']}>{children}</RoleGate>;
}
