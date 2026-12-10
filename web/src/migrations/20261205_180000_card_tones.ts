import { MigrateDownArgs, MigrateUpArgs, sql } from '@payloadcms/db-postgres'

const values = ['sky', 'azure', 'navy', 'mint', 'leaf', 'forest', 'peach', 'orange', 'terracotta']

export async function up({ db }: MigrateUpArgs): Promise<void> {
  for (const value of values) {
    await db.execute(sql.raw(`ALTER TYPE "public"."enum_workshops_tone" ADD VALUE IF NOT EXISTS '${value}'`))
    await db.execute(sql.raw(`ALTER TYPE "public"."enum__workshops_v_version_tone" ADD VALUE IF NOT EXISTS '${value}'`))
  }
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`SELECT 1`)
}
