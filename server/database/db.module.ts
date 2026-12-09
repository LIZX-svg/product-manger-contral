import { Module, Global } from '@nestjs/common';
import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { ConfigService } from '@nestjs/config';

export const DRIZZLE_DATABASE = 'DRIZZLE_DATABASE';

@Global()
@Module({
  providers: [
    {
      provide: DRIZZLE_DATABASE,
      inject: [ConfigService],
      useFactory: async (configService: ConfigService): Promise<PostgresJsDatabase> => {
        const databaseUrl = configService.get<string>('DATABASE_URL');
        if (!databaseUrl) {
          throw new Error('DATABASE_URL environment variable is not set');
        }
        const queryClient = postgres(databaseUrl);
        await queryClient`ALTER TABLE IF EXISTS monthly_tasks ADD COLUMN IF NOT EXISTS task_name varchar(120) NOT NULL DEFAULT ''`;
        return drizzle(queryClient);
      },
    },
  ],
  exports: [DRIZZLE_DATABASE],
})
export class DbModule {}
