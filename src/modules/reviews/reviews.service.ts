import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { getPaginationParams, buildPaginationMeta, PaginationDto } from '../../common/dto/pagination.dto';
import { AuditAction, OrderStatus, ReviewStatus } from '@prisma/client';

@Injectable()
export class ReviewsService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
  ) {}

  // ─── Submit review (verified purchase only) ───────────────────

  async createReview(userId: string, dto: CreateReviewDto) {
    // 1. Verify the order belongs to this customer and is DELIVERED/COMPLETED
    const order = await this.prisma.order.findFirst({
      where: {
        id: dto.orderId,
        customerId: userId,
        status: { in: [OrderStatus.DELIVERED, OrderStatus.COMPLETED] },
      },
      include: {
        items: { include: { seller: true } },
      },
    });

    if (!order) {
      throw new BadRequestException(
        'You can only review products from your delivered orders',
      );
    }

    // 2. Verify the product was in that order
    const orderItem = order.items.find((item) => item.productId === dto.productId);
    if (!orderItem) {
      throw new BadRequestException('This product was not part of the specified order');
    }

    // 3. Prevent duplicate reviews
    const existing = await this.prisma.review.findFirst({
      where: {
        customerId: userId,
        productId: dto.productId,
        orderId: dto.orderId,
      },
    });

    if (existing) {
      throw new ConflictException('You have already reviewed this product for this order');
    }

    // 4. Create review
    const review = await this.prisma.review.create({
      data: {
        customerId: userId,
        productId: dto.productId,
        sellerId: orderItem.sellerId,
        orderId: dto.orderId,
        rating: dto.rating,
        comment: dto.comment,
        status: ReviewStatus.APPROVED, // Auto-approve for MVP; add moderation queue later
      },
    });

    // 5. Update seller rating (recalculate average)
    await this.recalculateSellerRating(orderItem.sellerId);

    return review;
  }

  // ─── Public review queries ────────────────────────────────────

  async getProductReviews(productId: string, pagination: PaginationDto) {
    const where = { productId, status: ReviewStatus.APPROVED };
    const { skip, take } = getPaginationParams(pagination);

    const [reviews, total] = await this.prisma.$transaction([
      this.prisma.review.findMany({
        where,
        skip,
        take,
        include: {
          customer: { select: { firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.review.count({ where }),
    ]);

    // Aggregate rating stats
    const stats = await this.prisma.review.aggregate({
      where,
      _avg: { rating: true },
      _count: { rating: true },
    });

    return {
      items: reviews,
      meta: buildPaginationMeta(total, pagination.page || 1, pagination.limit || 20),
      stats: {
        averageRating: stats._avg.rating ? Math.round(stats._avg.rating * 10) / 10 : 0,
        totalReviews: stats._count.rating,
      },
    };
  }

  async getSellerReviews(sellerId: string, pagination: PaginationDto) {
    const where = { sellerId, status: ReviewStatus.APPROVED };
    const { skip, take } = getPaginationParams(pagination);

    const [reviews, total] = await this.prisma.$transaction([
      this.prisma.review.findMany({
        where,
        skip,
        take,
        include: {
          customer: { select: { firstName: true, lastName: true } },
          product: { select: { id: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.review.count({ where }),
    ]);

    const stats = await this.prisma.review.aggregate({
      where,
      _avg: { rating: true },
      _count: { rating: true },
    });

    return {
      items: reviews,
      meta: buildPaginationMeta(total, pagination.page || 1, pagination.limit || 20),
      stats: {
        averageRating: stats._avg.rating ? Math.round(stats._avg.rating * 10) / 10 : 0,
        totalReviews: stats._count.rating,
      },
    };
  }

  // ─── Admin ────────────────────────────────────────────────────

  async removeReview(adminId: string, reviewId: string) {
    const review = await this.prisma.review.findUnique({ where: { id: reviewId } });
    if (!review) throw new NotFoundException('Review not found');

    await this.prisma.review.update({
      where: { id: reviewId },
      data: { status: ReviewStatus.REJECTED },
    });

    await this.recalculateSellerRating(review.sellerId);

    await this.auditService.log({
      actor: adminId,
      action: AuditAction.REVIEW_REMOVED,
      entity: 'Review',
      entityId: reviewId,
      metadata: { productId: review.productId, sellerId: review.sellerId },
    });

    return { message: 'Review removed successfully' };
  }

  // ─── Internal: recalculate seller rating ─────────────────────

  private async recalculateSellerRating(sellerId: string) {
    const result = await this.prisma.review.aggregate({
      where: { sellerId, status: ReviewStatus.APPROVED },
      _avg: { rating: true },
    });

    await this.prisma.seller.update({
      where: { id: sellerId },
      data: { rating: result._avg.rating ?? 0 },
    });
  }
}
