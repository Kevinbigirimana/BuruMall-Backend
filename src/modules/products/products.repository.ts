import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { ProductStatus } from '@prisma/client';
import Decimal from 'decimal.js';

const PRODUCT_SELECT = {
  id: true,
  name: true,
  slug: true,
  description: true,
  price: true,
  currency: true,
  status: true,
  stockQuantity: true,
  sku: true,
  views: true,
  createdAt: true,
  updatedAt: true,
  seller: {
    select: {
      id: true,
      businessName: true,
      city: true,
      rating: true,
    },
  },
  category: {
    select: { id: true, name: true, slug: true },
  },
  images: {
    select: { id: true, url: true, altText: true, isPrimary: true, sortOrder: true },
    orderBy: { sortOrder: 'asc' as const },
  },
  inventory: {
    select: { availableQuantity: true, reservedQuantity: true },
  },
};

@Injectable()
export class ProductsRepository {
  constructor(private prisma: PrismaService) {}

  async findActive(params: {
    skip: number;
    take: number;
    search?: string;
    categoryId?: string;
    sellerId?: string;
    minPrice?: number;
    maxPrice?: number;
  }) {
    const where: any = { status: ProductStatus.ACTIVE };

    if (params.search) {
      where.OR = [
        { name: { contains: params.search, mode: 'insensitive' } },
        { description: { contains: params.search, mode: 'insensitive' } },
      ];
    }
    if (params.categoryId) where.categoryId = params.categoryId;
    if (params.sellerId) where.sellerId = params.sellerId;
    if (params.minPrice !== undefined || params.maxPrice !== undefined) {
      where.price = {};
      if (params.minPrice !== undefined) where.price.gte = new Decimal(params.minPrice);
      if (params.maxPrice !== undefined) where.price.lte = new Decimal(params.maxPrice);
    }

    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where,
        skip: params.skip,
        take: params.take,
        select: PRODUCT_SELECT,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.product.count({ where }),
    ]);

    return { products, total };
  }

  async findById(id: string) {
    return this.prisma.product.findUnique({ where: { id }, select: PRODUCT_SELECT });
  }

  async findBySlug(slug: string) {
    return this.prisma.product.findUnique({ where: { slug }, select: PRODUCT_SELECT });
  }

  async findBySellerId(sellerId: string, params: { skip: number; take: number }) {
    const [products, total] = await this.prisma.$transaction([
      this.prisma.product.findMany({
        where: { sellerId },
        skip: params.skip,
        take: params.take,
        select: PRODUCT_SELECT,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.product.count({ where: { sellerId } }),
    ]);
    return { products, total };
  }

  async create(data: {
    sellerId: string;
    categoryId: string;
    name: string;
    slug: string;
    description?: string;
    price: number;
    currency?: string;
    stockQuantity: number;
    sku?: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({
        data: {
          sellerId: data.sellerId,
          categoryId: data.categoryId,
          name: data.name,
          slug: data.slug,
          description: data.description,
          price: new Decimal(data.price),
          currency: data.currency ?? 'BIF',
          stockQuantity: data.stockQuantity,
          sku: data.sku,
          status: ProductStatus.PENDING_APPROVAL,
        },
        select: PRODUCT_SELECT,
      });

      // Create inventory record
      await tx.inventory.create({
        data: {
          productId: product.id,
          availableQuantity: data.stockQuantity,
        },
      });

      return product;
    });
  }

  async update(id: string, data: Partial<{
    name: string;
    slug: string;
    description: string;
    price: number;
    currency: string;
    stockQuantity: number;
    sku: string;
    categoryId: string;
    status: ProductStatus;
  }>) {
    const updateData: any = { ...data };
    if (data.price !== undefined) updateData.price = new Decimal(data.price);
    return this.prisma.product.update({ where: { id }, data: updateData, select: PRODUCT_SELECT });
  }

  async updateStatus(id: string, status: ProductStatus) {
    return this.prisma.product.update({ where: { id }, data: { status }, select: PRODUCT_SELECT });
  }

  async incrementViews(id: string) {
    await this.prisma.product.update({ where: { id }, data: { views: { increment: 1 } } });
  }

  async addImage(productId: string, data: {
    url: string;
    fileId?: string;
    altText?: string;
    isPrimary?: boolean;
    sortOrder?: number;
  }) {
    // If this is primary, unset others
    if (data.isPrimary) {
      await this.prisma.productImage.updateMany({
        where: { productId },
        data: { isPrimary: false },
      });
    }
    return this.prisma.productImage.create({ data: { productId, ...data } });
  }

  async removeImage(imageId: string, productId: string) {
    return this.prisma.productImage.deleteMany({
      where: { id: imageId, productId },
    });
  }

  async getImages(productId: string) {
    return this.prisma.productImage.findMany({
      where: { productId },
      orderBy: { sortOrder: 'asc' },
    });
  }
}
