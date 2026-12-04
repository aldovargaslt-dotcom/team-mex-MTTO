# Users

What we know about the people who use Team Mex MTTO and the conditions they work in.
Flows ([team-mex-ux](../.agents/skills/team-mex-ux/SKILL.md)) cite this file or label
their assumption "sin confirmar".

- **Confirmado** lines are owner decisions in current docs.
- **Por confirmar** lines are leads from earlier documents. Treat them as assumptions
  until the owner confirms them; then move them up and drop the mark.
- **Desconocido** lists what nobody has written down. Good first interview questions.

Seeded 2026-12-04 from the repo; no user has been observed or interviewed yet.

## Confirmado

- Pilot: Monterrey (sucursal Nuevo León), 14 units in production, **no daily users
  yet**. ([PRODUCT](../docs/PRODUCT.md))
- Roles: Supervisor opens and closes órdenes, attributes costs, reads the Expediente.
  Admin does the same plus catalogs and reports. Mecánico does not use the app yet.
  ([PRODUCT](../docs/PRODUCT.md))
- The Supervisor de mecánica captures external services. ([GLOSSARY](GLOSSARY.md))
- Some work happens outside the app (outside shops) and is entered later as a
  retroactive orden. ([Órdenes](../docs/features/ordenes/SHAPE.md))
- Amounts or IVA are often unknown at capture and completed later. External invoices can
  include parts, and sometimes Team Mex supplies the parts to the outside shop.
  ([Atribución de costos](../docs/features/atribucion-costos/SHAPE.md), GLOSSARY)
- Km is known at opening only sometimes. ([Órdenes](../docs/features/ordenes/SHAPE.md))
- The team reviews maintenance weekly, with a monthly trend, and interprets causes
  itself (route, load, road). ([GLOSSARY](GLOSSARY.md))

## Por confirmar

- The Supervisor captures on a phone, on the shop floor, one-handed and in a hurry; the
  Admin works at a desktop. (design principle in [DESIGN](../docs/DESIGN.md) and an
  archived UX principle; never observed)
- Team Mex is a shop plus a yard; there may be a shared tablet in the yard (frozen Flota
  spec mentions drivers signing on one).
- Whether "Supervisor" in the app is the same job as "supervisor de mantenimiento" /
  "jefe de taller" in the company. (archived UX audit flagged it as open)
- UI copy should be shop Spanish, without system jargon or English. The current UI uses
  **usted** ("Deje vacío lo que aún no sabe"); not decided by the owner.
- The Supervisor opens an orden when the unit arrives and closes it when it leaves (if
  later, Duración de orden is inflated). (assumption in the Órdenes flows)
- Invoices arrive days after the work. (assumption in the Atribución flows)

## Desconocido

- Phone models, screen sizes, whether phones are personal or company-issued.
- Signal and Wi-Fi in the shop and yard.
- Gloves, dirty hands, light, noise, interruptions while capturing.
- How comfortable each person is with apps; reading and typing on a phone.
- How work and costs are recorded today (paper, WhatsApp, Excel, memory) and who keeps it.
- How many Supervisors and Admins per sucursal; shifts.
- Who receives invoices and how they reach the Supervisor.
