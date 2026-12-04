'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ReadStatus } from '@/components/ReadStatus';
import { Vacio } from '@/components/core/CoreBits';
import { useCapacidades } from '@/components/core/useCapacidades';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PageHeader } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { dinero } from '@/lib/core';
import { cantidad, inventarioApi, type Existencia } from '@/lib/core-inventario';
import { useRole } from '@/lib/role';
import { useReadResource } from '@/lib/use-read-resource';

const SELECT = 'h-11 rounded-md border border-input bg-background px-2 text-[14px] md:h-9 md:text-[13px]';

/** Existencias: every refacción with its stock, value and weighted average cost. */
export default function ExistenciasPage() {
  const { role } = useRole();
  const router = useRouter();
  const caps = useCapacidades();
  const [q, setQ] = useState('');
  const [familia, setFamilia] = useState('');
  const [estado, setEstado] = useState('activos');
  const [bajoMinimo, setBajoMinimo] = useState(false);
  const params = new URLSearchParams({ estado });
  if (q.trim()) params.set('q', q.trim());
  if (familia) params.set('familia', familia);
  if (bajoMinimo) params.set('bajoMinimo', 'true');
  const items = useReadResource(role ? `${role}|items|${params.toString()}` : null, () => inventarioApi.items({ role: role! }, params), true);
  const familias = useReadResource(role ? `${role}|familias` : null, () => inventarioApi.familias({ role: role! }));
  const lista = items.data ?? [];
  const valor = lista.reduce((s, i) => s + i.valorCentavos, 0);
  const sinCosto = lista.filter((i) => i.cantidadSinCosto > 0).length;
  const filtrando = !!(q.trim() || familia || bajoMinimo || estado !== 'activos');

  return (
    <section>
      <PageHeader
        title="Existencias"
        lede="Lo que hay en el almacén, su valor sin IVA y su costo promedio ponderado. Las refacciones salen solo en una orden o por ajuste."
        actions={
          <>
            {caps.entradasInventario ? <Button asChild><Link href="/inventario/entrada">Registrar entrada</Link></Button> : null}
            {caps.catalogoInventario ? <Button variant="secondary" asChild><Link href="/inventario/nueva">Nueva refacción</Link></Button> : null}
          </>
        }
      />
      <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <Input aria-label="Buscar" className="sm:w-64" placeholder="Buscar por nombre o código" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
        <select aria-label="Familia" className={SELECT} value={familia} onChange={(e) => setFamilia(e.target.value)}>
          <option value="">Todas las familias</option>
          {familias.data?.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
        </select>
        <select aria-label="Estado" className={SELECT} value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="activos">Activas</option>
          <option value="inactivos">Desactivadas</option>
          <option value="todos">Todas</option>
        </select>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" className="size-4" checked={bajoMinimo} onChange={(e) => setBajoMinimo(e.target.checked)} />
          Solo stock bajo
        </label>
      </div>
      <ReadStatus loading={items.loading && !items.data} error={items.error} loadingText="Cargando existencias…" errorText="No se pudieron cargar las existencias." retry={items.retry} />
      {items.data && lista.length === 0 ? (
        <Vacio>{filtrando ? 'Ninguna refacción coincide con los filtros.' : 'Todavía no hay refacciones registradas.'}</Vacio>
      ) : null}
      {lista.length > 0 ? (
        <>
          <p className="mb-2 text-[13px] text-muted-foreground tabular-nums">
            {lista.length} refacci{lista.length === 1 ? 'ón' : 'ones'} · valor conocido {dinero(valor)}
            {sinCosto > 0 ? <span className="ml-1.5 text-status-warning-fg">+ {sinCosto} con entradas sin costo</span> : null}
          </p>
          <ul className="flex flex-col gap-2 md:hidden">
            {lista.map((i) => (
              <li key={i.id}>
                <Link href={`/inventario/${i.id}`} className="flex items-start justify-between gap-3 rounded-md border border-border bg-card p-3 hover:bg-muted">
                  <span>
                    <span className="font-medium">{i.nombre}</span>
                    <span className="block text-[12px] text-muted-foreground">{i.familia}{i.sku ? ` · ${i.sku}` : ''}</span>
                    <Marcas i={i} />
                  </span>
                  <span className="text-right text-[13px] tabular-nums">
                    <span className="block font-semibold">{cantidad(i.cantidad, i.unidadMedida)}</span>
                    <span className="text-muted-foreground">{dinero(i.costoPromedioCentavos)} c/u</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Refacción</TableHead>
                  <TableHead>Familia</TableHead>
                  <TableHead className="text-right">Existencia</TableHead>
                  <TableHead className="text-right">Mínimo</TableHead>
                  <TableHead className="text-right">Costo promedio</TableHead>
                  <TableHead className="text-right">Valor sin IVA</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lista.map((i) => (
                  <TableRow key={i.id} className="cursor-pointer" onClick={() => router.push(`/inventario/${i.id}`)}>
                    <TableCell>
                      <Link href={`/inventario/${i.id}`} className="font-medium">{i.nombre}</Link>
                      {i.sku ? <span className="ml-1.5 text-[12px] text-muted-foreground">{i.sku}</span> : null}
                      <Marcas i={i} />
                    </TableCell>
                    <TableCell>{i.familia}</TableCell>
                    <TableCell className="text-right tabular-nums">{cantidad(i.cantidad, i.unidadMedida)}</TableCell>
                    <TableCell className="text-right tabular-nums">{i.minQty == null ? '—' : cantidad(i.minQty)}</TableCell>
                    <TableCell className="text-right tabular-nums">{dinero(i.costoPromedioCentavos)}</TableCell>
                    <TableCell className="text-right tabular-nums">{dinero(i.valorCentavos)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      ) : null}
    </section>
  );
}

function Marcas({ i }: { i: Existencia }) {
  if (!i.bajoMinimo && i.cantidadSinCosto === 0 && i.activo) return null;
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {i.bajoMinimo ? <Badge variant="warning">Stock bajo</Badge> : null}
      {i.cantidadSinCosto > 0 ? <Badge variant="secondary">{cantidad(i.cantidadSinCosto)} sin costo</Badge> : null}
      {!i.activo ? <Badge variant="muted">Desactivada</Badge> : null}
    </span>
  );
}
