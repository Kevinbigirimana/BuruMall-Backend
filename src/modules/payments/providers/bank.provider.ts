/**
 * Bank transfer payment provider stub.
 * Supports Burundian banks: BCB, Bancobu, Interbank, etc.
 * Full implementation pending bank API documentation and credentials.
 */
import { Injectable, Logger, NotImplementedException } from '@nestjs/common';
import {
  IPaymentProvider,
  InitiatePaymentParams,
  InitiatePaymentResult,
  VerifyPaymentResult,
  RefundParams,
  RefundResult,
} from './payment-provider.interface';

@Injectable()
export class BankProvider implements IPaymentProvider {
  readonly name = 'BANK';
  private readonly logger = new Logger(BankProvider.name);

  async initiatePayment(params: InitiatePaymentParams): Promise<InitiatePaymentResult> {
    // TODO: Implement when bank API credentials confirmed
    this.logger.warn('BankProvider.initiatePayment not yet implemented');
    throw new NotImplementedException(
      'Bank transfer payments not yet configured. Please use another payment method.',
    );
  }

  async verifyPayment(transactionReference: string): Promise<VerifyPaymentResult> {
    throw new NotImplementedException('Bank provider not yet configured');
  }

  verifyWebhook(payload: any, signature: string): boolean {
    throw new NotImplementedException('Bank provider not yet configured');
  }

  async processWebhook(payload: any): Promise<VerifyPaymentResult> {
    throw new NotImplementedException('Bank provider not yet configured');
  }

  async refund(params: RefundParams): Promise<RefundResult> {
    throw new NotImplementedException('Bank provider not yet configured');
  }
}
