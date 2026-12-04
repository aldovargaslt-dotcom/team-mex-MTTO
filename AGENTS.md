# AGENTS

Team Mex MTTO: a maintenance module that tells, for every **Unidad**, what work was
done and how much time and money it cost. Product reset 2026-12-03.

## Read first

| Need | Where |
|---|---|
| What we are building, roles, delivery order, frozen modules | [docs/PRODUCT.md](docs/PRODUCT.md) |
| One feature | `docs/features/<feature>/SHAPE.md` ([index](docs/features/README.md)) |
| Vocabulary (Spanish domain terms) | [context/GLOSSARY.md](context/GLOSSARY.md) |
| Decisions | [docs/adr/](docs/adr/README.md); core schema: [ADR-031](docs/adr/031-relational-core-schema.md) |
| UI / design system (Figma → tokens → code) | [docs/DESIGN.md](docs/DESIGN.md) |
| Tasks and flows per role, usability tests | skill [team-mex-ux](.agents/skills/team-mex-ux/SKILL.md); what we know about users: [context/USERS.md](context/USERS.md) |
| Plan or review a screen or component | skill [team-mex-ui](.agents/skills/team-mex-ui/SKILL.md); reviewer subagent `ui-reviewer` |
| As-is architecture | [context/ARCHITECTURE.md](context/ARCHITECTURE.md) |
| Run, seed, deploy | [README.md](README.md), [DEPLOY.md](DEPLOY.md) |
| History (old PRDs, SPECs, EWOs, evidence, briefs) | [docs/archive/](docs/archive/README.md): history, **not rules** |

## How we work

1. **Shape first.** A change to a feature starts by updating its `SHAPE.md` (one page).
   If the change contradicts a shape or the glossary, ask the owner; don't decide silently.
2. **ADR only** for hard-to-reverse, surprising decisions that involved a real trade-off.
3. **Engineering Work Order** (`docs/engineering-work-orders/`, from EWO-070) only for
   schema, migrations, auth, permissions or production data. Keep it short; record
   commands run and PASS / FAIL / SKIPPED. UI-only changes need no EWO.
4. Code must be easy to change: small modules per feature, no business rules hidden in
   UI, typed database columns, tests for rules and report views.
5. Never push to `main` or deploy without the owner asking.

## Frozen modules

Andon (and its notify dual-stack), Salud, Flota / Logística, alert catalog, CHECK and
daily check, ABC / utilization. Their code stays on `main`; don't extend, refactor or
"fix" them. Touch them only when retiring them or when core migration requires it.

## Naming

- **Orden** is a maintenance work order in the product. **EWO** is an engineering
  execution document. Never call an EWO a "WO".
- UI copy is Spanish and uses glossary terms. Code identifiers follow the existing style
  of the module.

## Verification

- API: `cd api && npm test && npm run test:e2e` (or [script/verify.sh](script/verify.sh)).
  Don't run `lint --fix` in `api`.
- Web: `cd web && npm run lint && npm run build`.
- UI (slice 0 onward): `ui-reviewer` subagent review; every FAIL fixed or waived by the owner.
- Local environment in one command: [script/dev-local.sh](script/dev-local.sh).
- CI: [.github/workflows/verify.yml](.github/workflows/verify.yml); doc links:
  `python3 -I script/check-doc-links.py`.
