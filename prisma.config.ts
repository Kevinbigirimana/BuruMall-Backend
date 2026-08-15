import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    // Using session pooler for both migrations and runtime (direct connection blocked by Supabase free tier)
    url: process.env.DATABASE_URL as string,
  },
});
