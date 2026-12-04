# Team Mex MTTO — Design system

Owner decision, 2026-12-03. **Figma is the source of truth**; code mirrors it. This
replaces the previous design-system documents, which are now in
[the archive](archive/README.md). Until slice 0 lands, the current UI stays as it is:
no new visual work on it.

## Source file

Figma: [Team Mex kit (shadcncraft free starter, copy)](https://www.figma.com/design/qHLgTO9pouc17FEfegv4fe/). Tokens live in the **Mode** collection (Light) and the **Style** collection (default mode *Nova*: fonts, radius). Brand layer v1 was entered and checked on 2026-12-03.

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
2. **Tokens, one way.** Figma Variables are exported to `design/tokens.json` in the repo.
   `script/build-tokens.mjs` generates `web/src/styles/tokens.css`. Nobody hand-edits token values in code. The generated file replaces
   the custom properties that piled up in `web/src/app/globals.css`.
3. **Screens.** Design the screen in Figma and hand over the frame link. With the Figma
   Dev Mode MCP server (paid seat) Claude reads layout, variables and components
   directly; on the free plan, use screenshots plus exported tokens.
   **Updating tokens:** change the Variable in Figma → ask Claude (with the Figma connector)
   to re-export `design/tokens.json`, or edit it to match → run
   `node script/build-tokens.mjs`. CI fails if `tokens.css` is stale.
   Transitional: `web/src/styles/legacy-aliases.css` maps the older variable names that
   feature CSS still uses onto the tokens (var()/color-mix only); shrink it as screens are
   rebuilt. Figma's `muted` is emitted as `--muted-bg` because `--muted` is still a text
   color in feature CSS.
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

### Brand layer v1 — values (owner, 2026-12-03)

Navy and orange come from the Team Mex website. The orange is checked against the
logo (sampled from a PNG of it, 2026-12-03: orange `#E46825`, navy `#100F2F`). Text-on-color
pairs meet WCAG AA (4.5:1); input borders meet 3:1.

**Vector logo** (owner, 2026-12-04): source PDF and two SVG variants (Mensajería y
Paquetería, Carga General) in [`design/brand/`](../design/brand/). Its fills are orange
`#FF6600` and pure blue `#0000FF`. Owner decision, 2026-12-04: `brand-accent` follows the
vector orange `#FF6600`; `primary` stays navy `#100F2F` (pure blue is too loud on screen and
too close to Preventivo).

| Token | Value | Use |
|---|---|---|
| `primary` / `primary-foreground` | `#100F2F` (logo navy) / `#FFFFFF` | Primary buttons, headings, shell, logo wordmark (18.6:1). Hover and tints derive from this hue |
| `brand-accent` | `#FF6600` (vector logo) | Brand only: logo, active-nav marker, header detail. **Never** buttons, badges or text |
| `brand-accent-strong` | `#C2410C` | Orange when text sits on it (5.2:1), only if ever needed |
| `background` / `surface` | `#F8F9FA` / `#FFFFFF` | Page / cards |
| `border` | `#E2E8F0` | Card and divider edges (decorative) |
| `border-input` | `#94A3B8` | Inputs, selects, checkboxes (≥3:1) |
| `success` | `#047857` | Text, badges and fills with white text (5.5:1) |
| `warning` | `#B45309` | Pending / attention |
| `danger` | `#B91C1C` | Errors, destructive actions |
| `info` | navy tint of `primary` (e.g. `#ECECF3` fill, `#100F2F` text) | Neutral information; never Preventivo blue |
| `preventivo` / `correctivo` | `#2F5BB8` / `#C45D23` | Maintenance type only; orange accent never sits next to them as an action |

Typography: **Plus Jakarta Sans** for headings, **Inter** for body and UI, both
self-hosted with `next/font` (they replace Roboto). Every number (MXN, hours, km,
quantities, dates in tables) uses `font-variant-numeric: tabular-nums`.

Shape: radius 8px on buttons and inputs, 12px on cards; cards use a 1px `border`
edge instead of heavy shadows.

Charts use shadcn's `ChartContainer` (`web/src/components/ui/chart.tsx`) over Recharts. Series
colors come from tokens: `preventivo` / `correctivo` for maintenance type, `chart-1…5` (Figma
`chart/*`: navy `#100F2F`, `#3A3970`, slate `#475569`, `#7C88A6`, `#A3ACBF`) for everything else; they
avoid Preventivo blue and the brand orange. Never pass hex values to a chart.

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

How to apply them, and the review checklist: the
[team-mex-ui](../.agents/skills/team-mex-ui/SKILL.md) skill.


- Operation first: the current state and the next action are obvious.
- Spanish UI copy using [glossary](../context/GLOSSARY.md) terms.
- Phone-first for capture (Supervisor in the shop), desktop-first for reports (Admin).
- Unknown is shown as unknown: a pending cost is never displayed as $0.
