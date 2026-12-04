# Reportes

Status: built in slice 3 ([EWO-073](../../engineering-work-orders/EWO-073.md)); slice 4
(owner, 2026-12-04) adds charts, the inventory movements report
([EWO-074](../../engineering-work-orders/EWO-074.md)) and a read-only role for analysts
([EWO-075](../../engineering-work-orders/EWO-075.md)). Waiting for owner review. Analyst
guide: [SQL.md](SQL.md).

## Problem

Admin staff need cost and time reports across units, and the data must be usable
without the app.

## Who

Admin (all), Supervisor (read).

## Rules

- Every report is backed by a **documented SQL view** in the core schema; the app
  only displays and exports it. Views are tested.
- Standard views: cost per unidad per period · cost per sistema · preventivo vs
  correctivo · órdenes with duration · tiempo fuera de servicio per unidad · pending
  costs.
- Comparisons use net amounts; tax and gross are shown apart; pending is never zero.
- Every report exports to CSV (UTF-8, amounts in pesos, a pending amount is an empty
  cell, never 0).
- A report shows only the user's sucursales: every view of órdenes and costs has
  `sucursal_id`. Inventory is one warehouse with no sucursal, so the movements report
  is not limited by sucursal (same as the inventory screens).
- Period is month to month, at most 36 months; a table shows up to 20,000 rows.
- **Charts** only on reports that compare amounts or hours: cost per unidad, cost per
  sistema, preventivo vs correctivo, tiempo fuera de servicio. They draw the same rows
  as the table, net amounts only, top 10 plus "Otras". Lines with a pending amount are
  counted per bar and never drawn as $0.
- **Analysts** read the views in SQL through the role `mtto_lector`: SELECT on every
  `mtto` view, nothing on tables, no writes. It sees every sucursal. Logins are created
  by the owner ([SQL.md](SQL.md#acceso-de-solo-lectura)); no password lives in the repo.

## Data

SQL views over `unidad`, `orden`, `orden_costo`, `sistema`. Each view and column has
a Spanish `COMMENT ON`. Created in [EWO-070](../../engineering-work-orders/EWO-070.md):
`v_costo_linea`, `v_costo_unidad_mes`, `v_costo_sistema_mes`, `v_costo_tipo_orden_mes`,
`v_costos_pendientes`, `v_orden_duracion`, `v_tiempo_fuera_servicio_unidad_mes`.
EWO-073 adds `sucursal_id` to the three views that lacked it. The catalog of reports
(view, columns, filters, period column) is `api/src/core/reportes-catalogo.ts`.

EWO-074 adds `v_movimiento_inventario` (one row per inventory movement).

Reports in the app: costo por unidad y mes · costo por sistema y mes · preventivo vs
correctivo · detalle de costos · costos pendientes · órdenes y su duración · tiempo
fuera de servicio · movimientos de inventario.

## Screens

Reports page: pick report, period, filters (unidad, tipo, sistema, refacción), chart
where it helps, table + CSV export. The page opens on a report and filter given in its
address, so a refacción's page links to its movements.

## Out of scope

Utilization percentages, trend analysis of causes, scheduled email reports.

## Open questions

- Single-series bars use `chart-1` (navy), per [DESIGN](../../DESIGN.md). The dataviz
  palette check finds it very dark for a data color (lightness 0.19, low chroma). A
  lighter series color in Figma (`chart/series`, for example a teal around `#00929F`,
  which passes every check against the preventivo blue and the correctivo orange) would
  read better. That is a Figma token decision for the owner.
