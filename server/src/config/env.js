import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(5000),
  CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  COOKIE_SAME_SITE: z.enum(['lax', 'none']).default('lax'),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev-only-campusos-access-secret-change-in-prod'),
  JWT_REFRESH_SECRET: z.string().min(16).default('dev-only-campusos-refresh-secret-change-in-prod'),
  ACCESS_TOKEN_TTL: z.string().default('15m'),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),
  GOOGLE_CLIENT_ID: z.string().optional().default(''),
  STORAGE_DRIVER: z.enum(['local', 'cloudinary']).default('local'),
  UPLOAD_DIR: z.string().default('uploads'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid server environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

if (parsed.data.NODE_ENV === 'production') {
  const { JWT_ACCESS_SECRET, JWT_REFRESH_SECRET } = parsed.data;
  if (
    JWT_ACCESS_SECRET.includes('replace-with') ||
    JWT_ACCESS_SECRET.includes('dev-only') ||
    JWT_ACCESS_SECRET.length < 32 ||
    JWT_REFRESH_SECRET.includes('replace-with') ||
    JWT_REFRESH_SECRET.includes('dev-only') ||
    JWT_REFRESH_SECRET.length < 32
  ) {
    console.error(
      'Production requires strong JWT_ACCESS_SECRET and JWT_REFRESH_SECRET (>= 32 chars).'
    );
    process.exit(1);
  }
}

export const env = parsed.data;
