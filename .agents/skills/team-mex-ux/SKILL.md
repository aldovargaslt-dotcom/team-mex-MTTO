---
name: team-mex-ux
description: Team Mex user experience: tasks and flows per role. Use when a feature shape adds or changes a task, before planning its screens; when walking through a built flow; or when preparing a usability test or interview with a Supervisor or Admin.
---

# Team Mex UX

`team-mex-ui` judges a screen. This skill judges the **work**: what a Supervisor or Admin
is trying to get done, in what order, under what conditions, across which screens. It
runs before `team-mex-ui` Plan, which starts from the flows written here.

Sources:

- [context/USERS.md](../../../context/USERS.md): what we know about the people and their
  conditions. Only owner-confirmed lines are facts; everything else in a flow is an
  **assumption** and is labeled so.
- The feature's `docs/features/<feature>/SHAPE.md`: the shape wins. A flow that
  contradicts the shape or the [glossary](../../../context/GLOSSARY.md) is a question for
  the owner, never a silent change.

Three modes: **Flows**, **Walkthrough**, **Test**.

## Flows

Required when a shape adds or changes a task (a new field on an existing form is not a
new task).

1. Read the shape, `USERS.md` and, if built, the current screens.
2. List the role's **top tasks**: the jobs that bring them to the app. Add each to the
   shape's **Tasks** section as one line: task, role, success condition.
3. Write each task as a flow in `docs/features/<feature>/FLOWS.md` (format below).
4. Done when every task in the shape has a flow, every flow has its failure paths, and
   every assumption is labeled.

### Flow format

```markdown
## <Task, verb first>

- **Rol / dispositivo**: Supervisor, teléfono
- **Disparador**: what happens in the real world that starts it
- **Éxito**: the observable end state
- **Pasos**: numbered, one screen or decision per step, with the exact button names
- **Qué puede fallar**: for each, what the person sees and how they recover
- **Supuestos**: each linked to a USERS.md line, or marked "sin confirmar"
```

No numeric targets (taps, seconds) until a real test gives a baseline.

**Failure paths** every flow considers: no signal or a save error mid-task; leaving
halfway and coming back; the wrong Unidad or orden picked; a value not known yet (it
becomes pending, the task still finishes); a second person changing the same record; the
role lacking the permission.

## Walkthrough

Run by `ui-reviewer` on a built flow, as the flow's role at the role's device width.

1. Start from `/`, as that role, and perform each step of each flow by clicking.
2. At every step, ask: does the person know **where they are**, **what to do next**, and
   **what just happened**? Is the next action named in their words?
3. Trigger each failure path the app can reproduce (cancel halfway, leave a value empty,
   reload mid-task).
4. Output per flow: step · PASS / FAIL · what the person would see (screenshot name).
   Done when every step and failure path has a verdict.

Criteria at each step:
- The task can finish with unknowns: an empty amount becomes "Pendiente", and the
  pending list brings the person back to it.
- Work survives interruption: a half-done task is visible from where they start next
  time, or the form says what will be lost before it is.
- Every irreversible or audited action (cerrar, cancelar, anular) confirms with its own
  name and records the motivo when the shape asks for one.
- The same action keeps one name from button to confirmation to bitácora.
- No dead ends: every screen offers a way forward or back to the task's start.

For finer usability points: [ux-heuristics](../../../.agents/skills/ux-heuristics/SKILL.md).

## Test

A usability test with a real Supervisor or Admin. The agent prepares it; the owner runs
it. The agent never writes findings it did not receive from the owner.

1. Pick 3–5 flows from `FLOWS.md`. Write each as a scenario in the person's words, with
   the real trigger ("Llegó la unidad 214 con ruido en frenos…"), never naming buttons.
2. Script for about 15 minutes, on the person's own phone (Supervisor) or desk (Admin):
   one-line intro, the scenarios, and after each: "¿Qué esperaba que pasara?". The owner
   watches and stays quiet while they try.
3. The owner reports what happened. Record it in `FLOWS.md` under **Pruebas**: date, who
   (role, not name), per scenario completed / helped / failed and what tripped them,
   and the changes it led to. Confirmed facts about the person or their setting go to
   `USERS.md`.

On request, the same approach gives an **interview guide**: open questions about how the
work happens today (paper, WhatsApp, memory), what they skip, what they need from the
record. Findings go to `USERS.md` once the owner confirms them.
