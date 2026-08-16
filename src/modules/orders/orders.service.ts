import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { OrdersRepository } from './orders.repository';
import { CartService } from '../cart/cart.service';
import { InventoryService } from '../inventory/inventory.service';
import { AuditService } from '../../audit/audit.service';
import { SellersRepository } from '../sellers/sellers.repository';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { OrderFilterDto } from './dto/order-filter.dto';
import { getPaginationParams, buildPaginationMeta } from '../../common/dto/pagination.dto';
import { generateOrderNumber } from '../../common/utils/order-number.util';
import { validateOrderTransition } from './state-machine/order-status.machine';
import {
  OrderStatus,
  PaymentStatus,
  DeliveryType,
  ProductStatus,
  Role,
  AuditAction,
} from '@prisma/client';
import Decimal from 'decimal.js';

@Injectable()
export class OrdersService {
  constructor(
    private prisma: PrismaService,
    private ordersRepo: OrdersRepository,
    private cartService: CartService,
    private inventoryService: InventoryService,
    private sellersRepo: SellersRepository,
    private auditService: AuditService,
  ) {}

  // ─── Checkout ─────────────────────────────────────────────────

  async createOrder(userId: string, dto: CreateOrderDto) {
    // 1. Get cart with products
    const cart = await this.cartService.getCartForCheckout(userId);

    // 2. Validate shipping address belongs to user
    const address = await this.prisma.address.findFirst({
      where: { id: dto.shippingAddressId, userId },
    });
    if (!address) throw new NotFoundException('Shipping address not found');

    // 3. Validate all products are still active and have stock
    for (const item of cart.items) {
      if (item.product.status !== ProductStatus.ACTIVE) {
        throw new BadRequestException(
          `Product "${item.product.name}" is no longer available`,
        );
      }
      const available = item.product.inventory?.availableQuantity ?? 0;
      if (available < item.quantity) {
        throw new BadRequestException(
          `Insufficient stock for "${item.product.name}". Available: ${available}`,
        );
      }
    }

    // 4. Calculate totals server-side (never trust frontend)
    const subtotal = cart.items.reduce((sum, item) => {
      return sum.plus(new Decimal(item.product.price).times(item.quantity));
    }, new Decimal(0));

    const deliveryFee = new Decimal(2000); // Flat 2000 BIF for MVP
    const discount = new Decimal(0);
    const total = subtotal.plus(deliveryFee).minus(discount);

    // 5. Create order in a single transaction
    const order = await this.prisma.$transaction(async (tx) => {
      // Reserve inventory for all items
      for (const item of cart.items) {
        await this.inventoryService.reserveStock(item.productId, item.quantity, tx);
      }

      // Create order
      const newOrder = await tx.order.create({
        data: {
          orderNumber: generateOrderNumber(),
          customerId: userId,
          status: OrderStatus.PENDING,
          subtotal: subtotal.toDecimalPlaces(2),
          deliveryFee: deliveryFee.toDecimalPlaces(2),
          discount: discount.toDecimalPlaces(2),
          total: total.toDecimalPlaces(2),
          currency: 'BIF',
          shippingAddressId: dto.shippingAddressId,
          paymentStatus: PaymentStatus.INITIATED,
          notes: dto.notes,
          items: {
            create: cart.items.map((item) => ({
              productId: item.productId,
              sellerId: item.product.sellerId,
              quantity: item.quantity,
              unitPrice: new Decimal(item.product.price).toDecimalPlaces(2),
              subtotal: new Decimal(item.product.price)
                .times(item.quantity)
                .toDecimalPlaces(2),
            })),
          },
        },
      });

      // Create delivery record
      await tx.delivery.create({
        data: {
          orderId: newOrder.id,
          type: DeliveryType.STANDARD,
          fee: deliveryFee.toDecimalPlaces(2),
        },
      });

      // Clear cart
      await tx.cartItem.deleteMany({ where: { cartId: cart.id } });

      return newOrder;
    });

    await this.auditService.log({
      actor: userId,
      action: AuditAction.ORDER_CREATED,
      entity: 'Order',
      entityId: order.id,
      metadata: { orderNumber: order.orderNumber, total: total.toString() },
    });

    return this.ordersRepo.findById(order.id);
  }

  // ─── Customer ─────────────────────────────────────────────────

