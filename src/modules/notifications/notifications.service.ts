import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import type { Queue } from 'bull';
import { PrismaService } from '../../database/prisma.service';
import { NotificationChannel } from '@prisma/client';
import { getPaginationParams, buildPaginationMeta, PaginationDto } from '../../common/dto/pagination.dto';

export interface SendNotificationParams {
  userId: string;
  channel: NotificationChannel;
  title: string;
  body: string;
  metadata?: Record<string, any>;
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private prisma: PrismaService,
    @InjectQueue('notifications') private notificationsQueue: Queue,
  ) {}

  // ─── Queue notification (non-blocking) ───────────────────────

  async send(params: SendNotificationParams): Promise<void> {
    try {
      await this.notificationsQueue.add('send', params, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: true,
        removeOnFail: false,
      });
    } catch (error) {
      // Never block main flow for notification failures
      this.logger.error(`Failed to queue notification: ${error.message}`);
    }
  }

  // ─── Convenience senders ──────────────────────────────────────

  async sendOrderPlaced(userId: string, orderNumber: string) {
    await this.send({
      userId,
      channel: NotificationChannel.IN_APP,
      title: 'Order Placed',
      body: `Your order ${orderNumber} has been placed successfully.`,
      metadata: { event: 'ORDER_PLACED', orderNumber },
    });
  }

  async sendPaymentSuccess(userId: string, orderNumber: string) {
    await this.send({
      userId,
      channel: NotificationChannel.IN_APP,
      title: 'Payment Confirmed',
      body: `Payment for order ${orderNumber} was successful.`,
      metadata: { event: 'PAYMENT_SUCCESS', orderNumber },
    });
  }

  async sendPaymentFailed(userId: string, orderNumber: string) {
    await this.send({
      userId,
      channel: NotificationChannel.IN_APP,
      title: 'Payment Failed',
      body: `Payment for order ${orderNumber} failed. Please try again.`,
      metadata: { event: 'PAYMENT_FAILED', orderNumber },
    });
  }

  async sendSellerConfirmed(userId: string, orderNumber: string) {
    await this.send({
      userId,
      channel: NotificationChannel.IN_APP,
      title: 'Order Confirmed',
      body: `Seller has confirmed your order ${orderNumber}.`,
      metadata: { event: 'SELLER_CONFIRMED', orderNumber },
    });
  }

  async sendCourierAssigned(userId: string, orderNumber: string) {
    await this.send({
      userId,
      channel: NotificationChannel.IN_APP,
      title: 'Courier Assigned',
      body: `A courier has been assigned to deliver your order ${orderNumber}.`,
      metadata: { event: 'COURIER_ASSIGNED', orderNumber },
    });
  }

  async sendOrderPickedUp(userId: string, orderNumber: string) {
    await this.send({
      userId,
      channel: NotificationChannel.IN_APP,
      title: 'Order Picked Up',
      body: `Your order ${orderNumber} has been picked up by the courier.`,
      metadata: { event: 'ORDER_PICKED_UP', orderNumber },
    });
  }

  async sendOutForDelivery(userId: string, orderNumber: string) {
    await this.send({
      userId,
      channel: NotificationChannel.IN_APP,
      title: 'Out for Delivery',
      body: `Your order ${orderNumber} is out for delivery. Expect it soon!`,
      metadata: { event: 'OUT_FOR_DELIVERY', orderNumber },
    });
  }

  async sendOrderDelivered(userId: string, orderNumber: string) {
    await this.send({
      userId,
      channel: NotificationChannel.IN_APP,
      title: 'Order Delivered',
      body: `Your order ${orderNumber} has been delivered. Enjoy!`,
      metadata: { event: 'ORDER_DELIVERED', orderNumber },
    });
  }

  async sendRefundProcessed(userId: string, orderNumber: string) {
    await this.send({
      userId,
      channel: NotificationChannel.IN_APP,
      title: 'Refund Processed',
      body: `Your refund for order ${orderNumber} has been processed.`,
      metadata: { event: 'REFUND_PROCESSED', orderNumber },
    });
  }

  async sendSellerNewOrder(sellerId: string, orderNumber: string) {
    // sellerId here is the seller's userId
    await this.send({
      userId: sellerId,
      channel: NotificationChannel.IN_APP,
      title: 'New Order Received',
      body: `You have a new order: ${orderNumber}. Please confirm it.`,
      metadata: { event: 'NEW_ORDER', orderNumber },
    });
  }

  // ─── In-app notification queries ─────────────────────────────

  async getMyNotifications(userId: string, pagination: PaginationDto) {
    const { skip, take } = getPaginationParams(pagination);
    const where = { userId };

    const [notifications, total, unreadCount] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: { userId, isRead: false } }),
    ]);

    return {
      items: notifications,
      meta: buildPaginationMeta(total, pagination.page || 1, pagination.limit || 20),
      unreadCount,
    };
  }

  async markAsRead(userId: string, notificationId: string) {
    return this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { isRead: true },
    });
  }

  async markAllAsRead(userId: string) {
    await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: { isRead: true },
    });
    return { message: 'All notifications marked as read' };
  }
}
