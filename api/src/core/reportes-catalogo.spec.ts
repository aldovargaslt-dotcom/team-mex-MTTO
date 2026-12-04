import {
  REPORTES,
  aCsv,
  graficaDe,
  reporte,
  valor,
  type Columna,
} from './reportes-catalogo';

describe('reportes catálogo', () => {
  it('has unique keys and only filters on view columns', () => {
    expect(new Set(REPORTES.map((r) => r.clave)).size).toBe(REPORTES.length);
    for (const r of REPORTES) {
      expect(r.vista).toMatch(/^v_[a-z_]+$/);
      for (const c of r.columnas) expect(c.clave).toMatch(/^[a-z_]+$/);
      for (const c of Object.values(r.filtros)) expect(c).toMatch(/^[a-z_]+$/);
    }
    expect(reporte('costo-unidad')?.vista).toBe('v_costo_unidad_mes');
    expect(reporte('nada')).toBeUndefined();
  });

  it('turns database text into typed values', () => {
    const c = (tipo: Columna['tipo']): Columna => ({
      clave: 'x',
      etiqueta: 'X',
      tipo,
    });
    expect(valor(c('centavos'), '123456')).toBe(123456);
    expect(valor(c('centavos'), null)).toBeNull();
    expect(valor(c('si_no'), true)).toBe(true);
    expect(valor(c('horas'), '12.50')).toBe(12.5);
    expect(valor(c('mes'), '2026-12')).toBe('2026-12');
  });

  it('writes CSV for spreadsheets: BOM, pesos, pending as an empty cell, escaped text', () => {
    const columnas: Columna[] = [
      { clave: 'descripcion', etiqueta: 'Descripción', tipo: 'texto' },
      { clave: 'neto', etiqueta: 'Neto sin IVA', tipo: 'centavos' },
      { clave: 'pendiente', etiqueta: 'Monto pendiente', tipo: 'si_no' },
    ];
    const csv = aCsv(columnas, [
      { descripcion: 'Balatas, "delanteras"', neto: 123450, pendiente: false },
      { descripcion: 'Taller', neto: null, pendiente: true },
      { descripcion: 'Gratis', neto: 0, pendiente: false },
    ]);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.slice(1).split('\r\n')).toEqual([
      'Descripción,Neto sin IVA (MXN),Monto pendiente',
      '"Balatas, ""delanteras""",1234.50,No',
      'Taller,,Sí',
      'Gratis,0.00,No',
      '',
    ]);
  });
  describe('graficaDe', () => {
    const unidad = reporte('costo-unidad')!;
    const fila = (
      numero: string,
      mes: string,
      neto: number,
      pendientes = 0,
    ) => ({
      mes,
      numero_interno: numero,
      neto_conocido_centavos: neto,
      lineas_monto_pendiente: pendientes,
    });

    it('sums months per unidad, largest first, and never adds pending lines', () => {
      const g = graficaDe(unidad, [
        fila('A', '2026-01', 100),
        fila('B', '2026-01', 500, 2),
        fila('A', '2026-02', 300, 1),
        fila('C', '2026-02', 0, 3),
      ])!;
      expect(g.valor.clave).toBe('neto_conocido_centavos');
      expect(g.series).toEqual([]);
      expect(g.barras).toEqual([
        { categoria: 'B', valores: [500], pendientes: 2 },
        { categoria: 'A', valores: [400], pendientes: 1 },
        { categoria: 'C', valores: [0], pendientes: 3 },
      ]);
      expect(g.otras).toBe(0);
    });

    it('keeps the 10 largest and folds the rest into "Otras"', () => {
      const filas = Array.from({ length: 14 }, (_, i) =>
        fila(`U${String(i).padStart(2, '0')}`, '2026-01', (i + 1) * 100, 1),
      );
      const g = graficaDe(unidad, filas)!;
      expect(g.barras).toHaveLength(11);
      expect(g.barras[0]).toEqual({
        categoria: 'U13',
        valores: [1400],
        pendientes: 1,
      });
      expect(g.barras[10]).toEqual({
        categoria: 'Otras',
        valores: [100 + 200 + 300 + 400],
        pendientes: 4,
      });
      expect(g.otras).toBe(4);
    });

    it('splits preventivo and correctivo per month, in a fixed order', () => {
      const tipo = reporte('costo-tipo')!;
      const g = graficaDe(tipo, [
        {
          mes: '2026-02',
          tipo_orden: 'CORRECTIVO',
          neto_conocido_centavos: 50,
          lineas_monto_pendiente: 0,
        },
        {
          mes: '2026-01',
          tipo_orden: 'CORRECTIVO',
          neto_conocido_centavos: 70,
          lineas_monto_pendiente: 1,
        },
        {
          mes: '2026-01',
          tipo_orden: 'PREVENTIVO',
          neto_conocido_centavos: 30,
          lineas_monto_pendiente: 0,
        },
      ])!;
      expect(g.series).toEqual(['PREVENTIVO', 'CORRECTIVO']);
      expect(g.barras).toEqual([
        { categoria: '2026-01', valores: [30, 70], pendientes: 1 },
        { categoria: '2026-02', valores: [0, 50], pendientes: 0 },
      ]);
      // Filtered to one tipo, its color stays: only the series present remain.
      expect(
        graficaDe(tipo, [
          {
            mes: '2026-01',
            tipo_orden: 'CORRECTIVO',
            neto_conocido_centavos: 9,
            lineas_monto_pendiente: 0,
          },
          {
            mes: '2026-02',
            tipo_orden: 'CORRECTIVO',
            neto_conocido_centavos: 4,
            lineas_monto_pendiente: 0,
          },
        ])!.series,
      ).toEqual(['CORRECTIVO']);
    });

    it('has no chart for tables that do not compare amounts, or for fewer than two bars', () => {
      expect(
        graficaDe(reporte('costo-lineas')!, [fila('A', '2026-01', 1)]),
      ).toBeNull();
      expect(graficaDe(unidad, [])).toBeNull();
      expect(
        graficaDe(unidad, [fila('A', '2026-01', 5), fila('A', '2026-02', 7)]),
      ).toBeNull();
    });
  });
});
