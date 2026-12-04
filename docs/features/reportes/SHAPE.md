# Reportes

Status: shaped 2026-12-03. Built in slice 3; the SQL views start in slice 1.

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
- Every report exports to CSV.

## Data

SQL views over `unidad`, `orden`, `orden_costo`, `sistema`. Each view and column has
a Spanish `COMMENT ON`. Created in [EWO-070](../../engineering-work-orders/EWO-070.md):
`v_costo_linea`, `v_costo_unidad_mes`, `v_costo_sistema_mes`, `v_costo_tipo_orden_mes`,
`v_costos_pendientes`, `v_orden_duracion`, `v_tiempo_fuera_servicio_unidad_mes`.

## Screens

Reports page: pick report, period, filters (unidad, tipo, sistema), table + CSV
export. Charts only where they help comparison.

## Out of scope

Utilization percentages, trend analysis of causes, scheduled email reports.
