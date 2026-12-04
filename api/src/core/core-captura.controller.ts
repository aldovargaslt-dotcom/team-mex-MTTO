import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user';
import { CurrentUserParam } from '../auth/current-user.decorator';
import { Roles } from '../auth/roles.decorator';
import { Rol } from '../auth/roles.enum';
import { Actor, TrustedAuthentication } from '../auth/trusted-auth.decorator';
import { TrustedActor } from '../auth/trusted-actor';
import {
  AgregarServicioDto,
  AnularCostoDto,
  BuscarProveedorDto,
  CancelarOrdenDto,
  CerrarOrdenDto,
  CorregirCostoDto,
  CorregirOrdenDto,
  CrearOrdenDto,
} from './core-captura.dto';
import { CoreCapturaService } from './core-captura.service';
import { AgregarRefaccionDto } from './core-inventario.dto';

/**
 * Capture over schema `mtto` (EWO-071). The route roles only admit the core
 * roles; each write then checks the selected role's capability.
 */
@Controller('mtto')
@TrustedAuthentication()
@Roles(Rol.SUPERVISOR, Rol.ADMIN_DIRECTIVO)
export class CoreCapturaController {
  constructor(private readonly captura: CoreCapturaService) {}

  @Get('mis-capacidades')
  @Header('Cache-Control', 'private, no-store')
  capacidades(@CurrentUserParam() user: CurrentUser) {
    return this.captura.capacidades(user.rol);
  }

  @Post('ordenes')
  crearOrden(
    @Body() dto: CrearOrdenDto,
    @Actor() actor: TrustedActor,
    @CurrentUserParam() user: CurrentUser,
  ) {
    return this.captura.crearOrden(actor, user.rol, dto);
  }

  @Patch('ordenes/:id')
  corregirOrden(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CorregirOrdenDto,
    @Actor() actor: TrustedActor,
    @CurrentUserParam() user: CurrentUser,
  ) {
    return this.captura.corregirOrden(actor, user.rol, id, dto);
  }

  @Post('ordenes/:id/cerrar')
  @HttpCode(200)
  cerrarOrden(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CerrarOrdenDto,
    @Actor() actor: TrustedActor,
    @CurrentUserParam() user: CurrentUser,
  ) {
    return this.captura.cerrarOrden(actor, user.rol, id, dto);
  }

  @Post('ordenes/:id/cancelar')
  @HttpCode(200)
  cancelarOrden(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelarOrdenDto,
    @Actor() actor: TrustedActor,
    @CurrentUserParam() user: CurrentUser,
  ) {
    return this.captura.cancelarOrden(actor, user.rol, id, dto);
  }

  @Get('ordenes/:id/eventos')
  @Header('Cache-Control', 'private, no-store')
  eventos(
    @Param('id', ParseUUIDPipe) id: string,
    @Actor() actor: TrustedActor,
  ) {
    return this.captura.eventos(actor, id);
  }

  @Post('ordenes/:id/servicios')
  agregarServicio(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AgregarServicioDto,
    @Actor() actor: TrustedActor,
    @CurrentUserParam() user: CurrentUser,
  ) {
    return this.captura.agregarServicio(actor, user.rol, id, dto);
  }

  @Post('ordenes/:id/refacciones')
  agregarRefaccion(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AgregarRefaccionDto,
    @Actor() actor: TrustedActor,
    @CurrentUserParam() user: CurrentUser,
  ) {
    return this.captura.agregarRefaccion(actor, user.rol, id, dto);
  }

  @Get('costos/pendientes')
  @Header('Cache-Control', 'private, no-store')
  pendientes(@Actor() actor: TrustedActor) {
    return this.captura.pendientes(actor);
  }

  @Patch('costos/:id')
  corregirCosto(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CorregirCostoDto,
    @Actor() actor: TrustedActor,
    @CurrentUserParam() user: CurrentUser,
  ) {
    return this.captura.corregirCosto(actor, user.rol, id, dto);
  }

  @Post('costos/:id/anular')
  @HttpCode(200)
  anularCosto(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AnularCostoDto,
    @Actor() actor: TrustedActor,
    @CurrentUserParam() user: CurrentUser,
  ) {
    return this.captura.anularCosto(actor, user.rol, id, dto);
  }

  @Get('costos/:id/historial')
  @Header('Cache-Control', 'private, no-store')
  historial(
    @Param('id', ParseUUIDPipe) id: string,
    @Actor() actor: TrustedActor,
  ) {
    return this.captura.historial(actor, id);
  }

  @Get('proveedores')
  @Header('Cache-Control', 'private, no-store')
  proveedores(@Query() q: BuscarProveedorDto) {
    return this.captura.proveedores(q.q);
  }
}
