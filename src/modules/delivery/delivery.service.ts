import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { AssignCourierDto } from './dto/assign-courier.dto';
import { RegisterCourierDto } from './dto/register-courier.dto';
import { UpdateDeliveryStatusDto } from './dto/update-delivery-status.dto';
import { getPaginationParams, buildPaginationMeta, PaginationDto } from '../../common/dto/pagination.dto';
import {
  DeliveryStatus,
  DeliveryType,
  OrderStatus,
  Role,
  AuditAction,
} from '@prisma/client';

// Valid delivery status transitions
const DELIVERY_TRANSITIONS: Record<DeliveryStatus, DeliveryStatus[]> = {
  [DeliveryStatus.PENDING]:          [DeliveryStatus.ASSIGNED, DeliveryStatus.CANCELLED],
  [DeliveryStatus.ASSIGNED]:         [DeliveryStatus.PICKED_UP, DeliveryStatus.CANCELLED],
  [DeliveryStatus.PICKED_UP]:        [DeliveryStatus.IN_TRANSIT],
  [DeliveryStatus.IN_TRANSIT]:       [DeliveryStatus.OUT_FOR_DELIVERY],
  [DeliveryStatus.OUT_FOR_DELIVERY]: [DeliveryStatus.DELIVERED, DeliveryStatus.FAILED],
  [DeliveryStatus.DELIVERED]:        [],
  [DeliveryStatus.FAILED]:           [DeliveryStatus.ASSIGNED],  // retry
  [DeliveryStatus.CANCELLED]:        [],
};

@Injectable()
export class DeliveryService {
  constructor(
    private prisma: PrismaService,
    private auditService: AuditService,
  ) {}

  // ─── Courier registration ─────────────────────────────────────

  async registerCourier(userId: string, dto: RegisterCourierDto) {
    const existing = await this.prisma.courier.findUnique({ where: { userId } });
    if (existing) throw new ConflictException('Courier profile already exists');

    // Update user role
    await this.prisma.user.update({
      where: { id: userId },
      data: { role: Role.COURIER },
    });

    return this.prisma.courier.create({
      data: { userId, vehicle: dto.vehicle, zone: dto.zone },
      include: {
        user: { select: { firstName: true, lastName: true, phone: true } },
      },
    });
  }

  async getMyCourierProfile(userId: string) {
    const courier = await this.prisma.courier.findUnique({
      where: { userId },
      include: {
        user: { select: { firstName: true, lastName: true, phone: true } },
      },
    });
    if (!courier) throw new NotFoundException('Courier profile not found');
    return courier;
  }

