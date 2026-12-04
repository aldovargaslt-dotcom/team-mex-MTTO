import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { IsIn, IsOptional, IsUUID, Matches } from 'class-validator';
import { DataSource } from 'typeorm';
import { TrustedActor } from '../auth/trusted-actor';
import { sucursalesDe } from './core-scope';
import {
  REPORTES,
  aCsv,
  graficaDe,
  reporte,
  seleccion,
  valor,
  type Filtro,
} from './reportes-catalogo';

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
const MAX_MESES = 36;
const MAX_FILAS = 20000;

export class ReporteFiltrosDto {
  @IsOptional()
  @Matches(MES, { message: 'Use el formato AAAA-MM.' })
  desde?: string;

  @IsOptional()
  @Matches(MES, { message: 'Use el formato AAAA-MM.' })
  hasta?: string;

  @IsOptional()
  @IsUUID('4', { message: 'Unidad inválida.' })
  unidad?: string;

  @IsOptional()
  @IsIn(['PREVENTIVO', 'CORRECTIVO'], { message: 'Tipo de orden inválido.' })
  tipo?: string;

  @IsOptional()
  @Matches(/^[a-z0-9-]+$/, { message: 'Sistema inválido.' })
  sistema?: string;

  @IsOptional()
  @IsUUID('4', { message: 'Refacción inválida.' })
  refaccion?: string;
}

const malo = (message: string) =>
  new BadRequestException({ code: 'FILTRO_INVALIDO', message });

/**
 * Reportes (EWO-073): each one reads its documented view in schema `mtto`,
 * limited to the user's sucursales, and is shown as a table or exported as CSV.
 */
@Injectable()
export class CoreReportesService {
  constructor(private readonly db: DataSource) {}

  catalogo() {
    return REPORTES.map((r) => ({
      clave: r.clave,
      titulo: r.titulo,
      descripcion: r.descripcion,
      vista: `mtto.${r.vista}`,
      filtros: Object.keys(r.filtros),
      conPeriodo: r.periodo !== null,
      columnas: r.columnas,
    }));
  }

  private async datos(
    actor: TrustedActor,
    clave: string,
    f: ReporteFiltrosDto,
  ) {
    const r = reporte(clave);
    if (!r)
      throw new NotFoundException({
        code: 'NO_ENCONTRADA',
        message: 'Ese reporte no existe.',
      });
    const params: unknown[] = [];
    const where: string[] = [];
    if (!r.sinSucursal) {
      params.push(sucursalesDe(actor));
      where.push('v.sucursal_id = ANY($1)');
    }
    if (r.periodo) {
      if (!f.desde || !f.hasta)
        throw malo('Indique el periodo: mes inicial y mes final.');
      const meses =
        (Number(f.hasta.slice(0, 4)) - Number(f.desde.slice(0, 4))) * 12 +
        Number(f.hasta.slice(5)) -
        Number(f.desde.slice(5)) +
        1;
      if (meses < 1 || meses > MAX_MESES)
        throw malo(
          `El periodo debe ir de un mes a otro igual o posterior, máximo ${MAX_MESES} meses.`,
        );
      params.push(`${f.desde}-01`, `${f.hasta}-01`);
      where.push(
        `${r.periodo} BETWEEN $${params.length - 1}::date AND $${params.length}::date`,
      );
    }
    for (const filtro of [
      'unidad',
      'tipo',
      'sistema',
      'refaccion',
    ] as Filtro[]) {
      const valorFiltro = f[filtro];
      if (!valorFiltro) continue;
      const columna = r.filtros[filtro];
      if (!columna) throw malo(`Este reporte no se filtra por ${filtro}.`);
      params.push(valorFiltro);
      where.push(`v.${columna} = $${params.length}`);
    }
    const filas = await this.db.query<Record<string, unknown>[]>(
      `SELECT ${r.columnas.map(seleccion).join(', ')}
       FROM mtto.${r.vista} v
       WHERE ${where.length ? where.join(' AND ') : 'true'}
       ORDER BY ${r.orden}
       LIMIT ${MAX_FILAS + 1}`,
      params,
    );
    return {
      reporte: r,
      truncado: filas.length > MAX_FILAS,
      filas: filas
        .slice(0, MAX_FILAS)
        .map((fila) =>
          Object.fromEntries(
            r.columnas.map((c) => [c.clave, valor(c, fila[c.clave])]),
          ),
        ),
    };
  }

  async tabla(actor: TrustedActor, clave: string, f: ReporteFiltrosDto) {
    const { reporte: r, filas, truncado } = await this.datos(actor, clave, f);
    return {
      clave: r.clave,
      titulo: r.titulo,
      descripcion: r.descripcion,
      vista: `mtto.${r.vista}`,
      columnas: r.columnas,
      filas,
      truncado,
      grafica: graficaDe(r, filas),
    };
  }

  async csv(actor: TrustedActor, clave: string, f: ReporteFiltrosDto) {
    const { reporte: r, filas } = await this.datos(actor, clave, f);
    const periodo = r.periodo && f.desde ? `-${f.desde}_${f.hasta}` : '';
    return {
      nombre: `${r.clave}${periodo}.csv`,
      contenido: aCsv(r.columnas, filas),
    };
  }
}
