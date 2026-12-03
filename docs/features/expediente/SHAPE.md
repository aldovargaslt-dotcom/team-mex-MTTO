# Expediente de unidad

Status: shaped 2026-12-03. Read-only version in slice 1.

## Problem

The owner's core question: *what has been done to this truck, and how much time and
money has it cost?* The Expediente answers it on one page.

## Who

Supervisor and Admin.

## Rules

- Totals for a chosen period: Costo de mantenimiento (known + pending shown apart),
  number of órdenes, total Duración de orden, Tiempo fuera de servicio.
- Breakdown by Sistema and by Preventivo / Correctivo.
- Timeline of órdenes, newest first; each opens the orden page.
- Every number on the page must equal what the documented SQL views return.

## Data

Reads only: `unidad`, `orden`, `orden_costo` through the report views of
[Reportes](../reportes/SHAPE.md).

## Screens

Record page: header (photo, número interno, placas, tipo, sucursal), period selector,
totals, breakdowns, órdenes timeline.

## Out of scope

Health score, readiness, trips, documents (insurance etc.).
