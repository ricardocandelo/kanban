import { PrismaClient } from '@prisma/client';

declare global {
  // eslint-disable-next-line no-var
  var prisma: PrismaClient | undefined;
}

export const prisma = global.prisma || new PrismaClient({
  log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
});

if (process.env.NODE_ENV !== 'production') {
  global.prisma = prisma;
}

let schemaSyncPromise: Promise<void> | null = null;

/**
 * Garantiza de forma idempotente que existan las columnas/tipos añadidos
 * para permisos por tablero y gestión dinámica de columnas cuando el
 * despliegue serverless arranca antes de ejecutar `prisma db push`.
 */
export const ensureDynamicColumnsSchema = async (): Promise<void> => {
  if (!schemaSyncPromise) {
    schemaSyncPromise = (async () => {
      const statements = [
        `ALTER TABLE "Board" ADD COLUMN IF NOT EXISTS "createdById" TEXT`,
        `CREATE INDEX IF NOT EXISTS "Board_createdById_idx" ON "Board"("createdById")`,
        `DO $$ BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM pg_constraint WHERE conname = 'Board_createdById_fkey'
          ) THEN
            ALTER TABLE "Board"
              ADD CONSTRAINT "Board_createdById_fkey"
              FOREIGN KEY ("createdById") REFERENCES "User"("id")
              ON DELETE SET NULL ON UPDATE CASCADE;
          END IF;
        END $$`,
        `ALTER TABLE "BoardMember" ADD COLUMN IF NOT EXISTS "canManageColumns" BOOLEAN NOT NULL DEFAULT false`,
        `ALTER TABLE "BoardMember" ADD COLUMN IF NOT EXISTS "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP`,
        `ALTER TYPE "ActivityAction" ADD VALUE IF NOT EXISTS 'COLUMN_UPDATED'`,
        `ALTER TYPE "ActivityAction" ADD VALUE IF NOT EXISTS 'COLUMN_DELETED'`,
      ];

      for (const sql of statements) {
        try {
          await prisma.$executeRawUnsafe(sql);
        } catch (err) {
          console.warn('[SchemaSync] Aviso ejecutando statement:', (err as any)?.message);
        }
      }
    })().catch((err) => {
      schemaSyncPromise = null;
      throw err;
    });
  }

  return schemaSyncPromise;
};
