import { Controller, Get, Header, Param, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Roles } from '../auth/roles.decorator';
import { Rol } from '../auth/roles.enum';
import { Actor, TrustedAuthentication } from '../auth/trusted-auth.decorator';
import { TrustedActor } from '../auth/trusted-actor';
import {
  CoreReportesService,
  ReporteFiltrosDto,
} from './core-reportes.service';

/** Reportes over the documented views of schema `mtto` (EWO-073). Read only. */
@Controller('mtto/reportes')
@TrustedAuthentication()
@Roles(Rol.SUPERVISOR, Rol.ADMIN_DIRECTIVO)
export class CoreReportesController {
  constructor(private readonly reportes: CoreReportesService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  catalogo() {
    return this.reportes.catalogo();
  }

  @Get(':clave')
  @Header('Cache-Control', 'private, no-store')
  tabla(
    @Param('clave') clave: string,
    @Query() f: ReporteFiltrosDto,
    @Actor() actor: TrustedActor,
  ) {
    return this.reportes.tabla(actor, clave, f);
  }

  @Get(':clave/csv')
  async csv(
    @Param('clave') clave: string,
    @Query() f: ReporteFiltrosDto,
    @Actor() actor: TrustedActor,
    @Res() res: Response,
  ) {
    const { nombre, contenido } = await this.reportes.csv(actor, clave, f);
    res
      .status(200)
      .set({
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${nombre}"`,
        'Cache-Control': 'private, no-store',
      })
      .send(contenido);
  }
}
