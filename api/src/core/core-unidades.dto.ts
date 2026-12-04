import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { OptionalTrimmed, RequiredTrimmed } from '../common/trim';

const SLUG = /^[a-z0-9-]+$/;

export class CrearUnidadDto {
  @RequiredTrimmed('El número interno no puede estar vacío.')
  @MaxLength(40)
  numeroInterno: string;

  @RequiredTrimmed('Las placas no pueden estar vacías.')
  @MaxLength(20)
  placas: string;

  @Matches(SLUG, { message: 'Tipo de unidad inválido.' })
  tipoUnidadId: string;

  @Matches(SLUG, { message: 'Sucursal inválida.' })
  sucursalId: string;

  @OptionalTrimmed()
  @MaxLength(500)
  fotoUrl?: string;
}

export class EditarUnidadDto {
  @OptionalTrimmed()
  @MaxLength(40)
  numeroInterno?: string;

  @OptionalTrimmed()
  @MaxLength(20)
  placas?: string;

  @IsOptional()
  @Matches(SLUG, { message: 'Tipo de unidad inválido.' })
  tipoUnidadId?: string;

  @IsOptional()
  @Matches(SLUG, { message: 'Sucursal inválida.' })
  sucursalId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  fotoUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  activa?: boolean;
}

const bool = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value;

export class FiltrarUnidadesDto {
  @OptionalTrimmed()
  @MaxLength(40)
  q?: string;

  @IsOptional()
  @Matches(SLUG)
  tipo?: string;

  @IsOptional()
  @Transform(bool)
  @IsBoolean()
  activa?: boolean;
}

export class FiltrarOrdenesDto {
  @IsOptional()
  @Matches(/^[0-9a-f-]{36}$/i)
  unidad?: string;

  @IsOptional()
  @IsIn(['PREVENTIVO', 'CORRECTIVO'])
  tipo?: string;

  @IsOptional()
  @Matches(SLUG)
  sistema?: string;

  @IsOptional()
  @IsIn(['ABIERTA', 'CERRADA', 'CANCELADA'])
  estado?: string;
}

/** Period in whole months, YYYY-MM, so totals equal the monthly report views. */
export class PeriodoDto {
  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Use el formato AAAA-MM.' })
  desde: string;

  @Matches(/^\d{4}-(0[1-9]|1[0-2])$/, { message: 'Use el formato AAAA-MM.' })
  hasta: string;
}
