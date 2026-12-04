# Órdenes — flows

Tasks of the [shape](SHAPE.md), step by step. Written with the
[team-mex-ux](../../../.agents/skills/team-mex-ux/SKILL.md) skill against the screens built
in slice 2a. What we know about the people: [USERS](../../../context/USERS.md).

## Abrir una orden

- **Rol / dispositivo**: Supervisor, teléfono.
- **Disparador**: una unidad llega al taller o se detiene para mantenimiento.
- **Éxito**: la orden queda abierta, ligada a la unidad, y la unidad cuenta como fuera de
  servicio desde ese momento (salvo "No detiene la unidad").
- **Pasos**:
  1. Órdenes → **Nueva orden** (o desde el Expediente de la unidad: la unidad llega ya
     elegida).
  2. Elige Unidad, tipo (Preventivo / Correctivo) y Sistema; opcional: trabajo a
     realizar y Km al abrir.
  3. Marca "No detiene la unidad" si la unidad sigue operando.
  4. **Abrir orden** → página de la orden, estado abierta.
- **Qué puede fallar**:
  - Sin señal o error al guardar: el formulario conserva lo capturado y muestra el
    error; reintenta. _(Comprobar en walkthrough.)_
  - Unidad equivocada: la corrige con **Corregir** (queda en la bitácora) o cancela la
    orden con motivo.
  - No sabe el Sistema todavía: elige "Sin desglose".
  - Unidad dada de baja: no se puede abrir; solo registrar una retroactiva.
- **Supuestos**: el Supervisor abre la orden en el momento, en el taller, desde su
  teléfono (sin confirmar).

## Registrar trabajo ya hecho (orden retroactiva)

- **Rol / dispositivo**: Supervisor o Admin, teléfono o escritorio.
- **Disparador**: el trabajo se hizo fuera de la app (taller externo, o antes de usarla).
- **Éxito**: la orden queda cerrada con sus fechas reales y entra a los reportes del
  mes en que abrió.
- **Pasos**:
  1. **Nueva orden** → marca "El trabajo ya terminó (orden retroactiva)".
  2. Unidad, tipo, Sistema, Apertura y Cierre reales.
  3. **Registrar orden cerrada** → página de la orden; agrega sus costos (ver
     [Atribución de costos](../atribucion-costos/FLOWS.md)).
- **Qué puede fallar**:
  - No conoce las fechas exactas: _(sin regla en el shape; pregunta abierta)_.
  - Cierre anterior a Apertura: el formulario lo rechaza y dice por qué.
- **Supuestos**: habrá captura retroactiva al arrancar el piloto (sin confirmar).

## Cerrar una orden

- **Rol / dispositivo**: Supervisor, teléfono.
- **Disparador**: el trabajo terminó y la unidad vuelve a operar.
- **Éxito**: la orden queda cerrada, con Duración de orden calculada, y la unidad deja
  de contar como fuera de servicio.
- **Pasos**:
  1. Abre la orden (Órdenes, filtro "Abiertas", o el Expediente).
  2. Revisa los costos; los que no conoce quedan "Pendiente".
  3. **Cerrar orden** → confirma → estado cerrada.
- **Qué puede fallar**:
  - Cerró antes de tiempo o a la hora equivocada: **Corregir** las fechas, con motivo.
  - Faltan montos: cierra igual; quedan en **Costos pendientes**.
- **Supuestos**: el Supervisor cierra en el momento en que la unidad sale (sin
  confirmar); si cierra después, la Duración de orden queda inflada.

## Cancelar una orden

- **Rol / dispositivo**: Supervisor o Admin.
- **Disparador**: la orden se abrió por error o el trabajo no se hará.
- **Éxito**: la orden y sus costos dejan de contar en los reportes; el motivo queda en
  la bitácora.
- **Pasos**: orden → **Cancelar orden** → motivo → **Confirmar cancelación**.
- **Qué puede fallar**: cancelar la orden equivocada no se puede deshacer; la
  confirmación lo dice.

## Pruebas

Ninguna todavía.
