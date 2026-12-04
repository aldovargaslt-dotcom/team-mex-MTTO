---
name: team-mex-ui
description: Team Mex design criteria for web/src UI. Use when planning a new screen or component, building one from a Figma frame, or reviewing UI before calling it done.
---

# Team Mex UI

Team Mex MTTO is an operations tool: a Supervisor captures work on a phone in the shop,
an Admin reads costs and times on a desktop. The visual identity is already decided in
Figma; this skill is the **judgment** for applying it. Values live in their sources, never
here:

- [docs/DESIGN.md](../../../docs/DESIGN.md): token values, brand rules, slice 0 component
  list, principles. Figma is upstream of it.
- [design/tokens.json](../../../design/tokens.json) → `web/src/styles/tokens.css` (generated).
- `web/src/components/ui/*`: the shadcn twins of the Figma kit components.
- [context/GLOSSARY.md](../../../context/GLOSSARY.md) and the feature's
  `docs/features/<feature>/SHAPE.md`: vocabulary and what the screen is for.

**Scope**: slice 0 onward (screens and components rebuilt from Figma). Legacy screens and
frozen modules (see [PRODUCT](../../../docs/PRODUCT.md#frozen)) are out of scope: report
them to the owner instead of restyling them.

Two modes. **Plan** before writing UI code; **Review** before calling UI work done
(normally run by the `ui-reviewer` subagent, so the reviewer is never the author).

## Plan

1. Read the feature `SHAPE.md` and its `FLOWS.md` (written with `team-mex-ux`; if the
   task is new or changed and has no flow, write it first). The flow sets the role, the
   device and the steps this screen serves.
2. If the owner gave a Figma frame, read it (Figma connector, or screenshots + exported
   tokens) and map it to code. Otherwise draft the plan below and **wait for the owner's
   OK before building**.
3. The plan states:
   - **Job**: the one question this screen answers and the next action it offers.
   - **Wireframe**: ASCII, phone (390) and desktop (1440) if both apply.
   - **Component map**: each region → a `components/ui` twin or slice 0 component. A
     component outside that list is flagged as new; it is designed in Figma first.
   - **Token map**: which semantic token each colored or emphasized element uses.
   - **Copy**: every visible string, in Spanish (see Copy).
   - **States**: loading, empty, error, pending/unknown values.
   - **Bends**: any criterion below the plan does not meet, and why.
4. Done when every region has a component and token, every string is written, and the
   owner approved (or the plan matches the given frame).

## Review

1. Run the web app (`bash script/dev-local.sh`, Postgres up) and take Playwright
   screenshots at 390px and 1440px, of every state the plan names (reach states by
   clicking, from `/`). Keep them in a scratch folder; attach to the PR if there is one,
   never commit them.
2. Run `bash script/check-token-usage.sh`.
3. Apply **every** criterion below to the code and the screenshots. Output a table:
   criterion · PASS / FAIL / N/A · evidence (`file:line` or screenshot name). Then the
   3–5 FAILs that matter most, each with the fix.
4. Done when every criterion has a verdict. UI work is done only when every FAIL is fixed
   or the owner waived it by name. The owner gives the final visual approval.

## Criteria

### Operation first
- In five seconds the screen tells **what this is** (Unidad, Orden…) and **what comes next**.
- One primary action per view: the navy `primary` button. Others are secondary or outline.
- Current state is visible without opening anything: orden state and maintenance type as
  status badges.

### Tokens
- Semantic tokens only; `check-token-usage.sh` passes.
- `brand-accent` orange marks the brand: logo, active-nav marker, header detail. Actions,
  badges and text use `primary` or a state token.
- `preventivo` / `correctivo` mean maintenance type, and nothing else. `info` is the navy
  tint, distinct from Preventivo blue.
- `success` / `warning` / `danger` carry state; each appears with a word, never color alone.
- Charts go through `ChartContainer` with `preventivo` / `correctivo` or `chart-1…5`.
- Shape: radius 8 on controls, 12 on cards; cards separate by a 1px `border` edge.
- Type: Plus Jakarta Sans for headings, Inter for everything else. Every number (MXN,
  hours, km, quantities, table dates) is `tabular-nums`, right-aligned in table columns.

### Structure carries meaning
- Every border, card, divider and label encodes something. A card holds one record or one
  section with its own purpose; hierarchy comes first from size, weight and position.
- Lists of records are tables (desktop) or stacked rows (phone), each row reaching its record.
- Numbering appears only on real sequences (steps, timeline).
- Prefer the plain, operational treatment over the template one:
  - labels and headings in sentence case, without a small label stacked above each heading;
  - metadata laid out in columns or rows, not joined with `·`;
  - button text is the action alone, no trailing `→`;
  - headings set in one weight and color, no single highlighted word;
  - Inter for small data labels; `font-mono` only for codes read character by character
    (VIN, folio);
  - flat surfaces: no gradient washes, no shadow under every card.

### Truthful data
- Unknown is shown as unknown ("Pendiente", "Sin información"): a pending cost never shows
  as $0, a missing time never as 0 h.
- Money is MXN, time is hours, both through the shared formatters (slice 0 item 8). "Sin desglose" is
  shown as such, not hidden.

### Device
- Phone (Supervisor capture): one column, targets ≥44px, the primary action within thumb
  reach, bottom bar navigation.
- Desktop (Admin reports): sidebar shell; dense, left-aligned tables with search and
  filters; prose stays under 80 characters per line.

### Copy
- Spanish, glossary terms, never the glossary's _Avoid_ words (Unidad, not activo or
  camión; Tiempo fuera de servicio, not downtime).
- Name things as the Supervisor or Admin knows them, never by table or endpoint.
- A button names its action ("Cerrar orden"); the confirmation reuses it ("Orden
  cerrada"). One action keeps one name through the whole flow.
- Errors say what happened and how to fix it, plainly, without apology.
- An empty state names what is missing and offers the action that fills it.
- Sentence case, plain verbs, the same register as the surrounding screens.

### Quality floor
- Text pairs meet WCAG AA 4.5:1; inputs use `border-input` (≥3:1).
- Every control is reachable by keyboard with a visible focus ring.
- Motion answers a person's action (open, expand, confirm), 150–250 ms, and respects
  `prefers-reduced-motion`.
- Every data view has its loading, empty and error state.

### Supporting checklists
For finer points of surfaces, icons and motion:
[better-ui](../../../.agents/skills/better-ui/SKILL.md). Where it disagrees with DESIGN.md,
DESIGN.md wins. Usability across screens belongs to `team-mex-ux`.
