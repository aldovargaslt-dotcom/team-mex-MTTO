'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { RoleGate } from '@/components/RoleGate';
import { ReadStatus } from '@/components/ReadStatus';
import { Vacio } from '@/components/core/CoreBits';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { coreApi } from '@/lib/core';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

/** Unidades registry (docs/features/unidades/SHAPE.md). Each row opens the Expediente. */
export default function UnidadesPage() {
  return (
    <RoleGate allow={['SUPERVISOR', 'ADMIN_DIRECTIVO']}>
      <UnidadesRegistro />
    </RoleGate>
  );
}

function UnidadesRegistro() {
  const { role, isAdmin } = useRole();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [tipo, setTipo] = useState('');
  const [estado, setEstado] = useState('true');
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (tipo) params.set('tipo', tipo);
  if (estado) params.set('activa', estado);
  const key = role ? `${role}|${params.toString()}` : null;
  const unidades = useReadResource(key, () => coreApi.unidades({ role: role! }, params), true);
  const catalogos = useReadResource(role, () => coreApi.catalogos({ role: role! }));

  return (
    <section>
      <PageHeader
        title="Unidades"
        lede="Busque por número interno o placas. Cada unidad abre su expediente."
        actions={isAdmin ? <Button asChild><Link href="/unidades/nueva">Registrar unidad</Link></Button> : null}
      />
      <div className="mb-3 flex flex-col gap-2 sm:flex-row">
        <Input
          aria-label="Buscar por número interno o placas"
          placeholder="Buscar por número interno o placas"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="sm:max-w-xs"
        />
        <select aria-label="Tipo de unidad" className="h-9 rounded-md border border-input bg-background px-2 text-[13px]" value={tipo} onChange={(e) => setTipo(e.target.value)}>
          <option value="">Todos los tipos</option>
          {catalogos.data?.tipos.map((t) => <option key={t.id} value={t.id}>{t.nombre}</option>)}
        </select>
        <select aria-label="Estado" className="h-9 rounded-md border border-input bg-background px-2 text-[13px]" value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="true">Activas</option>
          <option value="false">Dadas de baja</option>
          <option value="">Todas</option>
        </select>
      </div>
      <ReadStatus loading={unidades.loading} error={unidades.error} loadingText="Cargando unidades…" errorText="No se pudieron cargar las unidades." retry={unidades.retry} />
      {unidades.data && unidades.data.length === 0 ? (
        <Vacio>
          {q || tipo || estado !== 'true'
            ? 'Ninguna unidad coincide con la búsqueda.'
            : isAdmin ? 'Todavía no hay unidades registradas. Use “Registrar unidad” para dar de alta la primera.' : 'Todavía no hay unidades registradas. El administrador las da de alta.'}
        </Vacio>
      ) : null}
      {unidades.data && unidades.data.length > 0 ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Número interno</TableHead>
              <TableHead>Placas</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Sucursal</TableHead>
              <TableHead>Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {unidades.data.map((u) => (
              <TableRow key={u.id} className="cursor-pointer" onClick={() => router.push(`/expediente/${u.id}`)}>
                <TableCell className="font-medium"><Link href={`/expediente/${u.id}`}>{u.numeroInterno}</Link></TableCell>
                <TableCell className="tabular-nums">{u.placas}</TableCell>
                <TableCell>{u.tipoUnidad}</TableCell>
                <TableCell>{u.sucursal}</TableCell>
                <TableCell>{u.activa ? <Badge variant="success">Activa</Badge> : <Badge variant="muted">Baja</Badge>}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : null}
    </section>
  );
}
