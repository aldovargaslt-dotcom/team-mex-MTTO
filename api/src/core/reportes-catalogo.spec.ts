import {
  REPORTES,
  aCsv,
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
});
