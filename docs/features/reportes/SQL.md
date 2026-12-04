# Reportes en SQL

The database answers the maintenance questions on its own, without the app
([ADR-031](../../adr/031-relational-core-schema.md)). Open Postgres with any SQL client
(read-only user recommended) and query the views of schema `mtto`. Every table, view and
column has a Spanish comment: `\d+ mtto.v_costo_linea` in `psql`, or the comments panel
of your client. The app's Reportes page reads these same views.

## Rules to keep in mind

- Money is **integer cents MXN**: divide by 100. Compare with **neto** (without IVA);
  IVA and total are apart.
- A pending amount is `NULL`, **never 0**. Aggregate views sum only known amounts and
  count the pending lines in `lineas_monto_pendiente`. If that is above zero, the real
  cost is higher than the known one.
- Cancelled órdenes and annulled cost lines are already excluded.
- Months are the first day of the month (`2026-12-01`). Every view has `sucursal_id`.

## Views

| View | Answers | Grain |
|---|---|---|
| `mtto.v_costo_linea` | Every cost line with its unidad, orden, effective sistema and month. Base of the cost views. | one row per cost line |
| `mtto.v_costo_unidad_mes` | Cost per unidad per month. | unidad × month |
| `mtto.v_costo_sistema_mes` | Cost per sistema per month. | sistema × month × sucursal |
| `mtto.v_costo_tipo_orden_mes` | Preventivo vs correctivo per month. | tipo × month × sucursal |
| `mtto.v_costos_pendientes` | Lines with amount or IVA still unknown. | one row per pending line |
| `mtto.v_orden_duracion` | Órdenes with their Duración de orden (open ones count until now). | one row per orden |
| `mtto.v_tiempo_fuera_servicio_unidad_mes` | Hours out of service per unidad per month; overlapping órdenes count once. | unidad × month |
| `mtto.v_existencias` | Stock, value and weighted average cost of each refacción. | one row per refacción |
| `mtto.v_entradas_pendientes` | Inventory entries whose cost is still unknown. | one row per entry |

## Examples

Cost per unit in 2026, known amount and how many lines are still pending:

```sql
SELECT numero_interno,
       sum(neto_conocido_centavos) / 100.0 AS neto_mxn,
       sum(lineas_monto_pendiente)        AS lineas_pendientes
FROM mtto.v_costo_unidad_mes
WHERE mes BETWEEN '2026-01-01' AND '2026-12-01'
GROUP BY numero_interno
ORDER BY neto_mxn DESC;
```

Which sistema costs the most this year, preventivo and correctivo apart:

```sql
SELECT sistema, tipo_orden, sum(neto_centavos) / 100.0 AS neto_mxn,
       count(*) FILTER (WHERE monto_pendiente) AS pendientes
FROM mtto.v_costo_linea
WHERE mes >= '2026-01-01'
GROUP BY sistema, tipo_orden
ORDER BY neto_mxn DESC NULLS LAST;
```

Average duration of correctivo órdenes closed per unit:

```sql
SELECT numero_interno, count(*) AS ordenes, round(avg(duracion_horas), 1) AS horas_promedio
FROM mtto.v_orden_duracion
WHERE tipo_orden = 'CORRECTIVO' AND NOT en_curso
GROUP BY numero_interno;
```

Hours out of service per unit and month:

```sql
SELECT mes, numero_interno, horas_fuera_servicio
FROM mtto.v_tiempo_fuera_servicio_unidad_mes
ORDER BY mes, numero_interno;
```

Inventory value and low stock:

```sql
SELECT nombre, cantidad, costo_promedio_centavos / 100.0 AS costo_promedio_mxn,
       valor_centavos / 100.0 AS valor_mxn, bajo_minimo
FROM mtto.v_existencias
WHERE activo
ORDER BY bajo_minimo DESC, nombre;
```
