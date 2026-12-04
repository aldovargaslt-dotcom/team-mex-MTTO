# ADR-031 — Relational core schema for the unit record

## Status

Accepted, 2026-12-03 (owner, status review). Supersedes [ADR-002](002-schema-per-module.md)
**for the core features only**: Unidades, Órdenes, Atribución de costos, Expediente,
Reportes and Inventario. Frozen modules keep their schemas until they are retired.

## Context

The product was reset around one question: *what has happened to this Unidad, and how
much time and money has it cost?* ([PRODUCT](../PRODUCT.md)). The owner requires that the
database be usable **without the application**: an admin or analyst should be able to
open Postgres in any SQL client and answer that question.

The current database works against that requirement:

- About 57 entities across 10 schemas. ADR-002 forbids cross-schema foreign keys and
  JOINs, so references such as `unit_ref uuid` are unchecked and can point at nothing.
- Business facts live in `jsonb` payloads (for example `maintenance_external_services.data`).
- Eight or more separate migration runners (`api/src/db/run-*-migrations.ts`).

Production holds little data: 14 units in `monterrey` and their orders. Restructuring
has never been cheaper than now.

## Decision

1. The core features share **one Postgres schema** (working name `mtto`) with **real
   foreign keys** between tables: unidad → orden → cost lines, sucursal, sistema,
   tipo de unidad, inventario items.
2. Business facts use **typed columns**. `jsonb` is allowed only for opaque payloads
   nobody reports on, such as raw attachments metadata.
3. Every table and column carries a `COMMENT ON` in plain Spanish that explains what
   it means in business terms.
4. Standard reports are exposed as **documented SQL views** in the same schema, such
   as cost per unit per period and order duration. Views are part of the contract and
   get tests.
5. **One migration track** for the core schema.
6. Money is stored in integer cents (MXN) with explicit net / tax / gross columns;
   unknown tax is `NULL`, never zero (keeps the
   [glossary rule](../../context/GLOSSARY.md)).
7. Permissions are capability-based (for example `costos.atribuir`), granted to roles,
   so a Mecánico role can receive attribution later without code changes.
8. **No data migration** (owner, 2026-12-04). The core schema starts empty except for
   seeded catalogs (sucursal, tipo de unidad, sistema). Monterrey units, órdenes and
   costs are entered again through the app. The old tables are left untouched: frozen
   modules keep reading them until those modules are retired.

## Alternatives Considered

### Option A — Keep ADR-002 and add a read-only `reporting` schema of views

Cheapest to start. Rejected: the views would paper over unchecked references and
`jsonb` facts, and every new feature would keep paying the cross-schema cost.

### Option B — Relational core schema (chosen)

More work up front, but the database becomes self-explaining and safe to query directly.

### Option C — New repository and new database

Rejected: it throws away deploy, auth and Monterrey data for no benefit over B.

## Consequences

### Positive

- Reports can be answered in SQL without the app; the database enforces integrity.
- One place to change when a requirement changes; fewer moving migration parts.

### Negative / Trade-offs

- Module boundaries inside the core are enforced by code organization, not schemas.
- Monterrey history from before the core goes live is not in the core; it is re-entered
  as needed (retroactive órdenes) or stays only in the old tables.
- Frozen modules still use ADR-002-style opaque references to the old unit table
  until they are retired or re-pointed.

## Risks

- There is no production backup ([DEPLOY](../../DEPLOY.md)); take one before the
  first core schema migration runs in production, even though it only adds a schema.
- Auth/users (`auth` schema) stays as is; the core references users by id only.

## Follow-up

- Slice 1 designs the concrete tables and the catalog seed. The current entities
  (`unidades`, `tipos_vehiculo`, `facilities`, `vehicle_facilities`, `visitas` +
  `visita_*`, `inventario.*`, `maintenance_external_services`,
  `maintenance_service_cost_lines`) are reference for the design only; no data is
  copied.
