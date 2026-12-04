'use client';

import { Bar, BarChart, CartesianGrid, Cell, LabelList, XAxis, YAxis } from 'recharts';
import { ChartContainer, ChartTooltip, type ChartConfig } from '@/components/ui/chart';
import { celda, type Grafica } from '@/lib/core-reportes';

/**
 * Chart of a report (docs/features/reportes/SHAPE.md, slice 4). The API builds
 * the bars from the table's own rows; this only draws them. Net amounts or
 * hours only; lines with a pending amount are listed and counted per bar,
 * never drawn as $0. Colors follow docs/DESIGN.md: preventivo / correctivo for
 * maintenance type, chart-1 for one series, chart-4 for "Otras". No animation.
 */

const SERIE: Record<string, { label: string; color: string }> = {
  PREVENTIVO: { label: 'Preventivo', color: 'var(--preventivo)' },
  CORRECTIVO: { label: 'Correctivo', color: 'var(--correctivo)' },
};
const config: ChartConfig = {
  valor: { label: 'Valor', color: 'var(--chart-1)' },
  otras: { label: 'Otras', color: 'var(--chart-4)' },
  preventivo: SERIE.PREVENTIVO,
  correctivo: SERIE.CORRECTIVO,
};
const clave = (serie: string | undefined) => (serie ? serie.toLowerCase() : 'valor');

type Fila = { categoria: string; etiqueta: string; pendientes: number; otras: boolean } & Record<string, number | string | boolean>;

export function GraficaReporte({ g }: { g: Grafica }) {
  const series = g.series.length ? g.series : [undefined];
  const ranking = g.series.length === 0;
  const etiqueta = (c: string) => (c === 'Otras' && g.otras > 0 ? `Otras (${g.otras})` : celda(g.categoria, c));
  const valor = (v: number) => celda(g.valor, v);
  const eje = (v: number) =>
    g.valor.tipo === 'centavos'
      ? new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', notation: 'compact', maximumFractionDigits: 1 }).format(v / 100)
      : `${new Intl.NumberFormat('es-MX', { notation: 'compact', maximumFractionDigits: 1 }).format(v)} h`;
  const filas: Fila[] = g.barras.map((b) => ({
    categoria: b.categoria,
    etiqueta: etiqueta(b.categoria),
    pendientes: b.pendientes,
    otras: b.categoria === 'Otras' && g.otras > 0,
    ...Object.fromEntries(series.map((s, i) => [clave(s), b.valores[i]])),
  }));
  const total = g.barras.reduce((s, b) => s + b.valores.reduce((a, v) => a + v, 0), 0);
  const conPendientes = g.barras.filter((b) => b.pendientes > 0);
  const mayor = ranking ? g.barras[0] : null;
  const titulo = `${g.valor.etiqueta} por ${g.categoria.etiqueta.toLowerCase()}`;

  return (
    <figure className="mb-4 rounded-md border border-border bg-card p-3">
      <figcaption className="mb-2">
        <p className="text-[14px] font-semibold text-navy">{titulo}</p>
        <p className="text-[12px] text-muted-foreground">
          {mayor ? <>Mayor: {etiqueta(mayor.categoria)}, {valor(mayor.valores[0])}. </> : null}
          Total: {valor(total)}.
          {g.otras > 0 ? <> Se muestran las 10 mayores; el resto suma en “Otras”.</> : null}
        </p>
        {conPendientes.length > 0 ? (
          <p className="mt-1 text-[12px] text-status-warning-fg">
            Las barras suman solo montos conocidos. Con líneas pendientes:{' '}
            {conPendientes.map((b) => `${etiqueta(b.categoria)} (${b.pendientes})`).join(', ')}.
          </p>
        ) : null}
      </figcaption>
      {ranking ? (
        <ChartContainer config={config} className="aspect-auto w-full" style={{ height: filas.length * 36 + 36 }}>
          <BarChart data={filas} layout="vertical" margin={{ top: 4, right: 88, bottom: 4, left: 4 }} accessibilityLayer>
            <CartesianGrid horizontal={false} />
            <XAxis type="number" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} tickFormatter={eje} minTickGap={24} />
            <YAxis
              type="category"
              dataKey="etiqueta"
              width={104}
              tickLine={false}
              axisLine={false}
              tick={{ fontSize: 12 }}
              tickFormatter={(t: string) => (t.length > 14 ? `${t.slice(0, 13)}…` : t)}
            />
            <ChartTooltip cursor={{ fill: 'var(--muted)' }} content={<Detalle series={series} valor={valor} />} />
            <Bar dataKey="valor" maxBarSize={24} radius={[0, 4, 4, 0]} isAnimationActive={false}>
              {filas.map((f) => <Cell key={f.categoria} fill={f.otras ? 'var(--color-otras)' : 'var(--color-valor)'} />)}
              <LabelList
                dataKey="valor"
                position="right"
                className="fill-foreground"
                fontSize={12}
                formatter={(v: unknown) => (mayor && v === mayor.valores[0] ? valor(Number(v)) : '')}
              />
            </Bar>
          </BarChart>
        </ChartContainer>
      ) : (
        <>
          <div className="mb-1 flex gap-4 text-[12px]" aria-hidden>
            {g.series.map((s) => (
              <span key={s} className="inline-flex items-center gap-1.5">
                <i className="inline-block size-2.5 rounded-[2px]" style={{ background: SERIE[s]?.color }} />
                {SERIE[s]?.label ?? s}
              </span>
            ))}
          </div>
          <ChartContainer config={config} className="aspect-auto h-60 w-full">
            <BarChart data={filas} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barGap={2} accessibilityLayer>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="etiqueta" tickLine={false} axisLine={false} tick={{ fontSize: 12 }} />
              <YAxis width={64} tickLine={false} axisLine={false} tick={{ fontSize: 12 }} tickFormatter={eje} />
              <ChartTooltip cursor={{ fill: 'var(--muted)' }} content={<Detalle series={series} valor={valor} />} />
              {g.series.map((s) => (
                <Bar key={s} dataKey={clave(s)} name={SERIE[s]?.label ?? s} fill={`var(--color-${clave(s)})`} maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
              ))}
            </BarChart>
          </ChartContainer>
        </>
      )}
    </figure>
  );
}

function Detalle({
  active,
  payload,
  series,
  valor,
}: {
  active?: boolean;
  payload?: { payload: Fila }[];
  series: (string | undefined)[];
  valor: (v: number) => string;
}) {
  const f = active ? payload?.[0]?.payload : undefined;
  if (!f) return null;
  return (
    <div className="grid min-w-[8rem] gap-0.5 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
      <p className="mb-1 font-medium text-foreground">{f.etiqueta}</p>
      {series.map((s) => (
        <p key={clave(s)} className="flex items-center justify-between gap-3 text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            {s ? <i className="inline-block size-2.5 rounded-[2px]" style={{ background: SERIE[s]?.color }} /> : null}
            {s ? (SERIE[s]?.label ?? s) : 'Conocido'}
          </span>
          <span className="tabular-nums text-foreground">{valor(Number(f[clave(s)]))}</span>
        </p>
      ))}
      {f.pendientes > 0 ? (
        <p className="mt-1 text-status-warning-fg">
          + {f.pendientes} línea{f.pendientes === 1 ? '' : 's'} con monto pendiente
        </p>
      ) : null}
    </div>
  );
}
