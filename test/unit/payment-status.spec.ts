/**
 * Unit tests for payment status rules.
 * Tests the payment flow logic independently from the database.
 */

import { PaymentStatus, OrderStatus } from '@prisma/client';

// Map payment outcome to order status — mirrors payments.service logic
function mapPaymentStatusToOrderStatus(
  paymentStatus: PaymentStatus,
): OrderStatus | null {
  switch (paymentStatus) {
    case PaymentStatus.SUCCESS:
      return OrderStatus.PAID;
    case PaymentStatus.FAILED:
      return OrderStatus.PAYMENT_FAILED;
    case PaymentStatus.CANCELLED:
      return OrderStatus.CANCELLED;
    default:
      return null; // PENDING/INITIATED — no order status change yet
  }
}

function canInitiatePayment(orderStatus: OrderStatus): boolean {
  return (
    orderStatus === OrderStatus.PENDING ||
    orderStatus === OrderStatus.PAYMENT_PENDING
  );
}

function canRefund(paymentStatus: PaymentStatus): boolean {
  return paymentStatus === PaymentStatus.SUCCESS;
}

describe('PaymentStatus', () => {

  describe('mapPaymentStatusToOrderStatus', () => {
    it('should map SUCCESS to PAID', () => {
      expect(mapPaymentStatusToOrderStatus(PaymentStatus.SUCCESS)).toBe(OrderStatus.PAID);
    });

    it('should map FAILED to PAYMENT_FAILED', () => {
      expect(mapPaymentStatusToOrderStatus(PaymentStatus.FAILED)).toBe(OrderStatus.PAYMENT_FAILED);
    });

    it('should map CANCELLED to CANCELLED', () => {
      expect(mapPaymentStatusToOrderStatus(PaymentStatus.CANCELLED)).toBe(OrderStatus.CANCELLED);
    });

    it('should return null for PENDING (no order status change)', () => {
      expect(mapPaymentStatusToOrderStatus(PaymentStatus.PENDING)).toBeNull();
    });

    it('should return null for INITIATED', () => {
      expect(mapPaymentStatusToOrderStatus(PaymentStatus.INITIATED)).toBeNull();
    });
  });

  describe('canInitiatePayment', () => {
    it('should allow payment initiation for PENDING order', () => {
      expect(canInitiatePayment(OrderStatus.PENDING)).toBe(true);
    });

    it('should allow payment initiation for PAYMENT_PENDING order', () => {
      expect(canInitiatePayment(OrderStatus.PAYMENT_PENDING)).toBe(true);
    });

    it('should not allow payment for already PAID order', () => {
      expect(canInitiatePayment(OrderStatus.PAID)).toBe(false);
    });

    it('should not allow payment for CANCELLED order', () => {
      expect(canInitiatePayment(OrderStatus.CANCELLED)).toBe(false);
    });

    it('should not allow payment for DELIVERED order', () => {
      expect(canInitiatePayment(OrderStatus.DELIVERED)).toBe(false);
    });
  });

  describe('canRefund', () => {
    it('should allow refund for SUCCESS payment', () => {
      expect(canRefund(PaymentStatus.SUCCESS)).toBe(true);
    });

    it('should not allow refund for PENDING payment', () => {
      expect(canRefund(PaymentStatus.PENDING)).toBe(false);
    });

    it('should not allow refund for FAILED payment', () => {
      expect(canRefund(PaymentStatus.FAILED)).toBe(false);
    });

    it('should not allow refund for already REFUNDED payment', () => {
      expect(canRefund(PaymentStatus.REFUNDED)).toBe(false);
    });
  });
});
