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
  CompletarCostoDto,
  CrearItemDto,
  EditarItemDto,
  EntradaDto,
  FiltrarItemsDto,
  SalidaAjusteDto,
} from './core-inventario.dto';
import { CoreInventarioService } from './core-inventario.service';

/**
 * Core Inventario over schema `mtto` (EWO-072). The route roles admit the
 * core roles; each write then checks the selected role's capability.
 */
@Controller('mtto/inventario')
@TrustedAuthentication()
@Roles(Rol.SUPERVISOR, Rol.ADMIN_DIRECTIVO)
export class CoreInventarioController {
  constructor(private readonly inventario: CoreInventarioService) {}

  @Get('items')
  @Header('Cache-Control', 'private, no-store')
  items(@Query() f: FiltrarItemsDto) {
    return this.inventario.items(f);
  }

  @Get('items/:id')
  @Header('Cache-Control', 'private, no-store')
  item(@Param('id', ParseUUIDPipe) id: string) {
    return this.inventario.item(id);
  }

  @Post('items')
  crearItem(@Body() dto: CrearItemDto, @CurrentUserParam() user: CurrentUser) {
    return this.inventario.crearItem(user.rol, dto);
  }

  @Patch('items/:id')
  editarItem(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditarItemDto,
    @CurrentUserParam() user: CurrentUser,
  ) {
    return this.inventario.editarItem(user.rol, id, dto);
  }

  @Post('items/:id/salidas')
  salidaAjuste(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SalidaAjusteDto,
    @Actor() actor: TrustedActor,
    @CurrentUserParam() user: CurrentUser,
  ) {
    return this.inventario.salidaAjuste(actor, user.rol, id, dto);
  }

  @Get('familias')
  @Header('Cache-Control', 'private, no-store')
  familias() {
    return this.inventario.familias();
  }

  @Post('entradas')
  registrarEntrada(
    @Body() dto: EntradaDto,
    @Actor() actor: TrustedActor,
    @CurrentUserParam() user: CurrentUser,
  ) {
    return this.inventario.registrarEntrada(actor, user.rol, dto);
  }

  @Get('entradas/pendientes')
  @Header('Cache-Control', 'private, no-store')
  entradasPendientes() {
    return this.inventario.entradasPendientes();
  }

  @Post('entradas/:id/costo')
  @HttpCode(200)
  completarCosto(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompletarCostoDto,
    @Actor() actor: TrustedActor,
    @CurrentUserParam() user: CurrentUser,
  ) {
    return this.inventario.completarCosto(actor, user.rol, id, dto);
  }
}
