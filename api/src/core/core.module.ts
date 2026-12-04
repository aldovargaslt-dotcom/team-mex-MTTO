import { Module } from '@nestjs/common';
import { CoreCapturaController } from './core-captura.controller';
import { CoreCapturaService } from './core-captura.service';
import { CoreController } from './core.controller';
import { CoreExpedienteService } from './core-expediente.service';
import { CoreInventarioController } from './core-inventario.controller';
import { CoreInventarioService } from './core-inventario.service';
import { CoreReportesController } from './core-reportes.controller';
import { CoreReportesService } from './core-reportes.service';
import { CoreUnidadesService } from './core-unidades.service';

/** Core (schema `mtto`): Unidades, Expediente, Órdenes (EWO-070), capture (EWO-071), Inventario (EWO-072), Reportes (EWO-073). */
@Module({
  controllers: [
    CoreController,
    CoreCapturaController,
    CoreInventarioController,
    CoreReportesController,
  ],
  providers: [
    CoreUnidadesService,
    CoreExpedienteService,
    CoreCapturaService,
    CoreInventarioService,
    CoreReportesService,
  ],
})
export class CoreModule {}
