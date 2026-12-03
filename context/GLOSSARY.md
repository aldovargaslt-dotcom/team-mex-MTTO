# Ubiquitous Language / Glossary

## Registro de unidad — términos acordados 2026-12-03

Acordados con el propietario en la revisión de estado (grill-with-docs). Son
términos, no autorización de implementación.

**Unidad**:
Vehículo de la flota, el único tipo de bien que se registra. Su expediente concentra órdenes, costos y tiempos.
_Avoid_: Activo, asset, truck, camión (como término genérico)

**Costo de mantenimiento**:
Refacciones consumidas más servicios externos atribuidos a una unidad. No incluye mano de obra interna ni costos de operación (combustible, seguros, permisos).
_Avoid_: gasto operativo, costo total de la unidad

**Atribución de costo**:
Vínculo de una refacción consumida o un servicio externo con la unidad (y la orden) que lo originó. Hoy la registra el Supervisor; el modelo debe permitir otorgarla después a un Mecánico.
_Avoid_: asignación de costo, cargo

**Duración de orden**:
Tiempo entre la apertura y el cierre de una orden de mantenimiento. Es la base de cualquier reporte de horas.
_Avoid_: horas hombre, mano de obra, tiempo de mecánico

**Tiempo fuera de servicio**:
Tiempo en que la unidad no estuvo disponible por mantenimiento.
_Avoid_: downtime (en copy de UI), tiempo muerto

## Análisis de mantenimiento — alcance confirmado 2026-10-18

Definiciones de producto acordadas durante discovery con GrillMe; no afirman
captura implementada ni autorización de ejecución.

| Término | Significado acordado |
|---|---|
| Costo de mantenimiento (alcance de análisis) | Refacciones consumidas más servicios externos, sin valorar mano de obra de mecánicos internos. Las refacciones incluidas en un servicio externo se cuentan una sola vez. |
| Tendencias por sistema | Evolución de intervenciones y costos atribuibles a sistemas como frenos, llantas y suspensión. Las posibles causas operativas las interpreta el equipo, no el software. |
| Servicio externo (captura acordada) | Servicio contratado cuyo registro corresponde al supervisor de mecánica; admite desglose por sistema y Sin desglose cuando no existe detalle. No equivale a compra externa de refacciones. |
| Tiempo sin operar (análisis) | Distingue indisponibilidad por mantenimiento, retención por otra causa y tiempo disponible sin utilizarse; conserva Sin información donde falta evidencia. |
| Utilización (análisis acordado) | Se mide contra el horario esperado de operación, configurable. Sin horario definido no se presenta un porcentaje definitivo. |
| Intervención por sistema (análisis acordado) | Distingue revisión/ajuste, reparación y cambio de componente para comparar frecuencias y, con evidencia suficiente, km entre reparaciones o cambios. |
| Conclusión económica de servicio externo | Día acreditado en que se concluyó el trabajo, usado para reconocer su costo incluso si cruzó meses. No es la liberación operativa de Logística ni la fecha de captura/pago. |
| Cobertura temporal completa (utilización) | Evidencia suficiente de horario, elegibilidad y clasificación temporal para todo el alcance solicitado. Solo con cobertura completa y denominador positivo se muestra porcentaje. |

Para el análisis de costos se acordó comparar sin IVA, mostrando impuestos y
total por separado cuando se conocen; IVA desconocido no equivale a cero. Los
servicios se atribuyen al periodo de conclusión; un costo pendiente no equivale
a cero y completarlo conserva la fecha de captura. Directivo configura horarios;
Supervisor consulta y solicita ajustes por el canal existente.

## Current ABC/utilization vocabulary — 2026-10-15

These target meanings follow [ADR025](../docs/adr/025-abc-utilization-downtime.md);
older opening/PSI descriptions below are historical where explicitly superseded.

