import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { getPaginationParams, buildPaginationMeta, PaginationDto } from '../../common/dto/pagination.dto';
import { AuditAction, OrderStatus, PaymentStatus, ProductStatus, SellerVerificationStatus, UserStatus } from '@prisma/client';

@Injectable()
export class AdminService {
  constructor(private prisma: PrismaService) {}

  // ─── Dashboard summary ────────────────────────────────────────

  async getDashboardStats() {
    const [
      totalUsers,
      totalSellers,
      pendingSellers,
      totalProducts,
      pendingProducts,
      totalOrders,
      todayOrders,
      totalRevenue,
      pendingDeliveries,
    ] = await this.prisma.$transaction([
      this.prisma.user.count(),
      this.prisma.seller.count({ where: { verificationStatus: SellerVerificationStatus.VERIFIED } }),
      this.prisma.seller.count({ where: { verificationStatus: SellerVerificationStatus.PENDING } }),
      this.prisma.product.count({ where: { status: ProductStatus.ACTIVE } }),
      this.prisma.product.count({ where: { status: ProductStatus.PENDING_APPROVAL } }),
      this.prisma.order.count(),
      this.prisma.order.count({
        where: {
          createdAt: {
            gte: new Date(new Date().setHours(0, 0, 0, 0)),
          },
        },
      }),
      this.prisma.payment.aggregate({
        where: { status: PaymentStatus.SUCCESS },
        _sum: { amount: true },
      }),
      this.prisma.delivery.count({
        where: { status: { in: ['PENDING', 'ASSIGNED'] as any } },
      }),
    ]);

    const ordersByStatus = await this.prisma.order.groupBy({
      by: ['status'],
      _count: { id: true },
    });

    return {
      users: { total: totalUsers },
      sellers: {
        verified: totalSellers,
        pendingVerification: pendingSellers,
      },
      products: {
        active: totalProducts,
        pendingApproval: pendingProducts,
      },
      orders: {
        total: totalOrders,
        today: todayOrders,
        byStatus: ordersByStatus.map((s) => ({
          status: s.status,
          count: s._count.id,
        })),
      },
      revenue: {
        total: totalRevenue._sum.amount ?? 0,
        currency: 'BIF',
      },
      deliveries: {
        pending: pendingDeliveries,
      },
    };
  }

  // ─── Audit logs ───────────────────────────────────────────────

  async getAuditLogs(
    pagination: PaginationDto,
    filters: { entity?: string; action?: AuditAction; actor?: string },
  ) {
    const { skip, take } = getPaginationParams(pagination);

    const where: any = {};
    if (filters.entity) where.entity = filters.entity;
    if (filters.action) where.action = filters.action;
    if (filters.actor) where.actor = { contains: filters.actor };

    const [logs, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return {
      items: logs,
      meta: buildPaginationMeta(total, pagination.page || 1, pagination.limit || 20),
    };
  }

  // ─── Revenue report ───────────────────────────────────────────

  async getRevenueReport(from: string, to: string) {
    const fromDate = new Date(from);
    const toDate = new Date(to);

    const [totalRevenue, orderCount, dailyBreakdown] = await this.prisma.$transaction([
      this.prisma.payment.aggregate({
        where: {
          status: PaymentStatus.SUCCESS,
          createdAt: { gte: fromDate, lte: toDate },
        },
        _sum: { amount: true },
        _count: { id: true },
      }),
      this.prisma.order.count({
        where: {
          status: OrderStatus.COMPLETED,
          createdAt: { gte: fromDate, lte: toDate },
        },
      }),
      this.prisma.payment.findMany({
        where: {
          status: PaymentStatus.SUCCESS,
          createdAt: { gte: fromDate, lte: toDate },
        },
        select: { amount: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    return {
      period: { from, to },
      totalRevenue: totalRevenue._sum.amount ?? 0,
      totalPayments: totalRevenue._count.id,
      completedOrders: orderCount,
      currency: 'BIF',
      dailyBreakdown,
    };
  }

  // ─── Pending items requiring action ──────────────────────────

  async getPendingActions() {
    const [pendingSellers, pendingProducts, pendingReviews] = await this.prisma.$transaction([
      this.prisma.seller.findMany({
        where: { verificationStatus: SellerVerificationStatus.PENDING },
        include: {
          user: { select: { firstName: true, lastName: true, phone: true } },
        },
        orderBy: { createdAt: 'asc' },
        take: 10,
      }),
      this.prisma.product.findMany({
        where: { status: ProductStatus.PENDING_APPROVAL },
        include: {
          seller: { select: { businessName: true } },
          category: { select: { name: true } },
        },
        orderBy: { createdAt: 'asc' },
        take: 10,
      }),
      this.prisma.review.findMany({
        where: { status: 'PENDING' as any },
        include: {
          customer: { select: { firstName: true, lastName: true } },
          product: { select: { name: true } },
        },
        orderBy: { createdAt: 'asc' },
        take: 10,
      }),
    ]);

    return { pendingSellers, pendingProducts, pendingReviews };
  }
}
