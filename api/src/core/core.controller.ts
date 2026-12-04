import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Roles } from '../auth/roles.decorator';
import { Rol } from '../auth/roles.enum';
import { Actor, TrustedAuthentication } from '../auth/trusted-auth.decorator';
import { TrustedActor } from '../auth/trusted-actor';
import { CoreExpedienteService } from './core-expediente.service';
import {
  CrearUnidadDto,
  EditarUnidadDto,
  FiltrarOrdenesDto,
  FiltrarUnidadesDto,
  PeriodoDto,
} from './core-unidades.dto';
import { CoreUnidadesService } from './core-unidades.service';

/**
 * Core API over schema `mtto` (ADR-031). Reads: Supervisor and Admin, limited
 * to the actor's sucursales. Unit writes: Admin only.
 */
@Controller('mtto')
@TrustedAuthentication()
@Roles(Rol.SUPERVISOR, Rol.ADMIN_DIRECTIVO)
export class CoreController {
  constructor(
    private readonly unidades: CoreUnidadesService,
    private readonly expedientes: CoreExpedienteService,
  ) {}

  @Get('catalogos')
  @Header('Cache-Control', 'private, no-store')
  catalogos(@Actor() actor: TrustedActor) {
    return this.unidades.catalogos(actor);
  }

  @Get('unidades')
  @Header('Cache-Control', 'private, no-store')
  listarUnidades(
    @Query() filtros: FiltrarUnidadesDto,
    @Actor() actor: TrustedActor,
  ) {
    return this.unidades.listar(actor, filtros);
  }

  @Get('unidades/:id')
  @Header('Cache-Control', 'private, no-store')
  unidad(@Param('id', ParseUUIDPipe) id: string, @Actor() actor: TrustedActor) {
    return this.unidades.obtener(actor, id);
  }

  @Post('unidades')
  @Roles(Rol.ADMIN_DIRECTIVO)
  crearUnidad(@Body() dto: CrearUnidadDto, @Actor() actor: TrustedActor) {
    return this.unidades.crear(actor, dto);
  }

  @Patch('unidades/:id')
  @Roles(Rol.ADMIN_DIRECTIVO)
  editarUnidad(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditarUnidadDto,
    @Actor() actor: TrustedActor,
  ) {
    return this.unidades.editar(actor, id, dto);
  }

  @Get('unidades/:id/expediente')
  @Header('Cache-Control', 'private, no-store')
  expediente(
    @Param('id', ParseUUIDPipe) id: string,
    @Query() periodo: PeriodoDto,
    @Actor() actor: TrustedActor,
  ) {
    return this.expedientes.expediente(actor, id, periodo);
  }

  @Get('ordenes')
  @Header('Cache-Control', 'private, no-store')
  ordenes(@Query() filtros: FiltrarOrdenesDto, @Actor() actor: TrustedActor) {
    return this.expedientes.listarOrdenes(actor, filtros);
  }

  @Get('ordenes/:id')
  @Header('Cache-Control', 'private, no-store')
  orden(@Param('id', ParseUUIDPipe) id: string, @Actor() actor: TrustedActor) {
    return this.expedientes.orden(actor, id);
  }
}
