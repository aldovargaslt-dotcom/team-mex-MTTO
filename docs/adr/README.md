# ADRs

**2026-12-03 product reset:** [ADR031 — Relational core schema](031-relational-core-schema.md) supersedes ADR-002 for the core features. ADRs for frozen modules (Andon, Salud, Flota/Logística, alert catalog, CHECK, ABC/utilization: 005, 008, 010–013, 016–020, 025, 027–029) stay as history of how that code works; see [PRODUCT](../PRODUCT.md).

[ADR028 — Vigencia ABC configurable](028-configurable-abc-validity.md): principio
de producto aceptado 2026-10-17; sustituye vigencia diaria universal, sin aprobar
calendario detallado, scheduler, migraciones ni ejecución.

Fuente de arquitectura de Team Mex (**único SoT de decisiones**; no hay `docs/decisions/`). Estado: **aceptado (v0)** salvo que un ADR posterior lo sustituya.

Baseline as-is para agentes: [context/ARCHITECTURE.md](../../context/ARCHITECTURE.md). Enrutado: [ICM.md](../archive/ICM.md). Plantilla para un ADR **nuevo**: [ADR-TEMPLATE.md](ADR-TEMPLATE.md).

El archivo 004 se llama `ADR-004-…` (histórico). No renombrar en un overlay de proceso.

| # | Archivo | Tema |
|---|---------|------|
| 000 | [000-thin-kernel.md](000-thin-kernel.md) | Kernel delgado; dueños de módulo |
| 001 | [001-visita-cerrada-outbox.md](001-visita-cerrada-outbox.md) | Envelope congelado `VisitaCerrada` |
| 002 | [002-schema-per-module.md](002-schema-per-module.md) | Schema por módulo; sin FKs ni JOINs cruzadas |
| 003 | [003-shadcn-tailwind.md](003-shadcn-tailwind.md) | UI: shadcn + Tailwind + north star |
| 004 | [ADR-004-tdd-test-bar-andon-v0.md](ADR-004-tdd-test-bar-andon-v0.md) | Barra TDD: IDs C / O / I / A / N / S |
| 005 | [005-andon-no-stock-alerts.md](005-andon-no-stock-alerts.md) | Andon ≠ alertas de stock |
| 006 | [006-notifications-schema.md](006-notifications-schema.md) | Schema `notifications` (inbox) |
| 007 | [007-inventario-stock-bajo.md](007-inventario-stock-bajo.md) | `min_qty` / `StockBajo` |
| 008 | [008-flota-schema.md](008-flota-schema.md) | Schema `flota`, rol `LOGISTICA`, envío especial, puerto asignación chofer↔unidad (parked UI) |
| 009 | [009-icono-tipo-vehiculo.md](009-icono-tipo-vehiculo.md) | `tipos_vehiculo.icono` (glifo del catálogo) |
| 010 | [010-salud-unidad.md](010-salud-unidad.md) | Schema `salud`, Health Score, alerta derivada |
| 011 | [011-logistica-flota-ops-estado.md](011-logistica-flota-ops-estado.md) | Kernel `ambito` / `destino` / `opsEstado`; registrar regreso. Canónico Aldo: [architecture/ADR-009](../../architecture/ADR-009-logistica-flota-ops-estado-v0.md) |
| 012 | [012-flota-sin-regreso-alertas.md](012-flota-sin-regreso-alertas.md) | `salida_at`, schema `alertas`, emit `FLOTA_SIN_REGRESO`. Canónico Aldo: [architecture/ADR-010](../../architecture/ADR-010-flota-sin-regreso-alertas-v0.md). No sustituye [010-salud](010-salud-unidad.md). |
| 013 | [013-alert-catalog-ownership.md](013-alert-catalog-ownership.md) | Catálogo de Alertas: façade de umbrales + overlay `alert_catalog.tipo`. No mergea `andon` / `alertas` / `notifications`. |
| 014 | [014-foto-unidad.md](014-foto-unidad.md) | Una foto opcional en `unidades`. No entra en `VisitaCerrada`. |
| 015 | [015-borrador-unico-creacion-atomica-visita.md](015-borrador-unico-creacion-atomica-visita.md) | Un borrador por unidad + creación atómica de visita. |

