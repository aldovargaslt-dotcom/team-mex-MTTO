import { Module } from '@nestjs/common';
import { CoreController } from './core.controller';
import { CoreExpedienteService } from './core-expediente.service';
import { CoreUnidadesService } from './core-unidades.service';

/** EWO-070 core (schema `mtto`): Unidades, Expediente, Órdenes read. */
@Module({
  controllers: [CoreController],
  providers: [CoreUnidadesService, CoreExpedienteService],
})
export class CoreModule {}
