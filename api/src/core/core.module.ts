import { Module } from '@nestjs/common';
import { CoreCapturaController } from './core-captura.controller';
import { CoreCapturaService } from './core-captura.service';
import { CoreController } from './core.controller';
import { CoreExpedienteService } from './core-expediente.service';
import { CoreUnidadesService } from './core-unidades.service';

/** Core (schema `mtto`): Unidades, Expediente, Órdenes (EWO-070), capture (EWO-071). */
@Module({
  controllers: [CoreController, CoreCapturaController],
  providers: [CoreUnidadesService, CoreExpedienteService, CoreCapturaService],
})
export class CoreModule {}