| 016 | [016-visita-check-evolution.md](016-visita-check-evolution.md) | Visita/CHECK1:1; supersession parcial ADR-015; CHECK_COMPLETED separado de mantenimiento. |
| 017 | [017-check-movement-seam.md](017-check-movement-seam.md) | CHECK válido y puertos de salida, loops independientes, Torre y navegación. |
| 018 | [018-mecanico-auth-signature-identity.md](018-mecanico-auth-signature-identity.md) | MECANICO y identidad production confiable; stub sólo no-production. |
| 019 | [019-vehicle-insurance-policy.md](019-vehicle-insurance-policy.md) | Documentos mínimos POLIZA_SEGURO y policy de salida. |
| 020 | [020-check-storage-migrations-scheduler.md](020-check-storage-migrations-scheduler.md) | S3 privado, migrations TypeORM y daily command/scheduler. |
| 021 | [021-user-access-directory.md](021-user-access-directory.md) | Directorio Auth persistente, bootstrap y administración de accesos OIDC. |
| 022 | [022-alert-attention-priority.md](022-alert-attention-priority.md) | Inicio por condiciones activas, prioridad configurable por dueño y guardados auditados. |

ADR-016–020 registran decisiones de owner aprobadas el 2026-10-01; contratos técnicos detallados del [paquete Slice 0](../archive/engineering-work-orders/CHK-001-slice-0-review.md) fueron aprobados por owner junto a R01–R05; addenda explícitos preservan cuerpos anteriores. No son evidencia de implementación. ADR-015 permanece como histórico con supersession parcial enlazada.

Mapa de bounded contexts → directorios: [context-map.md](context-map.md). Briefs visuales de corte: [docs/design-system/](../archive/design-system). Sistema de ingeniería UI (spec UX, Visual QA): [docs/design/](../archive/design).

## Cuándo escribir un ADR

Nuevo ADR (o el existente pasa a *superseded*) cuando cambie:

- un **schema** PostgreSQL o la frontera de un módulo
- un **envelope** de evento (`VisitaCerrada`, `StockBajo`, …)
- el **ownership** de un bounded context (quién escribe qué tablas / puertos)

No hace falta ADR para copy, tokens CSS, CI, o plantillas de PR. Cortes **visual only**: brief en `docs/design-system/*` (Must/Don’t) + spec UX en [docs/design/](../archive/design) si cambia jerarquía; “ninguno — visual only” en el PR.

No reescribir en silencio un ADR aceptado. Ver regla en `.cursor/rules/docs-adr.mdc`.

[ADR023 — Apertura explícita de mantenimiento](023-maintenance-order-opening.md): marca de apertura sin cambiar lifecycle/efectos de CHECK o cierre.

[ADR024 — Guard de schema del release antes de bootstrap](024-ui-release-bootstrap-guard.md).

[ADR025 — ABC, reason-based downtime and correlated departure](025-abc-utilization-downtime.md)
records user-confirmed target decisions consolidated 2026-10-15. Explicit partial
supersession of ADR016/017/020/023 and extension of ADR011; historical bodies are
preserved. Safety validation and the new proposed technical contract remain gates,
not implementation or deployment approval.

[ADR026 — Costos históricos y valoración de refacciones](026-inventario-costos-historicos.md): Accepted for the authorized implementation; Inventario owns valuation and historical snapshots. Manual migration and coordinated feature activation remain explicit release steps.

[ADR027 — Durable Logistics journeys](027-logistica-durable-journeys.md): Logistics journey/return capture with trusted attribution and isolated controlled cutover; integrates PR95 without replacing inventory ADR026.

[ADR028 — Vigencia configurable ABC](028-configurable-abc-validity.md): decisión
histórica, sustituida en política efectiva por
[ADR029 — Chequeo diario universal](029-daily-only-unit-checks.md) por instrucción
usuario2026-10-18. Daily/Stock e intervalos ya no gobiernan operación.

[ADR030 — Análisis de mantenimiento](030-maintenance-analysis-contracts.md):
**Accepted para construcción local EWO-063** por autorización posterior del propietario.
Captura externa, horarios y snapshots implementados; evidencia y cobertura temporal
pendiente de fuentes ABC/UTIL en EWO-063. Activación/migración externa y despliegue
no ejecutados. Contrato técnico AN-MTTO-001 enlazado.

[ADR031 — Relational core schema for the unit record](031-relational-core-schema.md): accepted 2026-12-03; one `mtto` schema with real FKs, typed columns, Spanish comments, documented report views; supersedes ADR-002 for the core.
