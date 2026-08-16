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
import { AuditModule } from './audit/audit.module';
import { StorageModule } from './storage/storage.module';

// App Controller
import { AppController } from './app.controller';
import { AppService } from './app.service';

// Feature Modules
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { SellersModule } from './modules/sellers/sellers.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { ProductsModule } from './modules/products/products.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { AddressesModule } from './modules/addresses/addresses.module';
import { CartModule } from './modules/cart/cart.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { DeliveryModule } from './modules/delivery/delivery.module';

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

    // ─── Core ─────────────────────────────────────────────────
    PrismaModule,
    AuditModule,
    StorageModule,

    // ─── Feature Modules ──────────────────────────────────────
    AuthModule,
    UsersModule,
    SellersModule,
    CategoriesModule,
    ProductsModule,
    InventoryModule,
    AddressesModule,
    CartModule,
    OrdersModule,
    PaymentsModule,
    DeliveryModule,
  ],
})
export class AppModule {}
