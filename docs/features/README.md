# Feature shapes

One folder per feature, one `SHAPE.md` of at most a page. A shape is the source of
truth for its feature: change the shape first, then the code. Product overview:
[PRODUCT](../PRODUCT.md).

Sections, always in this order: **Problem · Who · Tasks · Rules · Data · Screens · Out
of scope · Open questions**. **Tasks** has one line per top task (task, role, success
condition); its step-by-step flows live in a sibling `FLOWS.md`, written with the
[team-mex-ux](../../.agents/skills/team-mex-ux/SKILL.md) skill. Existing shapes add Tasks
when next touched. Data names refer to the core schema of
[ADR-031](../adr/031-relational-core-schema.md); exact columns are designed in the slice
that builds them.
