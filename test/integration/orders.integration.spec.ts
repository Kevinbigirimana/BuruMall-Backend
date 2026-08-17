import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { ConfigModule } from '@nestjs/config';
import { JwtModule, JwtService } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerModule } from '@nestjs/throttler';
import { OrdersController } from '../../src/modules/orders/orders.controller';
import { OrdersService } from '../../src/modules/orders/orders.service';
import { OrdersRepository } from '../../src/modules/orders/orders.repository';
import { CartService } from '../../src/modules/cart/cart.service';
import { InventoryService } from '../../src/modules/inventory/inventory.service';
import { SellersRepository } from '../../src/modules/sellers/sellers.repository';
import { PrismaService } from '../../src/database/prisma.service';
import { AuditService } from '../../src/audit/audit.service';
import { GlobalExceptionFilter } from '../../src/common/filters/http-exception.filter';
import { ResponseInterceptor } from '../../src/common/interceptors/response.interceptor';
import { JwtStrategy } from '../../src/modules/auth/strategies/jwt.strategy';
import { JwtAuthGuard } from '../../src/common/guards/jwt-auth.guard';
import { RolesGuard } from '../../src/common/guards/roles.guard';
import { APP_GUARD } from '@nestjs/core';
import jwtConfig from '../../src/config/jwt.config';
import appConfig from '../../src/config/app.config';
import { OrderStatus, Role, UserStatus } from '@prisma/client';
import Decimal from 'decimal.js';

const mockPrisma = {
  order: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn(), create: jest.fn(), update: jest.fn() },
  cartItem: { deleteMany: jest.fn() },
  cart: { findUnique: jest.fn() },
  address: { findFirst: jest.fn() },
  inventory: { findUnique: jest.fn(), update: jest.fn() },
  delivery: { create: jest.fn() },
  seller: { findUnique: jest.fn() },
  product: { findFirst: jest.fn() },
  user: { findUnique: jest.fn() },
  $transaction: jest.fn((cb) => typeof cb === 'function' ? cb(mockPrisma) : Promise.all(cb)),
  $connect: jest.fn(),
  $disconnect: jest.fn(),
};

describe('Orders Integration', () => {
  let app: INestApplication;
  let jwtService: JwtService;

  function generateToken(userId: string, role: Role): string {
    return jwtService.sign({ sub: userId, phone: '+25761234567', role });
  }

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, load: [jwtConfig, appConfig], envFilePath: '.env' }),
        ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({ secret: 'test-secret', signOptions: { expiresIn: '15m' } }),
      ],
      controllers: [OrdersController],
      providers: [
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: { log: jest.fn() } },
        OrdersService,
        OrdersRepository,
        CartService,
        InventoryService,
        SellersRepository,
        JwtStrategy,
      ],
    }).compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new GlobalExceptionFilter());
    app.useGlobalInterceptors(new ResponseInterceptor());
    await app.init();

    jwtService = module.get<JwtService>(JwtService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    mockPrisma.$transaction.mockImplementation((cb) =>
      typeof cb === 'function' ? cb(mockPrisma) : Promise.all(cb),
    );
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'customer-1', role: Role.CUSTOMER, status: UserStatus.ACTIVE,
      firstName: 'Jean', lastName: 'Test', phone: '+25761234567',
      phoneVerified: true, emailVerified: false,
    });
  });

  describe('GET /api/v1/orders/my', () => {
    it('should return 401 without token', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/orders/my');
      expect(res.status).toBe(401);
    });

    it('should return customer orders', async () => {
      const token = generateToken('customer-1', Role.CUSTOMER);
      mockPrisma.order.findMany.mockResolvedValue([{
        id: 'order-1', orderNumber: 'BUR-20260815-ABC12',
        status: OrderStatus.PAID, total: new Decimal(52000), currency: 'BIF',
        subtotal: new Decimal(50000), deliveryFee: new Decimal(2000),
        discount: new Decimal(0), paymentStatus: 'INITIATED',
        notes: null, cancelReason: null,
        customer: { id: 'customer-1', firstName: 'Jean', lastName: 'Test', phone: '+25761234567' },
        shippingAddress: {}, items: [], payment: null, delivery: null,
        createdAt: new Date(), updatedAt: new Date(),
      }]);
      mockPrisma.order.count.mockResolvedValue(1);

      const res = await request(app.getHttpServer())
        .get('/api/v1/orders/my')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.items).toHaveLength(1);
    });
  });

  describe('POST /api/v1/orders/my/:id/cancel', () => {
    it('should allow customer to cancel PENDING order', async () => {
      const token = generateToken('customer-1', Role.CUSTOMER);

      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-1', orderNumber: 'BUR-20260815-XYZ99',
        status: OrderStatus.PENDING,
        customer: { id: 'customer-1', firstName: 'Jean', lastName: 'Test', phone: '+25761234567' },
        items: [{ productId: 'prod-1', quantity: 2, seller: { id: 'sel-1' } }],
        payment: null, delivery: null, shippingAddress: {},
        createdAt: new Date(), updatedAt: new Date(),
      });
      mockPrisma.order.update.mockResolvedValue({
        id: 'order-1', status: OrderStatus.CANCELLED,
        customer: { id: 'customer-1', firstName: 'Jean', lastName: 'Test', phone: '+25761234567' },
        items: [], payment: null, delivery: null, shippingAddress: {},
      });
      mockPrisma.inventory.findUnique.mockResolvedValue({
        productId: 'prod-1', availableQuantity: 8, reservedQuantity: 2,
      });
      mockPrisma.inventory.update.mockResolvedValue({});

      const res = await request(app.getHttpServer())
        .post('/api/v1/orders/my/order-1/cancel')
        .set('Authorization', `Bearer ${token}`)
        .send({});

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    });

    it('should return 403 when cancelling someone elses order', async () => {
      const token = generateToken('customer-1', Role.CUSTOMER);

      mockPrisma.order.findUnique.mockResolvedValue({
        id: 'order-2', status: OrderStatus.PENDING,
        customer: { id: 'other-customer', firstName: 'Other', lastName: 'User', phone: '+257' },
        items: [], payment: null, delivery: null, shippingAddress: {},
      });

      const res = await request(app.getHttpServer())
        .post('/api/v1/orders/my/order-2/cancel')
        .set('Authorization', `Bearer ${token}`)
        .send({});

      expect(res.status).toBe(403);
    });
  });

  describe('GET /api/v1/orders/admin', () => {
    it('should return 403 for CUSTOMER', async () => {
      const token = generateToken('customer-1', Role.CUSTOMER);
      const res = await request(app.getHttpServer())
        .get('/api/v1/orders/admin')
        .set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(403);
    });

    it('should return orders for ADMIN', async () => {
      mockPrisma.user.findUnique.mockResolvedValue({
        id: 'admin-1', role: Role.ADMIN, status: UserStatus.ACTIVE,
        firstName: 'Admin', lastName: 'User', phone: '+25761111111',
        phoneVerified: true, emailVerified: false,
      });
      const adminToken = generateToken('admin-1', Role.ADMIN);
      mockPrisma.order.findMany.mockResolvedValue([]);
      mockPrisma.order.count.mockResolvedValue(0);

      const res = await request(app.getHttpServer())
        .get('/api/v1/orders/admin')
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(200);
      expect(res.body.data.items).toHaveLength(0);
    });
  });
});
