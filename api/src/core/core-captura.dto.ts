import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsUUID,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { OptionalTrimmed, RequiredTrimmed } from '../common/trim';

const SLUG = /^[a-z0-9-]+$/;
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

/** Abrir una orden, o registrarla ya cerrada (retroactiva) si trae cerradaAt. */
export class CrearOrdenDto {
  @IsUUID('4', { message: 'Unidad inválida.' })
  unidadId: string;

  @IsIn(['PREVENTIVO', 'CORRECTIVO'], { message: 'Tipo de orden inválido.' })
  tipo: 'PREVENTIVO' | 'CORRECTIVO';

  @Matches(SLUG, { message: 'Sistema inválido.' })
  sistemaId: string;

  @OptionalTrimmed()
  @MaxLength(2000)
  descripcion?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'El kilometraje debe ser un número entero.' })
  @Min(0)
  kmApertura?: number;

  @IsOptional()
  @IsBoolean()
  detieneUnidad?: boolean;

  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'Fecha de apertura inválida.' })
  abiertaAt?: string;

  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'Fecha de cierre inválida.' })
  cerradaAt?: string;
}

export class CerrarOrdenDto {
  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'Fecha de cierre inválida.' })
  cerradaAt?: string;
}

export class CancelarOrdenDto {
  @RequiredTrimmed('Indique el motivo de la cancelación.')
  @MaxLength(500)
  motivo: string;
}

/** Corrección de una orden: solo los campos enviados cambian. */
export class CorregirOrdenDto {
  @IsOptional()
  @IsIn(['PREVENTIVO', 'CORRECTIVO'], { message: 'Tipo de orden inválido.' })
  tipo?: 'PREVENTIVO' | 'CORRECTIVO';

  @IsOptional()
  @Matches(SLUG, { message: 'Sistema inválido.' })
  sistemaId?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(2000)
  descripcion?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsInt({ message: 'El kilometraje debe ser un número entero.' })
  @Min(0)
  kmApertura?: number | null;

  @IsOptional()
  @IsBoolean()
  detieneUnidad?: boolean;

  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'Fecha de apertura inválida.' })
  abiertaAt?: string;

  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'Fecha de cierre inválida.' })
  cerradaAt?: string;
}

/** Montos: null = pendiente (nunca cero). */
class MontosDto {
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt({ message: 'El monto debe estar en centavos enteros.' })
  @Min(0, { message: 'El monto no puede ser negativo.' })
  netoCentavos?: number | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt({ message: 'El IVA debe estar en centavos enteros.' })
  @Min(0, { message: 'El IVA no puede ser negativo.' })
  impuestoCentavos?: number | null;
}

export class AgregarServicioDto extends MontosDto {
  @RequiredTrimmed('Describa el servicio.')
  @MaxLength(500)
  concepto: string;

  @OptionalTrimmed()
  @MaxLength(200)
  proveedor?: string;

  @IsOptional()
  @Matches(SLUG, { message: 'Sistema inválido.' })
  sistemaId?: string;

  @IsOptional()
  @Matches(FECHA, { message: 'Use la fecha AAAA-MM-DD.' })
  reconocidoEl?: string;
}

export class CorregirCostoDto extends MontosDto {
  @IsInt()
  @Min(1)
  version: number;

  @RequiredTrimmed('Indique por qué corrige la línea.')
  @MaxLength(500)
  motivo: string;

  @OptionalTrimmed()
  @MaxLength(500)
  concepto?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(200)
  proveedor?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Matches(SLUG, { message: 'Sistema inválido.' })
  sistemaId?: string | null;

  @IsOptional()
  @Matches(FECHA, { message: 'Use la fecha AAAA-MM-DD.' })
  reconocidoEl?: string;
}

export class AnularCostoDto {
  @IsInt()
  @Min(1)
  version: number;

  @RequiredTrimmed('Indique por qué anula la línea.')
  @MaxLength(500)
  motivo: string;
}

export class BuscarProveedorDto {
  @OptionalTrimmed()
  @MaxLength(100)
  q?: string;
}
