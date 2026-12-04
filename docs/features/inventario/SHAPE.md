# Inventario

Status: shaped 2026-12-03. Kept; moved into the core schema in slice 1.

## Problem

Parts consumed on an orden carry a cost. Inventario knows the items, the stock and the
cost of each unit of stock.

## Who

Supervisor receives parts and consumes them on órdenes. Admin manages the catalog.

## Rules

- Items are registered once (name, family, supplier).
- Entries add stock with cost; unit cost uses **weighted average**; the cost applied
  to a consumption is frozen at that moment.
- Consumption only happens through a refacción cost line on an orden.
- Entry with unknown cost is allowed and shown as pending.
- Low-stock warning (`min_qty`) stays as a list, no notifications.

## Data

`familia`, `item`, `proveedor`, `stock`, `movimiento`. Replaces the current
`inventario` schema (`items`, `familias`, `proveedores`, `stock`, `movimientos`,
`valuation_state`, `cost_operations`); no data is migrated. Items and opening stock
are entered again.

## Screens

Existencias list, item page with movements, entry form. Keep the current flows; they
get restyled in the new design system, not redesigned.

## Out of scope

Multi-warehouse, lots, purchase orders, kardex reports, reservations.