  async getCourierDeliveries(userId: string, pagination: PaginationDto) {
    const courier = await this.prisma.courier.findUnique({ where: { userId } });
    if (!courier) throw new NotFoundException('Courier profile not found');

    const { skip, take } = getPaginationParams(pagination);
    const where = { courierId: courier.id };

    const [deliveries, total] = await this.prisma.$transaction([
      this.prisma.delivery.findMany({
        where,
        skip,
        take,
        include: {
          order: {
            select: {
              orderNumber: true,
              status: true,
              total: true,
              shippingAddress: true,
              customer: { select: { firstName: true, lastName: true, phone: true } },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.delivery.count({ where }),
    ]);

    return {
      items: deliveries,
      meta: buildPaginationMeta(total, pagination.page || 1, pagination.limit || 20),
    };
  }

  // ─── Get delivery for order ───────────────────────────────────

  async getDeliveryByOrderId(orderId: string, userId: string, userRole: Role) {
    const delivery = await this.prisma.delivery.findUnique({
      where: { orderId },
      include: {
        order: {
          select: {
            customerId: true,
            orderNumber: true,
            status: true,
            shippingAddress: true,
            customer: { select: { firstName: true, lastName: true, phone: true } },
            items: {
              select: {
                quantity: true,
                product: { select: { name: true } },
                seller: { select: { id: true, businessName: true, address: true, phone: true } },
              },
            },
          },
        },
        courier: {
          include: {
            user: { select: { firstName: true, lastName: true, phone: true } },
          },
        },
      },
    });

    if (!delivery) throw new NotFoundException('Delivery not found');

    // Access control
    if (userRole === Role.CUSTOMER && delivery.order.customerId !== userId) {
      throw new ForbiddenException('Access denied');
    }

    if (userRole === Role.SELLER) {
      const seller = await this.prisma.seller.findUnique({ where: { userId } });
      const isSellerOrder = delivery.order.items.some(
        (item) => item.seller.id === seller?.id,
      );
      if (!isSellerOrder) throw new ForbiddenException('Access denied');
    }

    return delivery;
  }

  // ─── Assign courier (logistics admin) ────────────────────────

  async assignCourier(adminId: string, orderId: string, dto: AssignCourierDto) {
    const delivery = await this.prisma.delivery.findUnique({ where: { orderId } });
    if (!delivery) throw new NotFoundException('Delivery record not found');

    if (
      delivery.status !== DeliveryStatus.PENDING &&
      delivery.status !== DeliveryStatus.FAILED
    ) {
      throw new BadRequestException(
        `Cannot assign courier to delivery in status: ${delivery.status}`,
      );
    }

    const courier = await this.prisma.courier.findUnique({
      where: { id: dto.courierId },
    });
    if (!courier) throw new NotFoundException('Courier not found');
    if (!courier.isActive) throw new BadRequestException('Courier is not active');

    const updated = await this.prisma.delivery.update({
      where: { orderId },
      data: {
        courierId: dto.courierId,
        type: dto.type ?? DeliveryType.STANDARD,
        status: DeliveryStatus.ASSIGNED,
        estimatedAt: dto.estimatedAt ? new Date(dto.estimatedAt) : undefined,
        notes: dto.notes,
      },
    });

    // Move order status to COURIER_ASSIGNED
    await this.prisma.order.update({
      where: { id: orderId },
      data: { status: OrderStatus.COURIER_ASSIGNED },
    });

    await this.auditService.log({
      actor: adminId,
      action: AuditAction.ADMIN_ACTION,
      entity: 'Delivery',
      entityId: delivery.id,
      metadata: { action: 'COURIER_ASSIGNED', courierId: dto.courierId, orderId },
    });

    return updated;
  }

  // ─── Update delivery status ───────────────────────────────────

  async updateDeliveryStatus(
    actorId: string,
    actorRole: Role,
    orderId: string,
    dto: UpdateDeliveryStatusDto,
  ) {
    const delivery = await this.prisma.delivery.findUnique({
      where: { orderId },
      include: { courier: true },
    });

    if (!delivery) throw new NotFoundException('Delivery not found');

    // Couriers can only update their own deliveries
    if (actorRole === Role.COURIER) {
      const courier = await this.prisma.courier.findUnique({ where: { userId: actorId } });
      if (!courier || delivery.courierId !== courier.id) {
        throw new ForbiddenException('You are not assigned to this delivery');
      }
    }

    // Validate transition
    const allowed = DELIVERY_TRANSITIONS[delivery.status];
    if (!allowed.includes(dto.status)) {
      throw new BadRequestException(
        `Cannot transition delivery from ${delivery.status} to ${dto.status}`,
      );
    }

    const isDelivered = dto.status === DeliveryStatus.DELIVERED;

    const updated = await this.prisma.delivery.update({
      where: { orderId },
      data: {
        status: dto.status,
        notes: dto.notes,
        ...(isDelivered && { deliveredAt: new Date() }),
      },
    });

    // Sync order status with delivery status
    const orderStatusMap: Partial<Record<DeliveryStatus, OrderStatus>> = {
      [DeliveryStatus.PICKED_UP]:        OrderStatus.PICKED_UP,
      [DeliveryStatus.IN_TRANSIT]:       OrderStatus.IN_TRANSIT,
      [DeliveryStatus.OUT_FOR_DELIVERY]: OrderStatus.OUT_FOR_DELIVERY,
      [DeliveryStatus.DELIVERED]:        OrderStatus.DELIVERED,
    };

    const newOrderStatus = orderStatusMap[dto.status];
    if (newOrderStatus) {
      await this.prisma.order.update({
        where: { id: orderId },
        data: { status: newOrderStatus },
      });
    }

    return updated;
  }

  // ─── Admin: list all couriers ─────────────────────────────────

  async getAllCouriers(pagination: PaginationDto) {
    const { skip, take } = getPaginationParams(pagination);

    const [couriers, total] = await this.prisma.$transaction([
      this.prisma.courier.findMany({
        skip,
        take,
        include: {
          user: { select: { firstName: true, lastName: true, phone: true, status: true } },
          _count: { select: { deliveries: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.courier.count(),
    ]);

    return {
      items: couriers,
      meta: buildPaginationMeta(total, pagination.page || 1, pagination.limit || 20),
    };
  }

  async toggleCourierStatus(courierId: string, isActive: boolean) {
    const courier = await this.prisma.courier.findUnique({ where: { id: courierId } });
    if (!courier) throw new NotFoundException('Courier not found');

    return this.prisma.courier.update({
      where: { id: courierId },
      data: { isActive },
    });
  }

  // ─── Delivery zones (MVP — city level) ───────────────────────

  getDeliveryZones() {
    // Static for MVP — will be database-driven in future
    return [
      {
        id: 'bujumbura-centre',
        name: 'Bujumbura Centre',
        city: 'Bujumbura',
        communes: ['Mukaza', 'Rohero', 'Bwiza'],
        standardFee: 2000,
        expressFee: 4000,
        estimatedDays: { standard: 1, express: 0 },
      },
      {
        id: 'bujumbura-nord',
        name: 'Bujumbura Nord',
        city: 'Bujumbura',
        communes: ['Kinama', 'Cibitoke', 'Ngagara'],
        standardFee: 2500,
        expressFee: 5000,
        estimatedDays: { standard: 1, express: 0 },
      },
      {
        id: 'bujumbura-sud',
        name: 'Bujumbura Sud',
        city: 'Bujumbura',
        communes: ['Musaga', 'Kanyosha', 'Mutakura'],
        standardFee: 2500,
        expressFee: 5000,
        estimatedDays: { standard: 1, express: 0 },
      },
      {
        id: 'bujumbura-periurbain',
        name: 'Bujumbura Périurbain',
        city: 'Bujumbura',
        communes: ['Isare', 'Mutimbuzi', 'Kabezi'],
        standardFee: 4000,
        expressFee: 7000,
        estimatedDays: { standard: 2, express: 1 },
      },
    ];
  }

  calculateDeliveryFee(zone: string, type: DeliveryType): number {
    const zones = this.getDeliveryZones();
    const found = zones.find((z) => z.id === zone);
    if (!found) return 2000; // Default fallback
    return type === DeliveryType.EXPRESS ? found.expressFee : found.standardFee;
  }
}
