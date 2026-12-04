import { createCoreMigrationDataSource } from './core-migration-data-source';

/**
 * EWO-070. Applies (`up`) or reverts the last (`down`) core schema migration.
 * CORE_MIGRATION_DATABASE must name the effective database, so a wrong
 * DATABASE_URL cannot be migrated by accident. Not part of the release path:
 * production runs it by hand after a backup.
 */
async function run() {
  const direction = process.argv[2];
  if (direction !== 'up' && direction !== 'down')
    throw new Error('Expected up or down.');
  if (
    process.env.DB_SYNCHRONIZE !== 'false' ||
    process.env.DB_DROP_SCHEMA !== 'false'
  )
    throw new Error(
      'Set DB_SYNCHRONIZE=false and DB_DROP_SCHEMA=false explicitly.',
    );
  const db = createCoreMigrationDataSource();
  await db.initialize();
  try {
    const [{ name }] = await db.query<{ name: string }[]>(
      'SELECT current_database() AS name',
    );
    if (!name || process.env.CORE_MIGRATION_DATABASE !== name)
      throw new Error(
        'CORE_MIGRATION_DATABASE must match the effective database.',
      );
    if (direction === 'down') {
      await db.undoLastMigration({ transaction: 'all' });
      console.log('reverted last core migration');
    } else {
      const applied = await db.runMigrations({ transaction: 'all' });
      console.log(applied.map((m) => m.name));
    }
  } finally {
    await db.destroy();
  }
}

void run().catch((error) => {
  console.error(
    error instanceof Error ? error.message : 'Core migration failed',
  );
  process.exitCode = 1;
});