| Term | Meaning |
|---|---|
| Borrador de mantenimiento | Preparation for future maintenance; does not withdraw the unit. |
| Abrir orden | Explicitly withdraw the unit for Preventive/Corrective maintenance now. |
| Indisponibilidad / downtime | Confirmed withdrawal from operation, supported by one or more active reasons. |
| Motivo de indisponibilidad | A team's unresolved maintenance/operational reason; resolving it does not resolve another team's reason. |
| Parada correctiva | Logistics-recorded stop routed to external service or internal corrective maintenance. |
| Servicio externo finalizado | Logistics confirms real release from external service; entering cost alone is not completion. |
| Retenida para verificación | Maintenance downtime may have ended, but technical verification still prevents departure. |
| Revisión focalizada / focused recheck | Personal signed verification of named repaired findings, preserving the original ABC. |
| Requiere confirmación | Current display status when evidence is missing/conflicting; not inferred availability. |
| Administrativo | Existing ADMIN_DIRECTIVO role, not a new actor type. |

Terms found in code, UI, database, tests, or documentation. **Do not invent business terms.** If a word means different things, that is called out.

**WO** is reserved for the Supervisor visit wizard (Orden de Trabajo / work-order UI). Engineering execution artifacts are **Engineering Work Order** with IDs `EWO-xxx`. Never call those `WO`.

