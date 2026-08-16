/**
 * BurundiPay payment provider stub.
 * Full implementation pending official BurundiPay API documentation and credentials.
 */
import { Injectable, Logger, NotImplementedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  IPaymentProvider,
  InitiatePaymentParams,
  InitiatePaymentResult,
  VerifyPaymentResult,
  RefundParams,
  RefundResult,
} from './payment-provider.interface';

@Injectable()
export class BurundiPayProvider implements IPaymentProvider {
  readonly name = 'BURUNDIPAY';
  private readonly logger = new Logger(BurundiPayProvider.name);

  constructor(private configService: ConfigService) {}

  async initiatePayment(params: InitiatePaymentParams): Promise<InitiatePaymentResult> {
    // TODO: Implement when BurundiPay API credentials confirmed
    this.logger.warn('BurundiPayProvider.initiatePayment not yet implemented');
    throw new NotImplementedException(
      'BurundiPay payments not yet configured. Please use another payment method.',
    );
  }

  async verifyPayment(transactionReference: string): Promise<VerifyPaymentResult> {
    throw new NotImplementedException('BurundiPay provider not yet configured');
  }

  verifyWebhook(payload: any, signature: string): boolean {
    throw new NotImplementedException('BurundiPay provider not yet configured');
  }

  async processWebhook(payload: any): Promise<VerifyPaymentResult> {
    throw new NotImplementedException('BurundiPay provider not yet configured');
  }

  async refund(params: RefundParams): Promise<RefundResult> {
    throw new NotImplementedException('BurundiPay provider not yet configured');
  }
}
