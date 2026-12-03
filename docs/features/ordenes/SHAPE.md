# Órdenes — maintenance work

Status: shaped 2026-12-03. Read-only in slice 1, capture in slice 2.

## Problem

An Orden is the record of one maintenance job on one Unidad. It is the anchor for
time (Duración de orden) and money (every cost hangs on an orden).

## Who

Supervisor opens, closes and corrects órdenes. Admin reads all and can correct.

## Rules

- An orden belongs to exactly one Unidad and has a type: **Preventivo** or
  **Correctivo**.
- States: abierta → cerrada, or cancelada. Opening and closing times are recorded and
  are the basis of any hours report.
- **Retroactive orden:** work done outside the app (for example an outside shop) is
  registered as an orden that is created already closed, with its real dates.
- The orden carries one main **Sistema**; "Sin desglose" is allowed.
- Km at opening is captured when known.

## Data

`orden`, `sistema` (catalog). Migrated from `visitas` and `visita_trabajos`
(`work_order_type`, `opened_at`, `completed_at`/`cerrado_at`, `cancelled_at`).

## Screens

- Órdenes list (open first), filter by unidad, type, sistema, state.
- Orden page: header (unit, type, sistema, dates, duration), work description, cost
  lines (see [Atribución de costos](../atribucion-costos/SHAPE.md)).
- Open / close / retroactive orden form.

## Out of scope

Signatures, photos checklist, CHECK inspections, mechanic assignment, Andon triggers.

## Open questions

- How is **Tiempo fuera de servicio** measured? Recommendation: an abierta orden counts
  as fuera de servicio unless the Supervisor marks it "no detiene la unidad". Not yet
  confirmed by the owner.

- Do we migrate visit photos and signatures, or leave them in the old tables as
  archive? Recommendation: keep in old tables, link from the orden page.
