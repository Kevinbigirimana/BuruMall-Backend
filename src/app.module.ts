import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';

// Config
import appConfig from './config/app.config';
import jwtConfig from './config/jwt.config';
import databaseConfig from './config/database.config';
import redisConfig from './config/redis.config';
import storageConfig from './config/storage.config';
import smsConfig from './config/sms.config';
import emailConfig from './config/email.config';

// Core
import { PrismaModule } from './database/prisma.module';

// App Controller
import { AppController } from './app.controller';
import { AppService } from './app.service';

// Feature Modules
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';

@Module({
  controllers: [AppController],
  providers: [AppService],
  imports: [
    // ─── Config ───────────────────────────────────────────────
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      load: [
        appConfig,
        jwtConfig,
        databaseConfig,
        redisConfig,
        storageConfig,
        smsConfig,
        emailConfig,
      ],
    }),

    // ─── Rate Limiting ────────────────────────────────────────
    ThrottlerModule.forRoot([
      {
        ttl: parseInt(process.env.THROTTLE_TTL || '60', 10) * 1000,
        limit: parseInt(process.env.THROTTLE_LIMIT || '100', 10),
      },
    ]),

    // ─── Database ─────────────────────────────────────────────
    PrismaModule,

    // ─── Feature Modules ──────────────────────────────────────
    AuthModule,
    UsersModule,
  ],
})
export class AppModule {}
