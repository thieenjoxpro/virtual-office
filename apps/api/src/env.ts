import { config } from 'dotenv';
import { resolve } from 'node:path';
import { z } from 'zod';

// Load the monorepo root .env (apps/api/src -> ../../.env), then a local one if present.
config({ path: resolve(__dirname, '../../../.env') });
config();

const EnvSchema = z.object({
  DATABASE_URL: z.string().min(1),
  INGEST_TOKEN: z.string().min(1).default('change-me'),
  /** Hosting platforms (Render, Railway…) inject PORT; it wins over API_PORT. */
  PORT: z.coerce.number().int().positive().optional(),
  API_PORT: z.coerce.number().int().positive().default(3001),
  /** Built web app served by the API in production (single URL). Auto-detected when unset. */
  WEB_DIST: z.string().optional(),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
});

export type Env = z.infer<typeof EnvSchema>;
export const env: Env = EnvSchema.parse(process.env);
export const listenPort: number = env.PORT ?? env.API_PORT;
