import { BadRequestException } from '@nestjs/common';
import { OrderStatus, Role } from '@prisma/client';

// Valid transitions per status
const VALID_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  [OrderStatus.PENDING]:             [OrderStatus.PAYMENT_PENDING, OrderStatus.CANCELLED],
  [OrderStatus.PAYMENT_PENDING]:     [OrderStatus.PAID, OrderStatus.PAYMENT_FAILED, OrderStatus.CANCELLED],
  [OrderStatus.PAID]:                [OrderStatus.SELLER_CONFIRMED, OrderStatus.SELLER_CANCELLED],
  [OrderStatus.SELLER_CONFIRMED]:    [OrderStatus.PROCESSING, OrderStatus.SELLER_CANCELLED],
  [OrderStatus.PROCESSING]:          [OrderStatus.READY_FOR_PICKUP, OrderStatus.CANCELLED],
  [OrderStatus.READY_FOR_PICKUP]:    [OrderStatus.COURIER_ASSIGNED],
  [OrderStatus.COURIER_ASSIGNED]:    [OrderStatus.PICKED_UP],
  [OrderStatus.PICKED_UP]:           [OrderStatus.IN_TRANSIT],
  [OrderStatus.IN_TRANSIT]:          [OrderStatus.OUT_FOR_DELIVERY],
  [OrderStatus.OUT_FOR_DELIVERY]:    [OrderStatus.DELIVERED],
  [OrderStatus.DELIVERED]:           [OrderStatus.COMPLETED, OrderStatus.RETURN_REQUESTED],
  [OrderStatus.COMPLETED]:           [OrderStatus.RETURN_REQUESTED],
  [OrderStatus.RETURN_REQUESTED]:    [OrderStatus.RETURN_APPROVED],
  [OrderStatus.RETURN_APPROVED]:     [OrderStatus.REFUNDED],
  // Terminal states — no further transitions
  [OrderStatus.PAYMENT_FAILED]:      [],
  [OrderStatus.CANCELLED]:           [],
  [OrderStatus.SELLER_CANCELLED]:    [],
  [OrderStatus.REFUNDED]:            [],
};

// Who can trigger which transitions
const ROLE_ALLOWED_TRANSITIONS: Partial<Record<Role, OrderStatus[]>> = {
  [Role.CUSTOMER]: [
    OrderStatus.CANCELLED,
    OrderStatus.RETURN_REQUESTED,
  ],
  [Role.SELLER]: [
    OrderStatus.SELLER_CONFIRMED,
    OrderStatus.SELLER_CANCELLED,
    OrderStatus.PROCESSING,
    OrderStatus.READY_FOR_PICKUP,
  ],
  [Role.COURIER]: [
    OrderStatus.PICKED_UP,
    OrderStatus.IN_TRANSIT,
    OrderStatus.OUT_FOR_DELIVERY,
    OrderStatus.DELIVERED,
  ],
  [Role.ADMIN]: Object.values(OrderStatus),
  [Role.SUPER_ADMIN]: Object.values(OrderStatus),
  [Role.LOGISTICS_MANAGER]: [
    OrderStatus.COURIER_ASSIGNED,
    OrderStatus.PICKED_UP,
    OrderStatus.IN_TRANSIT,
    OrderStatus.OUT_FOR_DELIVERY,
    OrderStatus.DELIVERED,
  ],
  [Role.FINANCE_ADMIN]: [
    OrderStatus.REFUNDED,
    OrderStatus.RETURN_APPROVED,
  ],
};

export function validateOrderTransition(
  currentStatus: OrderStatus,
  newStatus: OrderStatus,
  actorRole: Role,
): void {
  // Check if transition is valid in state machine
  const allowed = VALID_TRANSITIONS[currentStatus];
  if (!allowed.includes(newStatus)) {
    throw new BadRequestException(
      `Cannot transition order from ${currentStatus} to ${newStatus}`,
    );
  }

  // Check if actor role is allowed to make this transition
  const roleAllowed = ROLE_ALLOWED_TRANSITIONS[actorRole];
  if (!roleAllowed || !roleAllowed.includes(newStatus)) {
    throw new BadRequestException(
      `Your role (${actorRole}) is not allowed to set order status to ${newStatus}`,
    );
  }
}

export function getNextAllowedStatuses(currentStatus: OrderStatus): OrderStatus[] {
  return VALID_TRANSITIONS[currentStatus] || [];
}

export function isTerminalStatus(status: OrderStatus): boolean {
  return VALID_TRANSITIONS[status].length === 0;
}
