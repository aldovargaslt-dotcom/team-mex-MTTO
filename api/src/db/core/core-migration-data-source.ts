import 'reflect-metadata';
import { DataSource } from 'typeorm';
import {
  PostgresConnectionOptions,
  postgresConnectionOptions,
} from '../postgres-options';
import { CoreSchema1796342400001 } from './migrations/1796342400001-CoreSchema';
import { CoreCaptura1796342400002 } from './migrations/1796342400002-CoreCaptura';
import { CoreInventario1796342400003 } from './migrations/1796342400003-CoreInventario';
import { CoreReportes1796342400004 } from './migrations/1796342400004-CoreReportes';
import { CoreKardex1796342400005 } from './migrations/1796342400005-CoreKardex';
import { CoreLector1796342400006 } from './migrations/1796342400006-CoreLector';

/** EWO-070 / ADR-031 §5: the one migration track for the `mtto` core schema. */
export const CORE_MIGRATIONS = [
  CoreSchema1796342400001,
  CoreCaptura1796342400002, // EWO-071
  CoreInventario1796342400003, // EWO-072
  CoreReportes1796342400004, // EWO-073
  CoreKardex1796342400005, // EWO-074
  CoreLector1796342400006, // EWO-075
];

export function createCoreMigrationDataSource(
  connection?: PostgresConnectionOptions,
) {
  return new DataSource({
    ...(connection ??
      postgresConnectionOptions({
        get: <T = string>(key: string, fallback?: T) =>
          (process.env[key] ?? fallback) as T | undefined,
      })),
    synchronize: false,
    dropSchema: false,
    migrationsRun: false,
    migrationsTableName: 'mtto_schema_migrations',
    migrationsTransactionMode: 'all',
    migrations: CORE_MIGRATIONS,
  });
}
