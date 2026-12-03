# Team Mex MTTO — Design system

Owner decision, 2026-12-03. **Figma is the source of truth**; code mirrors it. This
replaces the previous design-system documents, which are now in
[the archive](archive/README.md). Until slice 0 lands, the current UI stays as it is:
no new visual work on it.

## Pipeline

```
Figma (source of truth)                       Code (mirror)
Variables: color, space, radius, type   ──►  web/src/styles/tokens.css (@theme), generated
Components from a shadcn/ui kit         ──►  web/src/components/ui/* (shadcn), same names/variants
Screens (Expediente, Orden, …)          ──►  pages built from the frame
```

1. **Kit.** Start from a shadcn/ui Figma kit, so every Figma component has a code twin
   (the app already uses shadcn + Radix + Tailwind v4, [ADR-003](adr/003-shadcn-tailwind.md)).
   Personalize it for Team Mex: color, type, radius, logo.
2. **Tokens, one way.** Figma Variables are exported as JSON (Figma variables export or
   the Tokens Studio plugin) to `design/tokens.json` in the repo. A script generates
   `tokens.css`. Nobody hand-edits token values in code. The generated file replaces
   the custom properties that piled up in `web/src/app/globals.css`.
3. **Screens.** Design the screen in Figma and hand over the frame link. With the Figma
   Dev Mode MCP server (paid seat) Claude reads layout, variables and components
   directly; on the free plan, use screenshots plus exported tokens.
4. **Code Connect** (later, optional) links Figma components to their code files.

## Token contract

Names are semantic, never literal colors. The generator must emit at least:

| Group | Tokens |
|---|---|
| Surface | `background`, `surface`, `surface-muted`, `border` |
| Text | `foreground`, `muted-foreground` |
| Brand | `primary`, `primary-foreground` (Team Mex brand) |
| State | `success`, `warning`, `danger`, `info` (+ `-foreground`) |
| Maintenance type | `preventivo` = `#2F5BB8`, `correctivo` = `#C45D23` (kept from the previous system) |
| Scale | `space-*`, `radius-*`, `text-*` (size + line height), `font-sans`, `font-mono` |

The existing literal-color guard (`script/check-token-usage.sh`) stays: components use
tokens only.

## Slice 0 components

Only what the Expediente and Órdenes need first:

1. Sidebar (desktop) / bottom bar (phone), one shell for every route
2. List with search and filters (units, órdenes)
3. Record page (header, key facts, tabs)
4. Form (fields, validation, primary/secondary action)
5. Cost line (concept, sistema, amounts, pending state)
6. Status badge (orden state, preventivo/correctivo)
7. Empty / loading / error states
8. Money and duration formatting (MXN, hours)

## Principles

- Operation first: the current state and the next action are obvious.
- Spanish UI copy using [glossary](../context/GLOSSARY.md) terms.
- Phone-first for capture (Supervisor in the shop), desktop-first for reports (Admin).
- Unknown is shown as unknown: a pending cost is never displayed as $0.
