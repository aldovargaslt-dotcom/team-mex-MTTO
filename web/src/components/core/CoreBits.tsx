import { Badge } from '@/components/ui/badge';
import { ESTADO_ORDEN, dinero, type Costos, type EstadoOrden } from '@/lib/core';

export function EstadoOrdenBadge({ estado }: { estado: EstadoOrden }) {
  const e = ESTADO_ORDEN[estado];
  return <Badge variant={e.variant}>{e.label}</Badge>;
}

/** Known amount plus a visible pending marker: pending is never $0. */
export function MontoConocido({ costos }: { costos: Costos }) {
  const pendientes = costos.lineasMontoPendiente;
  return (
    <span className="tabular-nums">
      {costos.lineas === 0 ? '$0.00' : dinero(costos.netoConocidoCentavos)}
      {pendientes > 0 ? (
        <span className="ml-1.5 text-[12px] text-status-warning-fg">
          + {pendientes} {pendientes === 1 ? 'pendiente' : 'pendientes'}
        </span>
      ) : null}
    </span>
  );
}

export function Dato({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-[18px] font-semibold text-navy tabular-nums">{children}</p>
    </div>
  );
}

export function Vacio({ children }: { children: React.ReactNode }) {
  return <p className="rounded-md border border-dashed border-border p-6 text-center text-[13px] text-muted-foreground">{children}</p>;
}