| Term | Meaning | Area | Notes / Non-meaning |
|---|---|---|---|
| Team Mex / MTTO | This product: mantenimiento + inventario + andon + flota + salud | Product | Repo `team-mex-MTTO` |
| Unidad | Fleet unit (vehicle). Identity includes número interno (`nombre`) and `placas` | Kernel | Not a TMS “vehicle on a map” |
| Número interno | Display name of the unit (e.g. `FOTON`) | Kernel / UI | Upsert key for seed is **placas**, not this name |
| Placas | License plate; catalog upsert key | Kernel | |
| Tipo / TipoVehiculo | Operational family: `STOCK`, `RUTAS`, `CAMIONES 3 Y MEDIA` | Kernel | Not a manufacturer model. Optional `icono` (ADR-009) |
| Chofer | Driver catalog person | Kernel | Not an app login role. Estado `ACTIVO` / `INACTIVO` |
| `motivoInactivacion` | Why a unit is `INACTIVA`; `ENVIO_ESPECIAL` or null | Kernel | Envío especial is a **motivo**, not a third `EstadoUnidad` |
| Envío especial | Reason a unit is inactive for maintenance | Kernel / Flota spec | Does **not** require a patio `SALIDA` |
| `SUPERVISOR` | Role: visit wizard, Andon Enterado, Inventario | Auth | |
| `ADMIN_DIRECTIVO` | Role: catalog write, Flota, Salud config, read historial | Auth | UI often “Administrador” |
| `LOGISTICA` | Role: Flota desk + ops; not wizard / inventario / andon UI | Auth | Nav → `/flota` only |
| Visita | Maintenance visit aggregate | Mantenimiento | States include borrador vs `CERRADO` |
| **WO** | Visit **wizard** UI (Supervisor): Datos → Trabajos → Obs → Fotos → Piezas → Firmas → Confirmar | Mantenimiento / UI | CSS `wo-wizard`. **Not** an Engineering Work Order. Spanish product sense: orden de trabajo de visita |
| Trabajos A–E | Catalog work types required to close a visit (≥1) | Mantenimiento | UX “operacional” cortes A–E are a **different** program (copy/existencias); do not fuse with Flota tablero |
| Piezas | Consumption lines on the visit (`visita_piezas`) | Mantenimiento | `itemId` opaque; no stock fields on the visit DTO |
| `DESDE_STOCK` | Consume from inventario stock (`SALIDA_OT` if qty available) | Mantenimiento × Inventario | Insufficient stock → 400, visit stays `BORRADOR` |
| `COMPRA_EXTERNA` | External buy; pendiente de comprobante; no stock movement | Mantenimiento × Inventario | |
| `VisitaCerrada` | Frozen outbox envelope on successful close | Kernel / Mantenimiento | ADR-001 |
| Inventario | Parts catalog + stock + movements | Inventario | Schema `inventario` |
| Familia / Ítem / SKU / Proveedor | Inventory catalog concepts | Inventario | |
| `min_qty` | Opt-in low-stock threshold (`null` = no alert) | Inventario | Brief alias `stock_min` is **not** persisted |
| Bajo / Agotado | Stock badges: `qty <= min_qty` and `qty = 0` | Inventario / UI | Not Andon |
| `StockBajo` / `StockReabastecido` | Inbox events from Inventario via `StockAlertPort` | Inventario → Notifications | Must not write `andon.*` |
| Andon | Overdue **maintenance** notice (km/days since last closed visit) | Andon | Schema `andon`. **Not** stock alerts (ADR-005). **Not** salud threshold. **Not** flota sin regreso |
| Aviso (`ABIERTO` / `ENTERADO` / `RESUELTO`) | Andon notice lifecycle | Andon | Enterado is in-app; does not resolve. Resolve via `VisitaCerrada`; también al dejar de cumplirse la regla vigente (ADR-022), sin mantenimiento ficticio |
| `NotifyPort` | Outbound Andon notify seam | Andon | Default provider `noop` |
| Dual-stack notify | Two factories: `andon-notifier.factory.ts` vs `andon/notify/` | Andon | Known conflict; do not unify |
| Alerta activa (Inicio) | Problema cuya condición fuente aún se cumple; consultar no lo cierra | Andon / Inventario / UI | Una por problema, sin estado En atención. El mismo artículo puede tener stock bajo y comprobante pendiente independientes. SPEC-ALERT-ATTENTION-001 |
| Seguimiento / Atención inmediata | Dos prioridades configurables de las condiciones activas | Andon / Inventario | Crítico depende del límite del dueño, no de haber leído el aviso |
| Flota (filtro de Inicio) | Alertas de mantenimiento de unidades | UI mantenimiento | No es la navegación Flota/Logística ni concede permisos de viajes |
| Campanita | Shell bell → `/notificaciones` inbox | Notifications | |
| Inbox / `inbox_item` | Notification row with `dedupe_key` | Notifications | Schema `notifications` |
| Flota | Yard bitácora: sitios, `SALIDA`/`ENTRADA`, firmas, `unidad_operativa` | Flota | Schema `flota`. Not GPS |
| Sitio | Named place for a movement (patio, cliente, taller) | Flota | |
| `SALIDA` / `ENTRADA` | Yard movement pair | Flota | Open salida = “en ruta” **in the bitácora sense** |
| Firma `CHOFER` / `AVAL` | Required on patio movement alta | Flota | Distinct from visit firmas chofer/jefe |
| `ops_estado` | Kernel field `EN_RUTA` \| `DISPONIBLE` | Logística / Kernel | **Not** derived from Flota SALIDA/ENTRADA in ADR-011 |
| `ambito` | `FORANEO` \| `LOCAL` | Logística / Kernel | |
| `destino` | Free-text current destination | Logística / Kernel | |
| `salida_at` | Timestamp for sin-regreso evaluation | Logística / Kernel | ADR-012 |
| Registrar regreso | `EN_RUTA` → `DISPONIBLE` | Logística | `POST /logistica/regresos/:unidadId` |
| Asignación chofer↔unidad | Kernel `unidades.chofer_id` via port | Logística | **Parked** UI; HTTP may exist |
| Alertas (schema) | Shared config for sin-regreso thresholds | Alertas | Not Andon; HTTP under `/logistica/alertas`; UI absorbed by Configuración → Alertas |
| Alertas (producto) | Config UI + inbox/campanita label | Shared | Internal names Andon / `notifications` / schema `alertas` stay in code |
| Alert Catalog | Shared type registry (family, `active`, threshold mode) | Shared | Overlay schema `alert_catalog`. Not a confirmed BC. ADR-013 |
| Configuración → Alertas | Role-filtered catalog of alert **types** | Shared / UI | `/configuracion/alertas`. Absorbs `/flota/alertas` |
| Sin regreso / `FLOTA_SIN_REGRESO` | Overdue return while `ops_estado=EN_RUTA` | Alertas → Notifications | `dedupe_key=FLOTA:sin-regreso:{unidadId}` |
| Salud / Health Score | Calculated unit health (not editable) | Salud | Schema `salud`. Not `ACTIVA`/`INACTIVA`, not ops_estado |
| `HEALTH_BELOW_THRESHOLD` | Derived inbox alert from Salud | Salud → Notifications | Does not appear on Andon board; no WhatsApp |
| Corte / brief | Historical engineering slice (PR + issue template + `docs/design-system/`) | Process | Not an EWO unless a human migrates it |
| **Engineering Work Order** | Approved execution artifact for non-trivial work | Process | ID `EWO-001`…. Path `docs/engineering-work-orders/`. **Never abbreviated WO** |
| Spec UX | Screen spec before non-trivial UI (`docs/design/UX_SPEC_TEMPLATE.md`) | UI process | Complements functional SPEC/ADR; does not replace them |
| Visual only | UI-only cut; must not touch `api/src` | Process | |
| Fuera de v0 | Explicit non-goals (multi-almacén, GPS, …) | Product | README / PRODUCT.md |

