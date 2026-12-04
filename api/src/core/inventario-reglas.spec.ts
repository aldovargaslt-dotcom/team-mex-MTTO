import {
  StockInsuficiente,
  aNumeric,
  costoPromedio,
  deNumeric,
  milesimas,
  planearSalida,
  proporcional,
  repartirCostoEntrada,
} from './inventario-reglas';

describe('inventario reglas', () => {
  it('rounds proportional shares half up without float error', () => {
    expect(proporcional(1000, 1, 3)).toBe(333);
    expect(proporcional(1000, 2, 3)).toBe(667);
    expect(proporcional(5, 1, 2)).toBe(3);
    expect(
      proporcional(9_000_000_000_000, 999_999_999_999, 1_000_000_000_000),
    ).toBe(8_999_999_999_991);
  });

  it('computes the weighted average from the units with a known cost', () => {
    // 2 at $100 + 3 at $150 = $650 for 5 → $130
    expect(costoPromedio({ cantidad: 5000, sinCosto: 0, valor: 65000 })).toBe(
      13000,
    );
    // 4 more without cost do not dilute the average
    expect(
      costoPromedio({ cantidad: 9000, sinCosto: 4000, valor: 65000 }),
    ).toBe(13000);
    expect(
      costoPromedio({ cantidad: 4000, sinCosto: 4000, valor: 0 }),
    ).toBeNull();
  });

  it('takes units with a known cost first at the frozen average', () => {
    const r = planearSalida(
      { cantidad: 5000, sinCosto: 0, valor: 65000 },
      [],
      2000,
    );
    expect(r.piezas).toEqual([
      { cantidad: 2000, costo: 26000, entradaId: null },
    ]);
    expect(r.despues).toEqual({ cantidad: 3000, sinCosto: 0, valor: 39000 });
    expect(costoPromedio(r.despues)).toBe(13000);
  });

  it('empties the value exactly when the last costed unit leaves', () => {
    const e = { cantidad: 3000, sinCosto: 0, valor: 1000 };
    const a = planearSalida(e, [], 1000);
    const b = planearSalida(a.despues, [], 1000);
    const c = planearSalida(b.despues, [], 1000);
    expect([a, b, c].map((x) => x.piezas[0].costo)).toEqual([333, 334, 333]);
    expect(c.despues).toEqual({ cantidad: 0, sinCosto: 0, valor: 0 });
  });

  it('splits into a pending piece per entrada when costed units run out', () => {
    const r = planearSalida(
      { cantidad: 6000, sinCosto: 5000, valor: 10000 },
      [
        { id: 'vieja', restante: 2000 },
        { id: 'nueva', restante: 3000 },
      ],
      4500,
    );
    expect(r.piezas).toEqual([
      { cantidad: 1000, costo: 10000, entradaId: null },
      { cantidad: 2000, costo: null, entradaId: 'vieja' },
      { cantidad: 1500, costo: null, entradaId: 'nueva' },
    ]);
    expect(r.consumoPendiente).toEqual([
      { id: 'vieja', restante: 0 },
      { id: 'nueva', restante: 1500 },
    ]);
    expect(r.despues).toEqual({ cantidad: 1500, sinCosto: 1500, valor: 0 });
  });

  it('refuses to take more than there is', () => {
    expect(() =>
      planearSalida({ cantidad: 1000, sinCosto: 0, valor: 5 }, [], 1001),
    ).toThrow(StockInsuficiente);
  });

  it('shares a completed entrada cost between what left and what remains', () => {
    const r = repartirCostoEntrada(
      10000,
      3000,
      [
        { id: 'a', cantidad: 1000 },
        { id: 'b', cantidad: 500 },
      ],
      1500,
    );
    expect(r.salidas).toEqual([
      { id: 'a', costo: 3333 },
      { id: 'b', costo: 1667 },
    ]);
    expect(r.valorRestante).toBe(5000);
  });

  it('converts quantities to thousandths and back', () => {
    expect(milesimas(1.5)).toBe(1500);
    expect(milesimas(2)).toBe(2000);
    expect(milesimas(0.001)).toBe(1);
    expect(milesimas(1.0005)).toBeUndefined();
    expect(aNumeric(1500)).toBe('1.500');
    expect(aNumeric(-20)).toBe('-0.020');
    expect(deNumeric('12.345')).toBe(12345);
  });
});