  async getMyOrders(userId: string, filter: OrderFilterDto) {
    const { skip, take } = getPaginationParams(filter);
    const { orders, total } = await this.ordersRepo.findByCustomerId(userId, {
      skip,
      take,
      status: filter.status,
    });
    return {
      items: orders,
      meta: buildPaginationMeta(total, filter.page || 1, filter.limit || 20),
    };
  }

  async getMyOrderById(userId: string, orderId: string) {
    const order = await this.ordersRepo.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    if (order.customer.id !== userId) throw new ForbiddenException('Access denied');
    return order;
  }

  async cancelOrder(userId: string, orderId: string, reason?: string) {
    const order = await this.ordersRepo.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    if (order.customer.id !== userId) throw new ForbiddenException('Access denied');

    // Customers can only cancel PENDING or PAYMENT_PENDING orders
    if (
      order.status !== OrderStatus.PENDING &&
      order.status !== OrderStatus.PAYMENT_PENDING
    ) {
      throw new BadRequestException(
        'Order cannot be cancelled at this stage. Please contact support.',
      );
    }

    return this.updateOrderStatus(orderId, OrderStatus.CANCELLED, userId, Role.CUSTOMER, reason);
  }

  // ─── Seller ───────────────────────────────────────────────────

  async getSellerOrders(userId: string, filter: OrderFilterDto) {
    const seller = await this.sellersRepo.findByUserId(userId);
    if (!seller) throw new NotFoundException('Seller profile not found');

    const { skip, take } = getPaginationParams(filter);
    const { orders, total } = await this.ordersRepo.findBySellerId(seller.id, {
      skip,
      take,
      status: filter.status,
    });
    return {
      items: orders,
      meta: buildPaginationMeta(total, filter.page || 1, filter.limit || 20),
    };
  }

  // ─── Status update (shared) ───────────────────────────────────

  async updateStatus(
    actorId: string,
    actorRole: Role,
    orderId: string,
    dto: UpdateOrderStatusDto,
  ) {
    const order = await this.ordersRepo.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');

    // Sellers can only update their own orders
    if (actorRole === Role.SELLER) {
      const seller = await this.sellersRepo.findByUserId(actorId);
      const isSellerOrder = order.items.some((i) => i.seller.id === seller?.id);
      if (!isSellerOrder) throw new ForbiddenException('Access denied');
    }

    validateOrderTransition(order.status, dto.status, actorRole);

    const updated = await this.updateOrderStatus(
      orderId,
      dto.status,
      actorId,
      actorRole,
      dto.reason,
    );

    return updated;
  }

  private async updateOrderStatus(
    orderId: string,
    newStatus: OrderStatus,
    actorId: string,
    actorRole: Role,
    reason?: string,
  ) {
    const updated = await this.ordersRepo.updateStatus(orderId, newStatus, reason);

    // Release inventory on cancellation
    if (
      newStatus === OrderStatus.CANCELLED ||
      newStatus === OrderStatus.SELLER_CANCELLED
    ) {
      const order = await this.prisma.order.findUnique({
        where: { id: orderId },
        include: { items: true },
      });
      if (order) {
        for (const item of order.items) {
          await this.inventoryService.releaseStock(item.productId, item.quantity).catch(() => {});
        }
      }
    }

    // Confirm sold on delivery
    if (newStatus === OrderStatus.DELIVERED) {
      const order = await this.prisma.order.findUnique({
        where: { id: orderId },
        include: { items: true },
      });
      if (order) {
        for (const item of order.items) {
          await this.inventoryService.confirmSold(item.productId, item.quantity).catch(() => {});
        }
      }
    }

    await this.auditService.log({
      actor: actorId,
      action: AuditAction.ORDER_STATUS_CHANGED,
      entity: 'Order',
      entityId: orderId,
      metadata: { newStatus, reason, actorRole },
    });

    return updated;
  }

  // ─── Admin ────────────────────────────────────────────────────

  async getAllOrders(filter: OrderFilterDto) {
    const { skip, take } = getPaginationParams(filter);
    const { orders, total } = await this.ordersRepo.findAll({
      skip,
      take,
      status: filter.status,
      search: filter.search,
    });
    return {
      items: orders,
      meta: buildPaginationMeta(total, filter.page || 1, filter.limit || 20),
    };
  }

  async getOrderById(orderId: string) {
    const order = await this.ordersRepo.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }
}