## Ambiguous or conflicting terminology

1. **WO** vs **Engineering Work Order** vs **corte/brief** — see rules above. Product WO stays the wizard.
2. **Andon** vs **alertas** vs **stock bajo** vs **salud** — four different sources; inbox is the shared projection.
3. **En ruta** — Flota open `SALIDA` vs kernel `ops_estado=EN_RUTA` vs (parked) assignment `ops` on chofer. Do not collapse.
4. **ADR-009 / ADR-010** — architecture folder vs `docs/adr/` numbers differ; use the docs/adr index.
5. **Logística** — role, Nest module, and nav label; desk is `/flota`, not a schema `logistica`.
6. **Trabajos A–E** (visit close) vs **UX operacional cortes A–E** (copy/existencias program) — different documents; do not merge.

## Rules

- Prefer accepted business/UI Spanish terms over new English synonyms in copy.
- New accepted terms go here or on the relevant `domain/*/CONTEXT.md` card.
- Do not rename WO in the visit UI to “EWO” or “Engineering Work Order”.


## CHECK approved target vocabulary (not implemented)

[Contract](../docs/archive/contracts/CHK-001-contract.md), owner decisions 2026-10-01. MECANICO is a new explicit role, not a Supervisor rename. CHECK is a Visita subtype with four steps, not maintenance performed. PREVENTIVE canonical maps legacy PREDICTIVO (UI Preventivo); CORRECTIVE maps CORRECTIVO. COMPLETED is lifecycle, FIT/FIT_WITH_OBSERVATION/UNFIT result. Operational expiration is end of operational_date, invalidation append-only has a separate cause. REQUIRES_WORK itself selects Corrective creation at signed completion; PREPARED before close, not an OT already created. POLIZA_SEGURO is the only V1 documentary type. CHECK_COMPLETED never means VisitaCerrada. WO/EWO distinction unchanged.


Approved owner update2026-10-01: R01–R05 adoptadas en [Slice0 package](../docs/archive/engineering-work-orders/CHK-001-slice-0-review.md). Mapping facility por vehículo; MexicoCity día local; daily ACTIVA+Flota EN_PATIO/sinCHECKactivo; hard blockers aceite/refrigerante crítico/fuga severa/llanta severa-ponchadura/PSIcriticalconfig; claim/assign/invalidation en authorizedfacility; physical source Flota enum4 y divergence explícita; retorno overdue<=2hAttention/>2hCritical configurables. Sin decisiones owner pendientes ni código implementado; EWO015 Ready técnico, ejecución retenida.

## Tipos visibles de OT — aclaración2026-10-12

**Revisión** es el nombre visible del **CHECK operativo** (checklist/ABC(S) de la
unidad para la operación del chofer). **Preventivo** corresponde a PREVENTIVE
(legacy PREDICTIVO) y **Correctivo** a CORRECTIVE (legacy CORRECTIVO).
Una revisión concluida no representa mantenimiento realizado; su resultado de
aptitud es distinto de su estado. Los trabajos A–E de mantenimiento no convierten
una orden preventiva/correctiva en CHECK. Referencias: SPEC-CHK-001 §2.1,
contrato CHK-001 y ADR016; etiqueta Revisión solicitada por usuario en esta sesión.

## Apertura de mantenimiento — decisión2026-10-11 cliente

**Borrador** prepara una OT de mantenimiento; **Abierta** confirma que está lista
para trabajar mediante Abrir orden. No significa asignada, iniciada ni realizada.
**Cerrada** registra mantenimiento concluido. CHECK activo es revisión abierta,
con lifecycle/dictamen propios, sin paso de borrador de mantenimiento.
[ADR023](../docs/adr/023-maintenance-order-opening.md).
