# Team Mex MTTO — Product

Owner reset, 2026-12-03. This replaces the earlier PRDs and `context/PRODUCT.md`,
now in [the archive](archive/README.md). Terms follow the
[glossary](../context/GLOSSARY.md).

## Vision

A maintenance module that tells, for every **Unidad**, what maintenance work has been
done, **how long** it took and **how much money** it cost, and lets admin staff report
on it. The data must make sense in the database on its own, without the app
([ADR-031](adr/031-relational-core-schema.md)).

## Where we are

- Pilot: **Monterrey** (one sucursal, 14 units in production). No daily users yet.
- Stack: Next.js on Vercel, NestJS + Postgres on Railway, Auth0 login.
- Much was built from Sep to Nov 2026 without a single product shape. The modules
  outside the core are **frozen** (see below).

## Roles

| Role | Does |
|---|---|
| Supervisor | Opens and closes órdenes, attributes costs, reads the Expediente. |
| Admin | Same as Supervisor plus catalogs (units, sistemas, sucursales) and reports. |
| Mecánico | Not used yet. The permission model must allow granting cost attribution later. |

## Features

Each feature has a one-page shape. A shape is the source of truth for that feature.

| Feature | Shape |
|---|---|
| Unidades — the registry | [SHAPE](features/unidades/SHAPE.md) |
| Órdenes — maintenance work | [SHAPE](features/ordenes/SHAPE.md) |
| Atribución de costos | [SHAPE](features/atribucion-costos/SHAPE.md) |
| Expediente de unidad | [SHAPE](features/expediente/SHAPE.md) |
| Reportes | [SHAPE](features/reportes/SHAPE.md) |
| Inventario | [SHAPE](features/inventario/SHAPE.md) |

## Core rules

- Time = **Duración de orden** (open → close) and **Tiempo fuera de servicio**. Any
  hours report derives from order timestamps. No labor hours.
- Money = **Costo de mantenimiento** = parts consumed + external services. No internal
  labor, no operating costs (fuel, insurance, permits).
- Every cost hangs on an **Orden**. Work done outside the app gets a retroactive,
  already-closed orden.
- **Sistema** (frenos, motor, llantas…) is set per orden; a cost line may override it;
  "Sin desglose" is allowed.

## Delivery order

| Slice | Content |
|---|---|
| 0 | Design system from Figma: tokens + the 6–8 components the Expediente needs ([DESIGN](DESIGN.md)). |
| 1 | Core schema (starts empty, catalogs seeded; no data migration), read-only Expediente. |
| 2 | Supervisor cost attribution screen. |
| 3 | Reportes with CSV export and documented SQL views. |

## Frozen

No new work. Code stays on `main`. Each one is retired if the Monterrey pilot does not
ask for it, or comes back as its own shape if it does.

Andon · Salud (Health Score) · Flota / Logística (yard log, trips, Tower) · alert
catalog · campanita/notifications beyond what core needs · CHECK and daily check
(ADR016–020, ADR029) · ABC / utilization (ADR025, ADR028) · Andon notify dual-stack.

## Non-goals

GPS / TMS / telemetry · internal labor costing · fuel and operating costs · purchasing,
accounting, multi-warehouse, lots · non-vehicle assets.

## How we work

Slim process, see [AGENTS](../AGENTS.md): a shape per feature, ADRs only for
hard-to-reverse decisions, short evidence for schema, auth or production-data changes.
