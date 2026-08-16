import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { OrderStatus } from '@prisma/client';

const ORDER_SELECT = {
  id: true,
  orderNumber: true,
  status: true,
  subtotal: true,
  deliveryFee: true,
  discount: true,
  total: true,
  currency: true,
  paymentStatus: true,
  notes: true,
  cancelReason: true,
  createdAt: true,
  updatedAt: true,
  customer: {
    select: { id: true, firstName: true, lastName: true, phone: true },
  },
  shippingAddress: true,
  items: {
    select: {
      id: true,
      quantity: true,
      unitPrice: true,
      subtotal: true,
      product: {
        select: {
          id: true,
          name: true,
          slug: true,
          images: { where: { isPrimary: true }, take: 1 },
        },
      },
      seller: {
        select: { id: true, businessName: true },
      },
    },
  },
  payment: {
    select: {
      id: true,
      status: true,
      provider: true,
      transactionReference: true,
      amount: true,
    },
  },
  delivery: {
    select: {
      id: true,
      status: true,
      type: true,
      estimatedAt: true,
      deliveredAt: true,
      courier: {
        select: {
          user: { select: { firstName: true, lastName: true, phone: true } },
        },
      },
    },
  },
};

@Injectable()
export class OrdersRepository {
  constructor(private prisma: PrismaService) {}

  async findById(id: string) {
    return this.prisma.order.findUnique({ where: { id }, select: ORDER_SELECT });
  }

  async findByOrderNumber(orderNumber: string) {
    return this.prisma.order.findUnique({ where: { orderNumber }, select: ORDER_SELECT });
  }

  async findByCustomerId(customerId: string, params: {
    skip: number;
    take: number;
    status?: OrderStatus;
  }) {
    const where: any = { customerId };
    if (params.status) where.status = params.status;

    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        skip: params.skip,
        take: params.take,
        select: ORDER_SELECT,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.order.count({ where }),
    ]);

    return { orders, total };
  }

  async findBySellerId(sellerId: string, params: {
    skip: number;
    take: number;
    status?: OrderStatus;
  }) {
    const where: any = {
      items: { some: { sellerId } },
    };
    if (params.status) where.status = params.status;

    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        skip: params.skip,
        take: params.take,
        select: ORDER_SELECT,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.order.count({ where }),
    ]);

    return { orders, total };
  }

  async findAll(params: {
    skip: number;
    take: number;
    status?: OrderStatus;
    search?: string;
  }) {
    const where: any = {};
    if (params.status) where.status = params.status;
    if (params.search) {
      where.orderNumber = { contains: params.search, mode: 'insensitive' };
    }

    const [orders, total] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        where,
        skip: params.skip,
        take: params.take,
        select: ORDER_SELECT,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.order.count({ where }),
    ]);

    return { orders, total };
  }

  async updateStatus(id: string, status: OrderStatus, cancelReason?: string) {
    return this.prisma.order.update({
      where: { id },
      data: { status, ...(cancelReason && { cancelReason }) },
      select: ORDER_SELECT,
    });
  }
}
