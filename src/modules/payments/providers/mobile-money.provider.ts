/**
 * Mobile Money payment provider stub.
 * Burundi mobile money operators: Lumicash (Lumitel), Ecocash (Econet), etc.
 * Full implementation pending official API credentials and documentation.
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
export class MobileMoneyProvider implements IPaymentProvider {
  readonly name = 'MOBILE_MONEY';
  private readonly logger = new Logger(MobileMoneyProvider.name);

  constructor(private configService: ConfigService) {}

  async initiatePayment(params: InitiatePaymentParams): Promise<InitiatePaymentResult> {
    // TODO: Implement when Lumicash/Ecocash API credentials confirmed
    this.logger.warn('MobileMoneyProvider.initiatePayment not yet implemented');
    throw new NotImplementedException(
      'Mobile Money payments not yet configured. Please use another payment method.',
    );
  }

  async verifyPayment(transactionReference: string): Promise<VerifyPaymentResult> {
    throw new NotImplementedException('Mobile Money provider not yet configured');
  }

  verifyWebhook(payload: any, signature: string): boolean {
    throw new NotImplementedException('Mobile Money provider not yet configured');
  }

  async processWebhook(payload: any): Promise<VerifyPaymentResult> {
    throw new NotImplementedException('Mobile Money provider not yet configured');
  }

  async refund(params: RefundParams): Promise<RefundResult> {
    throw new NotImplementedException('Mobile Money provider not yet configured');
  }
}
