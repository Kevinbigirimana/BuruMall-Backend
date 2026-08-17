import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { ThrottlerModule } from '@nestjs/throttler';
import { ProductsController } from '../../src/modules/products/products.controller';
import { ProductsService } from '../../src/modules/products/products.service';
import { ProductsRepository } from '../../src/modules/products/products.repository';
import { SellersRepository } from '../../src/modules/sellers/sellers.repository';
import { CategoriesRepository } from '../../src/modules/categories/categories.repository';
import { PrismaService } from '../../src/database/prisma.service';
import { AuditService } from '../../src/audit/audit.service';
import { StorageService } from '../../src/storage/storage.service';
import { GlobalExceptionFilter } from '../../src/common/filters/http-exception.filter';
import { ResponseInterceptor } from '../../src/common/interceptors/response.interceptor';
import { JwtStrategy } from '../../src/modules/auth/strategies/jwt.strategy';
import { JwtAuthGuard } from '../../src/common/guards/jwt-auth.guard';
import { RolesGuard } from '../../src/common/guards/roles.guard';
import { APP_GUARD } from '@nestjs/core';
import { MulterModule } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import jwtConfig from '../../src/config/jwt.config';
import appConfig from '../../src/config/app.config';
import { ProductStatus, Role, UserStatus } from '@prisma/client';
import Decimal from 'decimal.js';

const mockPrisma = {
  product: { findMany: jest.fn(), findUnique: jest.fn(), count: jest.fn(), create: jest.fn(), update: jest.fn() },
  productImage: { findMany: jest.fn(), create: jest.fn(), deleteMany: jest.fn(), updateMany: jest.fn() },
  inventory: { create: jest.fn(), findUnique: jest.fn() },
  seller: { findUnique: jest.fn() },
  category: { findUnique: jest.fn() },
  user: { findUnique: jest.fn() },
  $transaction: jest.fn((cb) => typeof cb === 'function' ? cb(mockPrisma) : Promise.all(cb)),
  $connect: jest.fn(),
  $disconnect: jest.fn(),
};

describe('Products Integration', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const module: TestingModule = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true, load: [jwtConfig, appConfig], envFilePath: '.env' }),
        ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
        PassportModule.register({ defaultStrategy: 'jwt' }),
        JwtModule.register({ secret: 'test-secret', signOptions: { expiresIn: '15m' } }),
        MulterModule.register({ storage: memoryStorage() }),
      ],
      controllers: [ProductsController],
      providers: [
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
        { provide: PrismaService, useValue: mockPrisma },
        { provide: AuditService, useValue: { log: jest.fn() } },
        { provide: StorageService, useValue: { uploadProductImage: jest.fn() } },
        ProductsService,
        ProductsRepository,
        SellersRepository,
        CategoriesRepository,
        JwtStrategy,
      ],
    }).compile();

    app = module.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new GlobalExceptionFilter());
    app.useGlobalInterceptors(new ResponseInterceptor());
    await app.init();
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
      id: 'uid', role: Role.CUSTOMER, status: UserStatus.ACTIVE,
      firstName: 'Jean', lastName: 'Test', phone: '+25761234567',
      phoneVerified: true, emailVerified: false,
    });
  });

  describe('GET /api/v1/products', () => {
    it('should return paginated products list', async () => {
      mockPrisma.product.findMany.mockResolvedValue([{
        id: 'prod-1', name: 'Samsung Galaxy', slug: 'samsung-galaxy',
        price: new Decimal(450000), currency: 'BIF', status: ProductStatus.ACTIVE,
        stockQuantity: 10, views: 0, sku: null, description: null,
        createdAt: new Date(), updatedAt: new Date(),
        seller: { id: 'sel-1', businessName: 'Tech Shop', city: 'Bujumbura', rating: 4.5 },
        category: { id: 'cat-1', name: 'Electronics', slug: 'electronics' },
        images: [{ id: 'img-1', url: 'https://example.com/img.jpg', altText: null, isPrimary: true, sortOrder: 0 }],
        inventory: { availableQuantity: 10, reservedQuantity: 0 },
      }]);
      mockPrisma.product.count.mockResolvedValue(1);

      const res = await request(app.getHttpServer()).get('/api/v1/products');
      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.items).toHaveLength(1);
      expect(res.body.data.meta.total).toBe(1);
    });

    it('should support pagination params', async () => {
      mockPrisma.product.findMany.mockResolvedValue([]);
      mockPrisma.product.count.mockResolvedValue(0);

      const res = await request(app.getHttpServer()).get('/api/v1/products?page=2&limit=5');
      expect(res.status).toBe(200);
      expect(res.body.data.meta.page).toBe(2);
      expect(res.body.data.meta.limit).toBe(5);
    });

    it('should return 400 for limit over 100', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/products?limit=999');
      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/v1/products/:id', () => {
    it('should return product by ID', async () => {
      const mockProduct = {
        id: 'prod-1', name: 'Test Product', slug: 'test-product',
        price: new Decimal(50000), currency: 'BIF', status: ProductStatus.ACTIVE,
        stockQuantity: 5, views: 0, sku: null, description: null,
        createdAt: new Date(), updatedAt: new Date(),
        seller: { id: 'sel-1', businessName: 'Shop', city: 'Bujumbura', rating: 4 },
        category: { id: 'cat-1', name: 'Electronics', slug: 'electronics' },
        images: [],
        inventory: { availableQuantity: 5, reservedQuantity: 0 },
      };
      mockPrisma.product.findUnique.mockResolvedValue(mockProduct);
      mockPrisma.product.update = jest.fn().mockResolvedValue(mockProduct);

      const res = await request(app.getHttpServer()).get('/api/v1/products/prod-1');
      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe('prod-1');
    });

    it('should return 404 for non-existent product', async () => {
      mockPrisma.product.findUnique.mockResolvedValue(null);
      const res = await request(app.getHttpServer()).get('/api/v1/products/non-existent');
      expect(res.status).toBe(404);
    });

    it('should return 404 for DRAFT product', async () => {
      mockPrisma.product.findUnique.mockResolvedValue({
        id: 'prod-draft', status: ProductStatus.DRAFT,
        seller: {}, category: {}, images: [], inventory: null,
        price: new Decimal(0), createdAt: new Date(), updatedAt: new Date(),
      });
      const res = await request(app.getHttpServer()).get('/api/v1/products/prod-draft');
      expect(res.status).toBe(404);
    });
  });

  describe('POST /api/v1/products', () => {
    it('should return 401 without auth token', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/products')
        .send({ name: 'Test', categoryId: 'cat-1', price: 5000, stockQuantity: 10 });
      expect(res.status).toBe(401);
    });
  });
});
