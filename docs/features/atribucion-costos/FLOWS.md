# Atribución de costos — flows

Tasks of the [shape](SHAPE.md), step by step. Written with the
[team-mex-ux](../../../.agents/skills/team-mex-ux/SKILL.md) skill against the screens built
in slice 2a (servicios externos). Refacción lines come in slice 2b. What we know about
the people: [USERS](../../../context/USERS.md).

## Registrar un servicio externo

- **Rol / dispositivo**: Supervisor, teléfono.
- **Disparador**: un proveedor hizo un trabajo para una orden (o entregó su cotización
  o factura).
- **Éxito**: la línea queda en la orden, con monto conocido o "Pendiente", y suma en
  los totales de la unidad.
- **Pasos**:
  1. Abre la orden → **Agregar servicio externo**.
  2. Servicio (concepto), Proveedor (opcional), Sistema ("El de la orden" o otro).
  3. Monto sin IVA e IVA; deja vacío lo que no sabe.
  4. Fecha del costo (cuando terminó el trabajo).
  5. **Agregar** → la línea aparece con su total o con "Pendiente".
- **Qué puede fallar**:
  - No tiene la factura: deja montos vacíos; la línea va a **Costos pendientes**.
  - Monto equivocado: **Corregir** con motivo; queda en el historial.
  - Servicio en la orden equivocada: **Anular** con motivo y registrarlo en la correcta.
  - Otra persona corrigió la línea al mismo tiempo: el sistema lo rechaza y pide
    recargar. _(Comprobar que el mensaje lo diga en sus palabras.)_
- **Supuestos**: la factura llega días después del trabajo (sin confirmar).

## Completar costos pendientes

- **Rol / dispositivo**: Supervisor, teléfono o escritorio.
- **Disparador**: llega la factura o el monto confirmado.
- **Éxito**: la línea deja de estar pendiente y el total de la unidad ya la cuenta.
- **Pasos**:
  1. Órdenes → **Costos pendientes** → abre la línea (lleva a su orden).
  2. **Corregir** → captura monto e IVA → motivo → **Guardar corrección**.
- **Qué puede fallar**:
  - No reconoce la línea: la lista muestra concepto, orden, unidad, sistema y proveedor,
    y dice qué falta (monto o IVA).
- **Supuestos**: el Supervisor revisa pendientes por su cuenta; nada le avisa
  (sin confirmar).

## Pruebas

Ninguna todavía.
