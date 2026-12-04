# Inventario

Status: built in slice 2b ([EWO-072](../../engineering-work-orders/EWO-072.md)), 2026-12-04,
on the core schema. Screens: `/inventario` (Existencias), `/inventario/<id>`,
`/inventario/nueva`, `/inventario/entrada`, `/inventario/pendientes`. They replace the old
inventory screens; the old `inventario` schema and API stay untouched for the frozen
visit screens.

## Problem

Parts consumed on an orden carry a cost. Inventario knows the items, the stock and the
cost of each unit of stock.

## Who

Supervisor and Admin both manage the item catalog and register entries (owner,
2026-12-04). Supervisor consumes parts on órdenes. Capabilities: `inventario.catalogo`,
`inventario.entradas`; consuming needs `costos.atribuir`.

## Rules

- Items are registered once (name, family, supplier). Name and code are unique.
- Opening stock is entered by hand as entries; there is no CSV import (owner,
  2026-12-04).
- Entries add stock with cost without IVA; unit cost uses **weighted average** of the
  units with a known cost; the cost applied to a consumption is frozen at that moment.
- Consumption only happens through a refacción cost line on an orden.
- Entry with unknown cost is allowed and shown as pending. Its units do not count in the
  average. A withdrawal takes units with a known cost first, then units of the oldest
  pending entries; those become a separate pending line. Completing the entry's cost
  (once) values what is left and fills every line that used it.
- Annulling a refacción line returns its units to stock at the cost they left with.
  An orden with refacciones cannot be cancelled until they are annulled.
- **Salida por ajuste** (count, loss, entry captured twice) needs a reason and is not a
  maintenance cost. Stock is added only through entries.
- Movements are never changed or deleted (database trigger); only a pending cost is
  completed.
- Low-stock warning (`min_qty`, at or below) stays as a list filter, no notifications.

## Data

`familia`, `item`, `proveedor`, `stock`, `movimiento`; views `v_existencias`,
`v_entradas_pendientes`. Replaces the current `inventario` schema (`items`,
`familias`, `proveedores`, `stock`, `movimientos`, `valuation_state`,
`cost_operations`); no data is migrated. Items and opening stock are entered again.

## Screens

Existencias list (search, family, low stock), item page with movements and salida por
ajuste, new / correct item, entry form (cost per unit or total), entries without cost.
The movements of every refacción (kardex) are the report "Movimientos de inventario" in
[Reportes](../reportes/SHAPE.md) (slice 4); the item page links to it.

## Out of scope

Multi-warehouse, lots, purchase orders, reservations, positive
adjustments, CSV import.
