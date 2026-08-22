import { Processor, Process } from '@nestjs/bull';
import type { Job } from 'bull';
import { Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { NotificationChannel, NotificationStatus } from '@prisma/client';

@Processor('notifications')
export class NotificationsProcessor {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(private prisma: PrismaService) {}

  @Process('send')
  async handleSend(job: Job<{
    userId: string;
    channel: NotificationChannel;
    title: string;
    body: string;
    metadata?: Record<string, any>;
  }>) {
    const { userId, channel, title, body, metadata } = job.data;

    try {
      // Save to DB for in-app notifications
      await this.prisma.notification.create({
        data: {
          userId,
          channel,
          title,
          body,
          metadata: metadata ?? {},
          status: NotificationStatus.SENT,
        },
      });

      // Channel-specific dispatching
      switch (channel) {
        case NotificationChannel.SMS:
          await this.sendSms(userId, body);
          break;
        case NotificationChannel.EMAIL:
          await this.sendEmail(userId, title, body);
          break;
        case NotificationChannel.WHATSAPP:
          await this.sendWhatsApp(userId, body);
          break;
        case NotificationChannel.IN_APP:
          // Already saved to DB above
          break;
        default:
          break;
      }

      this.logger.log(`Notification sent: ${channel} to user ${userId}`);
    } catch (error) {
      this.logger.error(`Failed to process notification job: ${error.message}`);
      throw error; // Allows BullMQ retry
    }
  }

  private async sendSms(userId: string, message: string) {
    // TODO: Implement when SMS provider (Africa's Talking) is configured
    this.logger.debug(`[SMS PLACEHOLDER] To user ${userId}: ${message}`);
  }

  private async sendEmail(userId: string, subject: string, body: string) {
    // TODO: Implement when email provider (SMTP/SendGrid) is configured
    this.logger.debug(`[EMAIL PLACEHOLDER] To user ${userId}: ${subject}`);
  }

  private async sendWhatsApp(userId: string, message: string) {
    // TODO: Implement when WhatsApp Business API is configured
    this.logger.debug(`[WHATSAPP PLACEHOLDER] To user ${userId}: ${message}`);
  }
}
