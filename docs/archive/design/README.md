# UI/UX engineering system

Cómo se diseña e implementa UI en este repo. **No** es un rediseño del producto.

Los briefs visuales ya aceptados (Must / Don’t de un corte) siguen en [`docs/design-system/`](../design-system). Este directorio es el **sistema de ingeniería**: jerarquía, primitivas, anti-patrones, spec UX, screenshots y Visual QA.

## Antes de tocar `web/src`

1. [ADR-003](../../adr/003-shadcn-tailwind.md) — shadcn + Tailwind + tokens Team Mex.
2. Briefs del corte: [`docs/design-system/`](../design-system) y, si es Flota, [tablero viaje](../specs/fleet-tablero-viaje-v0.md).
3. [Contrato visual vigente de DESIGN_SYSTEM](DESIGN_SYSTEM.md#contrato-visual-vigente--lectura-obligatoria-para-agentes) y [VISUAL_DIRECTION](VISUAL_DIRECTION.md).
4. Este índice + la SPEC/UX aprobada de la pantalla. El [plan de evolución Stitch](../workspace/shaping/ui-team-mex-stitch-implementation-plan.md) contiene propuestas y etapas; no reemplaza las reglas aprobadas ni autoriza runtime.

No copies ADRs ni briefs aquí. Ábrelos.

Recomposición de mantenimiento con referencia Stitch: [SPEC canónica002](../specs/SPEC-UI-MANTENIMIENTO-002.md) + [UX concreta](../design-system/ux-mantenimiento-composicion-stitch-v1.md). Conservan el contrato visual; autorización y composiciones concretas de EWO052/053 registradas en esas fuentes, con aceptación visual humana separada. La primera pasada de estilo SPEC001/EWO051 no acredita este rediseño.

Inventario con el mismo contrato: [SPEC-UI-INVENTARIO-001](../specs/SPEC-UI-INVENTARIO-001.md) + [UX concreta](../design-system/ux-inventario-identidad-clara-v1.md), implementado localmente en EWO-054; navegación, reglas y editores existentes conservados.

## Flujo (pantalla nueva o cambio visual no trivial)

```text
Spec funcional (ADR / corte / Must del PR)
        ↓
Spec UX   UX_SPEC_TEMPLATE.md  (+ patrón y hermano a clonar)
        ↓
Dirección     Impeccable Operate: tarea, jerarquía, patrón y estados
        ↓
Primer pase   ui-implementer: construir con primitivas existentes
        ↓
Pulido        better-ui: revisar y corregir; prevalece el sistema local
        ↓
Screenshot    skill proof-ui
        ↓
Visual QA     ux-auditor (otro pase; fail inmediato si no clona el patrón)
        ↓
Correcciones  ui-implementer
        ↓
Aceptación    Hold SD / visual OK en el PR
```

Copy menor o un string: spec UX completa no es obligatoria. Sí lo es un corte que cambia layout, jerarquía, acciones o estados. Si el primer paint no se parece al hermano, se rehace **antes** de QA.

## Documentos

| Archivo | Uso |
|---------|-----|
| [VISUAL_DIRECTION.md](VISUAL_DIRECTION.md) | Dirección visual; referencias MaintainX/Stitch subordinadas a marca y contrato vigente |
| [APPLICATION_NAVIGATION.md](APPLICATION_NAVIGATION.md) | Estándar único de sidebar, catálogo y responsive |
| [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md) | Tokens y primitivas (fuente: `web/src/app/globals.css`) |
| [UX_PRINCIPLES.md](UX_PRINCIPLES.md) | Principios operacionales |
| [OPERATE_CRAFT.md](OPERATE_CRAFT.md) | Task UI: estados de control, overlays, motion; **no** instalar skills de landing |
| [VISUAL_HIERARCHY.md](VISUAL_HIERARCHY.md) | P0–P3 y presupuesto de complejidad |
| [UI_ANTI_PATTERNS.md](UI_ANTI_PATTERNS.md) | Lo que no hay que generar |
| [PAGE_PATTERNS.md](PAGE_PATTERNS.md) | Recetas de pantalla existentes |
| [UX_SPEC_TEMPLATE.md](UX_SPEC_TEMPLATE.md) | Plantilla antes de implementar |
| [VISUAL_QA.md](VISUAL_QA.md) | Cómo criticar lo renderizado |
| [SCREENSHOT_WORKFLOW.md](SCREENSHOT_WORKFLOW.md) | Captura (sin Playwright en el overlay) |

## Roles de agente

| Rol | Dónde | Hace | No hace |
|-----|--------|------|---------|
| UI Implementer | skill [`ui-implementer`](../../../.cursor/skills/ui-implementer/SKILL.md) | Implementa la spec UX con primitivas existentes; captura screenshots | Auto-aprobar el look |
| Visual QA Reviewer | subagente [`ux-auditor`](../../../.cursor/agents/ux-auditor.md) | Lee shots + briefs; 3–5 hallazgos de mayor impacto | Editar `web/src` / `api/src` en el primer pase |

Un mismo razonamiento no implementa y aprueba.

## Qué no es este sistema

- No sustituye ADR-003 ni los Must/Don’t de un corte.
- No introduce otro framework de UI ni skills always-on de landing ([OPERATE_CRAFT.md](OPERATE_CRAFT.md) §4).
- No pide rediseñar pantallas existentes en el mismo PR que las toca por lógica.
- “WO” = wizard de visita. El artefacto de ingeniería **histórico** es el brief / spec UX / PR, no una carpeta `work-orders/`. Ejecución no trivial nueva: **Engineering Work Order** `EWO-xxx` en [`docs/engineering-work-orders/`](../engineering-work-orders) (nunca acrónimo WO).

Generación estándar de UI de tarea: [Impeccable Operate](EXTERNAL_SKILLS.md#impeccable-operate--estándar-antes-de-generar-ui). Gate estándar de pulido: [better-ui](EXTERNAL_SKILLS.md#better-ui--gate-estándar-de-pulido). Skills externas opcionales: [UX Heuristics, Refactoring UI y Taste](EXTERNAL_SKILLS.md). Consultar alcance y restricciones antes de usarlas.
