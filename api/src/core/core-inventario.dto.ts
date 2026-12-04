import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { OptionalTrimmed, RequiredTrimmed } from '../common/trim';

const SLUG = /^[a-z0-9-]+$/;
const CANTIDAD = { maxDecimalPlaces: 3 };
const MAX_CANTIDAD = 999_999_999;
const UNIDADES = ['pieza', 'litro', 'kilo', 'metro', 'juego', 'galón'] as const;
export type UnidadMedida = (typeof UNIDADES)[number];

const bool = () =>
  Transform(({ value }: { value: unknown }) =>
    value === 'true' ? true : value === 'false' ? false : value,
  );

export class FiltrarItemsDto {
  @OptionalTrimmed()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsUUID('4')
  familia?: string;

  @IsOptional()
  @bool()
  @IsBoolean()
  bajoMinimo?: boolean;

  @IsOptional()
  @IsIn(['activos', 'inactivos', 'todos'])
  estado?: 'activos' | 'inactivos' | 'todos';
}

/** Registrar una refacción. Familia y proveedor se buscan por nombre o se crean. */
export class CrearItemDto {
  @RequiredTrimmed('Escriba el nombre de la refacción.')
  @MaxLength(200)
  nombre: string;

  @RequiredTrimmed('Indique la familia.')
  @MaxLength(100)
  familia: string;

  @OptionalTrimmed()
  @MaxLength(200)
  proveedor?: string;

  @OptionalTrimmed()
  @MaxLength(100)
  sku?: string;

  @IsOptional()
  @IsIn(UNIDADES, { message: 'Unidad de medida inválida.' })
  unidadMedida?: UnidadMedida;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsNumber(CANTIDAD, { message: 'El mínimo admite hasta 3 decimales.' })
  @Min(0)
  @Max(MAX_CANTIDAD)
  minQty?: number | null;
}

/** Corregir una refacción: solo cambian los campos enviados. */
export class EditarItemDto {
  @OptionalTrimmed()
  @MaxLength(200)
  nombre?: string;

  @OptionalTrimmed()
  @MaxLength(100)
  familia?: string;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(200)
  proveedor?: string | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @MaxLength(100)
  sku?: string | null;

  @IsOptional()
  @IsIn(UNIDADES, { message: 'Unidad de medida inválida.' })
  unidadMedida?: UnidadMedida;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @Type(() => Number)
  @IsNumber(CANTIDAD, { message: 'El mínimo admite hasta 3 decimales.' })
  @Min(0)
  @Max(MAX_CANTIDAD)
  minQty?: number | null;

  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

/** Entrada de inventario. Sin costo, queda pendiente (nunca $0). */
export class EntradaDto {
  @IsUUID('4', { message: 'Refacción inválida.' })
  itemId: string;

  @Type(() => Number)
  @IsNumber(CANTIDAD, { message: 'La cantidad admite hasta 3 decimales.' })
  @Min(0.001, { message: 'La cantidad debe ser mayor que cero.' })
  @Max(MAX_CANTIDAD)
  cantidad: number;

  /** Costo total sin IVA, en centavos. null o ausente = pendiente. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt({ message: 'El costo debe estar en centavos enteros.' })
  @Min(0, { message: 'El costo no puede ser negativo.' })
  costoCentavos?: number | null;

  @OptionalTrimmed()
  @MaxLength(200)
  proveedor?: string;

  @OptionalTrimmed()
  @MaxLength(100)
  documento?: string;

  @IsOptional()
  @IsISO8601({ strict: true }, { message: 'Fecha de entrada inválida.' })
  ocurridoAt?: string;
}

export class CompletarCostoDto {
  @IsInt({ message: 'El costo debe estar en centavos enteros.' })
  @Min(0, { message: 'El costo no puede ser negativo.' })
  costoCentavos: number;
}

/** Salida por ajuste (conteo, merma, captura equivocada). */
export class SalidaAjusteDto {
  @Type(() => Number)
  @IsNumber(CANTIDAD, { message: 'La cantidad admite hasta 3 decimales.' })
  @Min(0.001, { message: 'La cantidad debe ser mayor que cero.' })
  @Max(MAX_CANTIDAD)
  cantidad: number;

  @RequiredTrimmed('Indique el motivo del ajuste.')
  @MaxLength(500)
  motivo: string;
}

/** Refacción consumida en una orden. */
export class AgregarRefaccionDto {
  @IsUUID('4', { message: 'Refacción inválida.' })
  itemId: string;

  @Type(() => Number)
  @IsNumber(CANTIDAD, { message: 'La cantidad admite hasta 3 decimales.' })
  @Min(0.001, { message: 'La cantidad debe ser mayor que cero.' })
  @Max(MAX_CANTIDAD)
  cantidad: number;

  @IsOptional()
  @Matches(SLUG, { message: 'Sistema inválido.' })
  sistemaId?: string;
}
