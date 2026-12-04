# Unidades — the registry

Status: shaped 2026-12-03. Built in slice 1 (starts empty; units are entered by Admin).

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

## Open questions

- Do we keep km (odómetro) on the Unidad or only on each orden? Recommendation: on
  each orden, as reported at opening.
