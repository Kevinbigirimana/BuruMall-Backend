import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { MockPaymentProvider } from './providers/mock.provider';
import { MobileMoneyProvider } from './providers/mobile-money.provider';
import { BankProvider } from './providers/bank.provider';
import { BurundiPayProvider } from './providers/burundipay.provider';
import { IPaymentProvider } from './providers/payment-provider.interface';
import { InitiatePaymentDto } from './dto/initiate-payment.dto';
import { RefundPaymentDto } from './dto/refund-payment.dto';
import { OrderStatus, PaymentProvider, PaymentStatus, AuditAction } from '@prisma/client';
import Decimal from 'decimal.js';

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  private readonly providers: Record<string, IPaymentProvider>;

  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
    private mockProvider: MockPaymentProvider,
    private mobileMoneyProvider: MobileMoneyProvider,
    private bankProvider: BankProvider,
    private burundiPayProvider: BurundiPayProvider,
  ) {
    this.providers = {
      [PaymentProvider.MOCK]: mockProvider,
      [PaymentProvider.MOBILE_MONEY]: mobileMoneyProvider,
      [PaymentProvider.BANK]: bankProvider,
      [PaymentProvider.BURUNDIPAY]: burundiPayProvider,
    };
  }

  private getProvider(providerName: PaymentProvider): IPaymentProvider {
    const provider = this.providers[providerName];
    if (!provider) {
      throw new BadRequestException(`Payment provider ${providerName} is not supported`);
    }
    return provider;
  }

  // ─── Initiate Payment ─────────────────────────────────────────

  async initiatePayment(userId: string, dto: InitiatePaymentDto) {
    const order = await this.prisma.order.findUnique({
      where: { id: dto.orderId },
      include: { payment: true, customer: true },
    });

    if (!order) throw new NotFoundException('Order not found');
    if (order.customerId !== userId) throw new ForbiddenException('Access denied');

    if (
      order.status !== OrderStatus.PENDING &&
      order.status !== OrderStatus.PAYMENT_PENDING
    ) {
      throw new BadRequestException(
        `Order cannot be paid at status: ${order.status}`,
      );
    }

    // Don't allow double payment
    if (
      order.payment &&
      order.payment.status === PaymentStatus.SUCCESS
    ) {
      throw new BadRequestException('This order has already been paid');
    }

    const provider = this.getProvider(dto.provider);

    const result = await provider.initiatePayment({
      orderId: order.id,
      orderNumber: order.orderNumber,
      amount: new Decimal(order.total).toNumber(),
      currency: order.currency,
      phoneNumber: dto.phoneNumber,
      customerName: `${order.customer.firstName} ${order.customer.lastName}`,
      description: `Payment for order ${order.orderNumber}`,
    });

    // Upsert payment record
    const payment = await this.prisma.payment.upsert({
      where: { orderId: order.id },
      create: {
        orderId: order.id,
        status: PaymentStatus.PENDING,
        provider: dto.provider,
        transactionReference: result.transactionReference,
        amount: order.total,
        currency: order.currency,
        phoneNumber: dto.phoneNumber,
        metadata: result.metadata ?? {},
      },
      update: {
        status: PaymentStatus.PENDING,
        provider: dto.provider,
        transactionReference: result.transactionReference,
        phoneNumber: dto.phoneNumber,
        metadata: result.metadata ?? {},
      },
    });

    // Move order to PAYMENT_PENDING
    await this.prisma.order.update({
      where: { id: order.id },
      data: { status: OrderStatus.PAYMENT_PENDING },
    });

    await this.auditService.log({
      actor: userId,
      action: AuditAction.PAYMENT_INITIATED,
      entity: 'Payment',
      entityId: payment.id,
      metadata: {
        orderId: order.id,
        provider: dto.provider,
        reference: result.transactionReference,
      },
    });

    return {
      payment,
      transactionReference: result.transactionReference,
      redirectUrl: result.redirectUrl,
      ussdCode: result.ussdCode,
      message: result.message,
    };
  }

  // ─── Get Payment Status ───────────────────────────────────────

  async getPaymentStatus(userId: string, orderId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { orderId },
      include: { order: { select: { customerId: true, orderNumber: true } } },
    });

    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.order.customerId !== userId) throw new ForbiddenException('Access denied');

    return payment;
  }

  // ─── Webhook Handler ──────────────────────────────────────────
  // IMPORTANT: Payment is confirmed ONLY via verified webhook — never via frontend

  async handleWebhook(providerName: string, payload: any, signature: string) {
    const providerKey = providerName.toUpperCase() as PaymentProvider;
    const provider = this.getProvider(providerKey);

    // Verify webhook signature first
    const isValid = provider.verifyWebhook(payload, signature);
    if (!isValid) {
      this.logger.warn(`Invalid webhook signature from provider: ${providerName}`);
      throw new UnauthorizedException('Invalid webhook signature');
    }

    const result = await provider.processWebhook(payload);

    const payment = await this.prisma.payment.findUnique({
      where: { transactionReference: result.transactionReference },
      include: { order: { include: { items: true } } },
    });

    if (!payment) {
      this.logger.warn(`Webhook received for unknown transaction: ${result.transactionReference}`);
      return { received: true };
    }

    // Map provider status to our PaymentStatus
    const paymentStatus =
      result.status === 'SUCCESS'
        ? PaymentStatus.SUCCESS
        : result.status === 'FAILED'
        ? PaymentStatus.FAILED
        : result.status === 'CANCELLED'
        ? PaymentStatus.CANCELLED
        : PaymentStatus.PENDING;

    await this.prisma.$transaction(async (tx) => {
      // Update payment record
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: paymentStatus,
          metadata: {
            ...(payment.metadata as Record<string, unknown>),
            webhookResult: result as unknown as Record<string, unknown>,
          } as any,
          ...(result.failureReason && { failureReason: result.failureReason }),
        },
      });

      // Update order status based on payment outcome
      if (paymentStatus === PaymentStatus.SUCCESS) {
        await tx.order.update({
          where: { id: payment.orderId },
          data: {
            status: OrderStatus.PAID,
            paymentStatus: PaymentStatus.SUCCESS,
          },
        });
      } else if (paymentStatus === PaymentStatus.FAILED) {
        await tx.order.update({
          where: { id: payment.orderId },
          data: {
            status: OrderStatus.PAYMENT_FAILED,
            paymentStatus: PaymentStatus.FAILED,
          },
        });
      }
    });

    const auditAction =
      paymentStatus === PaymentStatus.SUCCESS
        ? AuditAction.PAYMENT_SUCCESS
        : AuditAction.PAYMENT_FAILED;

    await this.auditService.log({
      actor: 'WEBHOOK',
      action: auditAction,
      entity: 'Payment',
      entityId: payment.id,
      metadata: { provider: providerName, status: paymentStatus },
    });

    this.logger.log(
      `Webhook processed: ${result.transactionReference} → ${paymentStatus}`,
    );

    return { received: true };
  }

  // ─── Refund ───────────────────────────────────────────────────

  async refundPayment(adminId: string, orderId: string, dto: RefundPaymentDto) {
    const payment = await this.prisma.payment.findUnique({
      where: { orderId },
      include: { order: true },
    });

    if (!payment) throw new NotFoundException('Payment not found');
    if (payment.status !== PaymentStatus.SUCCESS) {
      throw new BadRequestException('Only successful payments can be refunded');
    }

    const provider = this.getProvider(payment.provider as PaymentProvider);
    const refundAmount = dto.amount ?? new Decimal(payment.amount).toNumber();

    const result = await provider.refund({
      transactionReference: payment.transactionReference!,
      amount: refundAmount,
      reason: dto.reason,
    });

    if (result.status === 'SUCCESS') {
      await this.prisma.$transaction(async (tx) => {
        await tx.payment.update({
          where: { id: payment.id },
          data: { status: PaymentStatus.REFUNDED },
        });
        await tx.order.update({
          where: { id: orderId },
          data: {
            status: OrderStatus.REFUNDED,
            paymentStatus: PaymentStatus.REFUNDED,
          },
        });
      });

      await this.auditService.log({
        actor: adminId,
        action: AuditAction.REFUND_ISSUED,
        entity: 'Payment',
        entityId: payment.id,
        metadata: { amount: refundAmount, reason: dto.reason, refundRef: result.refundReference },
      });
    }

    return result;
  }

  // ─── Dev only: simulate payment success ───────────────────────

  async mockConfirm(transactionReference: string) {
    if (process.env.NODE_ENV === 'production') {
      throw new ForbiddenException('Not available in production');
    }

    this.mockProvider.simulateSuccess(transactionReference);

    // Directly confirm the payment in DB (simulates webhook)
    return this.handleWebhook('MOCK', {
      transactionReference,
      status: 'SUCCESS',
    }, 'mock-signature');
  }
}
