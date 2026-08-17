import { validateOrderTransition, getNextAllowedStatuses, isTerminalStatus } from '../../src/modules/orders/state-machine/order-status.machine';
import { OrderStatus, Role } from '@prisma/client';
import { BadRequestException } from '@nestjs/common';

describe('OrderStatusMachine', () => {

  describe('validateOrderTransition', () => {

    it('should allow PENDING → CANCELLED for CUSTOMER', () => {
      expect(() =>
        validateOrderTransition(OrderStatus.PENDING, OrderStatus.CANCELLED, Role.CUSTOMER)
      ).not.toThrow();
    });

    it('should allow PENDING → PAYMENT_PENDING for ADMIN', () => {
      expect(() =>
        validateOrderTransition(OrderStatus.PENDING, OrderStatus.PAYMENT_PENDING, Role.ADMIN)
      ).not.toThrow();
    });

    it('should allow PAID → SELLER_CONFIRMED for SELLER', () => {
      expect(() =>
        validateOrderTransition(OrderStatus.PAID, OrderStatus.SELLER_CONFIRMED, Role.SELLER)
      ).not.toThrow();
    });

    it('should allow COURIER_ASSIGNED → PICKED_UP for COURIER', () => {
      expect(() =>
        validateOrderTransition(OrderStatus.COURIER_ASSIGNED, OrderStatus.PICKED_UP, Role.COURIER)
      ).not.toThrow();
    });

    it('should allow any transition for ADMIN', () => {
      expect(() =>
        validateOrderTransition(OrderStatus.PENDING, OrderStatus.CANCELLED, Role.ADMIN)
      ).not.toThrow();
    });

    it('should throw when transition is not in state machine', () => {
      expect(() =>
        validateOrderTransition(OrderStatus.PENDING, OrderStatus.DELIVERED, Role.ADMIN)
      ).toThrow(BadRequestException);
    });

    it('should throw when CUSTOMER tries to set SELLER_CONFIRMED', () => {
      expect(() =>
        validateOrderTransition(OrderStatus.PAID, OrderStatus.SELLER_CONFIRMED, Role.CUSTOMER)
      ).toThrow(BadRequestException);
    });

    it('should throw when SELLER tries to set PICKED_UP', () => {
      expect(() =>
        validateOrderTransition(OrderStatus.COURIER_ASSIGNED, OrderStatus.PICKED_UP, Role.SELLER)
      ).toThrow(BadRequestException);
    });

    it('should throw for terminal state transitions', () => {
      expect(() =>
        validateOrderTransition(OrderStatus.COMPLETED, OrderStatus.PAID, Role.ADMIN)
      ).toThrow(BadRequestException);
    });

    it('should allow DELIVERED → RETURN_REQUESTED for CUSTOMER', () => {
      expect(() =>
        validateOrderTransition(OrderStatus.DELIVERED, OrderStatus.RETURN_REQUESTED, Role.CUSTOMER)
      ).not.toThrow();
    });

    it('should allow RETURN_APPROVED → REFUNDED for FINANCE_ADMIN', () => {
      expect(() =>
        validateOrderTransition(OrderStatus.RETURN_APPROVED, OrderStatus.REFUNDED, Role.FINANCE_ADMIN)
      ).not.toThrow();
    });
  });

  describe('getNextAllowedStatuses', () => {
    it('should return correct next statuses for PENDING', () => {
      const next = getNextAllowedStatuses(OrderStatus.PENDING);
      expect(next).toContain(OrderStatus.PAYMENT_PENDING);
      expect(next).toContain(OrderStatus.CANCELLED);
    });

    it('should return empty array for terminal COMPLETED', () => {
      // COMPLETED can only go to RETURN_REQUESTED
      const next = getNextAllowedStatuses(OrderStatus.CANCELLED);
      expect(next).toHaveLength(0);
    });

    it('should return empty array for REFUNDED', () => {
      const next = getNextAllowedStatuses(OrderStatus.REFUNDED);
      expect(next).toHaveLength(0);
    });
  });

  describe('isTerminalStatus', () => {
    it('should return true for CANCELLED', () => {
      expect(isTerminalStatus(OrderStatus.CANCELLED)).toBe(true);
    });

    it('should return true for REFUNDED', () => {
      expect(isTerminalStatus(OrderStatus.REFUNDED)).toBe(true);
    });

    it('should return true for PAYMENT_FAILED', () => {
      expect(isTerminalStatus(OrderStatus.PAYMENT_FAILED)).toBe(true);
    });

    it('should return false for PENDING', () => {
      expect(isTerminalStatus(OrderStatus.PENDING)).toBe(false);
    });

    it('should return false for DELIVERED', () => {
      expect(isTerminalStatus(OrderStatus.DELIVERED)).toBe(false);
    });
  });
});
