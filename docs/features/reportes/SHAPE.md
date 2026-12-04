# Reportes

Status: built in slice 3 ([EWO-073](../../engineering-work-orders/EWO-073.md)), waiting
for owner review. The SQL views started in slice 1. Analyst guide: [SQL.md](SQL.md).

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
- A report shows only the user's sucursales: every view has `sucursal_id`.
- Period is month to month, at most 36 months; a table shows up to 20,000 rows.

## Data

SQL views over `unidad`, `orden`, `orden_costo`, `sistema`. Each view and column has
a Spanish `COMMENT ON`. Created in [EWO-070](../../engineering-work-orders/EWO-070.md):
`v_costo_linea`, `v_costo_unidad_mes`, `v_costo_sistema_mes`, `v_costo_tipo_orden_mes`,
`v_costos_pendientes`, `v_orden_duracion`, `v_tiempo_fuera_servicio_unidad_mes`.
EWO-073 adds `sucursal_id` to the three views that lacked it. The catalog of reports
(view, columns, filters, period column) is `api/src/core/reportes-catalogo.ts`.

Reports in the app: costo por unidad y mes · costo por sistema y mes · preventivo vs
correctivo · detalle de costos · costos pendientes · órdenes y su duración · tiempo
fuera de servicio.

## Screens

Reports page: pick report, period, filters (unidad, tipo, sistema), table + CSV
export. Charts only where they help comparison: none built yet; the table plus CSV
covers slice 3.

## Out of scope

Utilization percentages, trend analysis of causes, scheduled email reports.
