# Logística — routing card

## EWO-041 source implementation — not deployment evidence

Durable operational journeys now live at the existing Logistics/Kernel seam:
public.logistica_journeys, logistica_journey_commands and logistica_journey_capture.
Departure retains its exact audit; return records trusted actor/facility and
effective/registered times before clearing the current-state pointer. Durable
command receipts and unit/journey revisions bind retries to the original trip.
Legacy missing history remains explicit; no Flota movement is inferred.
[ADR027](../../docs/adr/027-logistica-durable-journeys.md),
[contract](../../docs/archive/contracts/LOG-JOURNEY-001-contract.md),
[EWO/evidence](../../docs/archive/engineering-work-orders/EWO-041.md).
Migration is isolated and controlled; GET /health/ready reports missing capture
configuration. This does not approve or assert production activation.

## Current target vocabulary — 2026-10-15

Parada correctiva is Logistics' recorded stop routed to external or internal repair.
External-service cost is distinct from confirmation of actual release. Resolving
an operational reason does not declare a repair verified or authorize departure.
Journey and yard custody remain distinct correlated facts. Decisions and artifact
routing: [ADR025](../../docs/adr/025-abc-utilization-downtime.md). Earlier target-only
descriptions do not establish deployed readiness.

**DDD status:** provisional / unvalidated. **Likely an application service on Kernel**, not a confirmed Bounded Context: there is **no** `logistica` PostgreSQL schema. Evidence: `api/src/logistica` writes kernel `unidades` columns and (parked) `chofer_id`.

## Purpose

- **Ops visual (v0 desk):** `ambito`, `destino`, `ops_estado`, `salida_at`; registrar regreso; nav Logística → `/flota`.
- **Asignación chofer↔unidad:** port + HTTP exist; **parked** (not the desk).

## Authoritative docs

- [ADR-008](../../docs/adr/008-flota-schema.md) (port parked)
- [ADR-011](../../docs/adr/011-logistica-flota-ops-estado.md) — index; canonical Aldo: [architecture/ADR-009-logistica-flota-ops-estado-v0.md](../../architecture/ADR-009-logistica-flota-ops-estado-v0.md)
- [ADR-012](../../docs/adr/012-flota-sin-regreso-alertas.md)
- Brief: [brief-logistica-flota-visual-v0.md](../../docs/archive/design-system/brief-logistica-flota-visual-v0.md)
- Assign parked: [brief-logistica-asignacion-v0.md](../../docs/archive/design-system/brief-logistica-asignacion-v0.md)

## Language (subset)

`EN_RUTA`, `DISPONIBLE`, `FORANEO`, `LOCAL`, destino, registrar regreso. Do not confuse with Flota `SALIDA` abierta.

## Seams

Writes Kernel unidad fields. `FlotaSinRegresoPort` → Notifications. Must not mutate `flota.*` from registrar regreso (ADR-011). Must not write `andon.*`.

## Escalation

Any attempt to derive `ops_estado` from patio movements, or to un-park assignment UI, needs a product/architecture decision — do not silently decide.


## Approved target / navigation clarification (2026-10-01)

[ADR017](../../docs/adr/017-check-movement-seam.md) clarifies /logistica dashboard/Tower and /flota movements, matching AppShell/current approved dashboard spec; older /flota-only notes are historical. Assign-chofer desk remains parked; CHECK assignment is a separate Logistics/Admin capability. Read-only technical CHECK access; no mechanic edits/signature. Tower composes physical/readiness/check/urgency and max active severity; independent journey loop preserved. Policy/doc/check validation is server-side at departure, no UI authority. [ADR019](../../docs/adr/019-vehicle-insurance-policy.md) documentary owner proposed via port. Target only, no new schema or UI shipped in Slice0.


Approved owner update2026-10-01: R01–R05 adoptadas en [Slice0 package](../../docs/archive/engineering-work-orders/CHK-001-slice-0-review.md). Mapping facility por vehículo; MexicoCity día local; daily ACTIVA+Flota EN_PATIO/sinCHECKactivo; hard blockers aceite/refrigerante crítico/fuga severa/llanta severa-ponchadura/PSIcriticalconfig; claim/assign/invalidation en authorizedfacility; physical source Flota enum4 y divergence explícita; retorno overdue<=2hAttention/>2hCritical configurables. Sin decisiones owner pendientes ni código implementado; EWO015 Ready técnico, ejecución retenida.
