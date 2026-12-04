# Órdenes — maintenance work

Status: read-only built in slice 1, 2026-12-04 (`/ordenes`, `/ordenes/<id>`; API `/mtto/ordenes`).
Capture built in slice 2a ([EWO-071](../../engineering-work-orders/EWO-071.md)):
`/ordenes/nueva`, `/ordenes/<id>/editar`, close / cancel on the orden page, bitácora.

## Problem

An Orden is the record of one maintenance job on one Unidad. It is the anchor for
time (Duración de orden) and money (every cost hangs on an orden).

## Who

Supervisor opens, closes and corrects órdenes. Admin reads all and can correct.

## Tasks

Flows: [FLOWS](FLOWS.md).

- Abrir una orden — Supervisor — the orden is open and the unit counts as fuera de servicio.
- Registrar trabajo ya hecho — Supervisor / Admin — a closed orden with its real dates.
- Cerrar una orden — Supervisor — closed, with its Duración de orden.
- Cancelar una orden — Supervisor / Admin — out of reports, motivo in the bitácora.

## Rules

- An orden belongs to exactly one Unidad and has a type: **Preventivo** or
  **Correctivo**.
- States: abierta → cerrada, or cancelada. Opening and closing times are recorded and
  are the basis of any hours report.
- **Retroactive orden:** work done outside the app (for example an outside shop) is
  registered as an orden that is created already closed, with its real dates.
- The orden carries one main **Sistema**; "Sin desglose" is allowed.
- Km at opening is captured when known.
- **Tiempo fuera de servicio:** an orden counts as fuera de servicio while it is
  abierta unless the Supervisor marks it "no detiene la unidad" (owner, 2026-12-04,
  [EWO-070](../../engineering-work-orders/EWO-070.md)). Cancelled órdenes and their
  costs do not count in reports.

## Data

`orden`, `sistema` (catalog). Replaces `visitas` and `visita_trabajos`; no
data is migrated (past work is entered as retroactive órdenes if needed). `sistema` is
a seeded catalog.

## Screens

- Órdenes list (open first), filter by unidad, type, sistema, state.
- Orden page: header (unit, type, sistema, dates, duration), work description, cost
  lines (see [Atribución de costos](../atribucion-costos/SHAPE.md)).
- Open / close / retroactive orden form.

## Out of scope

Signatures, photos checklist, CHECK inspections, mechanic assignment, Andon triggers.
