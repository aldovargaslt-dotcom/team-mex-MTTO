# Atribución de costos

Status: servicios externos built in slice 2a ([EWO-071](../../engineering-work-orders/EWO-071.md)):
add, complete, correct (versioned, with motivo), annul, history, `/ordenes/pendientes`.
Refacción lines come in slice 2b with core Inventario.

## Problem

To know what a Unidad cost us, every part consumed and every external service must be
attributed to the orden (and so the unit) that caused it, with its amount.

## Who

Supervisor attributes and completes amounts. The permission is a capability
(`costos.atribuir`) so it can be granted to a Mecánico later.

## Tasks

Flows: [FLOWS](FLOWS.md).

- Registrar un servicio externo — Supervisor — the line is on the orden, known or pending.
- Completar costos pendientes — Supervisor — the line is no longer pending.

## Rules

- A **cost line** belongs to one orden and is either a **refacción** (an inventory
  item, quantity, unit cost from Inventario) or a **servicio externo** (provider,
  concept, amounts).
- A cost line inherits the orden's Sistema and may override it.
- Amounts are MXN in cents: net, tax, gross. Unknown amount or tax is **pending**,
  never zero. Pending lines are visible everywhere totals are shown.
- Parts included in an external service invoice are counted once, inside the service.
- An external service's cost is recognized on the date the work concluded.
- Corrections keep history (who, when, why); lines are not silently overwritten.

## Data

`orden_costo` (cost line), `proveedor`; refacción lines reference Inventario
`item` and its movement. Replaces `visita_piezas`, `inventario.cost_operations`,
`maintenance_external_services`, `maintenance_service_cost_lines`; no data is migrated.

## Screens

- On the orden page: "Agregar refacción", "Agregar servicio externo", list of lines
  with totals and pending marker. Phone-friendly.
- "Costos pendientes" list for the Supervisor to complete amounts later.

## Out of scope

Internal labor, purchase orders, accounting, payment status.
