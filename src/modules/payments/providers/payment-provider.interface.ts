/**
 * Payment provider abstraction.
 * Every payment provider (Mobile Money, Bank, BurundiPay) implements this interface.
 * The order system only talks to this interface — never directly to a provider.
 */

export interface InitiatePaymentParams {
  orderId: string;
  orderNumber: string;
  amount: number;
  currency: string;
  phoneNumber?: string;
  customerName?: string;
  description?: string;
  metadata?: Record<string, any>;
}

export interface InitiatePaymentResult {
  transactionReference: string;
  providerReference?: string;
  status: 'PENDING' | 'SUCCESS' | 'FAILED';
  redirectUrl?: string;
  ussdCode?: string;
  message?: string;
  metadata?: Record<string, any>;
}

export interface VerifyPaymentResult {
  transactionReference: string;
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'CANCELLED';
  amount?: number;
  currency?: string;
  paidAt?: Date;
  failureReason?: string;
  metadata?: Record<string, any>;
}

export interface RefundParams {
  transactionReference: string;
  amount: number;
  reason?: string;
}

export interface RefundResult {
  refundReference: string;
  status: 'SUCCESS' | 'FAILED' | 'PENDING';
  message?: string;
}

export interface IPaymentProvider {
  readonly name: string;

  initiatePayment(params: InitiatePaymentParams): Promise<InitiatePaymentResult>;
  verifyPayment(transactionReference: string): Promise<VerifyPaymentResult>;
  verifyWebhook(payload: any, signature: string): boolean;
  processWebhook(payload: any): Promise<VerifyPaymentResult>;
  refund(params: RefundParams): Promise<RefundResult>;
}
