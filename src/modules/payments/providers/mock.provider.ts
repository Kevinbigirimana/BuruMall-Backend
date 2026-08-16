/**
 * Mock payment provider for development and testing.
 * Simulates payment flow without hitting real APIs.
 * Replace with real providers when integration keys are available.
 */
import { Injectable, Logger } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import {
  IPaymentProvider,
  InitiatePaymentParams,
  InitiatePaymentResult,
  VerifyPaymentResult,
  RefundParams,
  RefundResult,
} from './payment-provider.interface';

@Injectable()
export class MockPaymentProvider implements IPaymentProvider {
  readonly name = 'MOCK';
  private readonly logger = new Logger(MockPaymentProvider.name);

  // In-memory store for mock transactions (dev only)
  private transactions = new Map<string, any>();

  async initiatePayment(params: InitiatePaymentParams): Promise<InitiatePaymentResult> {
    const transactionReference = `MOCK-${uuidv4().split('-')[0].toUpperCase()}`;

    this.transactions.set(transactionReference, {
      ...params,
      transactionReference,
      status: 'PENDING',
      createdAt: new Date(),
    });

    this.logger.log(`[MOCK] Payment initiated: ${transactionReference} for order ${params.orderNumber}`);

    return {
      transactionReference,
      status: 'PENDING',
      message: 'Mock payment initiated. Use /payments/mock/confirm to simulate success.',
      metadata: { mockProvider: true },
    };
  }

  async verifyPayment(transactionReference: string): Promise<VerifyPaymentResult> {
    const tx = this.transactions.get(transactionReference);

    if (!tx) {
      return {
        transactionReference,
        status: 'FAILED',
        failureReason: 'Transaction not found',
      };
    }

    return {
      transactionReference,
      status: tx.status,
      amount: tx.amount,
      currency: tx.currency,
      paidAt: tx.paidAt,
    };
  }

  verifyWebhook(payload: any, signature: string): boolean {
    // Mock always validates
    return true;
  }

  async processWebhook(payload: any): Promise<VerifyPaymentResult> {
    const { transactionReference, status } = payload;

    const tx = this.transactions.get(transactionReference);
    if (tx) {
      tx.status = status;
      if (status === 'SUCCESS') tx.paidAt = new Date();
    }

    return {
      transactionReference,
      status: status || 'PENDING',
      paidAt: status === 'SUCCESS' ? new Date() : undefined,
    };
  }

  async refund(params: RefundParams): Promise<RefundResult> {
    this.logger.log(`[MOCK] Refund processed for ${params.transactionReference}`);
    return {
      refundReference: `REFUND-${uuidv4().split('-')[0].toUpperCase()}`,
      status: 'SUCCESS',
      message: 'Mock refund processed successfully',
    };
  }

  // Dev only — simulate payment confirmation
  simulateSuccess(transactionReference: string): void {
    const tx = this.transactions.get(transactionReference);
    if (tx) {
      tx.status = 'SUCCESS';
      tx.paidAt = new Date();
    }
  }
}
