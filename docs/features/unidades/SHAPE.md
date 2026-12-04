# Unidades — the registry

Status: built in slice 1, 2026-12-04 (starts empty; units are entered by Admin). Screens: `/unidades`,
`/unidades/nueva`, `/expediente/<id>/editar`; API `/mtto/unidades`.

## Problem

Every cost and every orden must belong to a known Unidad. The registry is the list of
vehicles we maintain and the entry point to each one's Expediente.

## Who

Admin creates and edits units. Supervisor reads and searches.

## Rules

- A Unidad has a número interno, placas, tipo de unidad and a **sucursal** (required,
  today always `monterrey`).
- Units are deactivated, never deleted; history stays.
- A Unidad has one optional main photo.
- Everyone sees and edits only the units of their own sucursales.
- Km (odómetro) is not kept on the Unidad; each orden records it at opening (owner,
  2026-12-04, [EWO-070](../../engineering-work-orders/EWO-070.md)).

## Data

`sucursal`, `tipo_unidad`, `unidad`. Replaces `unidades`, `tipos_vehiculo`,
`facilities`, `vehicle_facilities`; no data is migrated. `sucursal` and `tipo_unidad`
are seeded catalogs.

## Screens

- Units list: search by número interno or placas, filter by tipo and active/inactive.
  Each row opens the Expediente.
- Unit form (Admin): create / edit / deactivate.

## Out of scope

Drivers (choferes), yard position, trips, health score, readiness: frozen modules.
