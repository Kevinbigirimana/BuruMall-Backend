import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { SellersRepository } from '../sellers/sellers.repository';

@Injectable()
export class InventoryService {
  constructor(
    private prisma: PrismaService,
    private sellersRepo: SellersRepository,
  ) {}

  async getInventory(productId: string) {
    const inventory = await this.prisma.inventory.findUnique({
      where: { productId },
      include: {
        product: { select: { id: true, name: true, status: true, sellerId: true } },
      },
    });
    if (!inventory) throw new NotFoundException('Inventory not found');
    return inventory;
  }

  async updateStock(userId: string, productId: string, quantity: number) {
    const seller = await this.sellersRepo.findByUserId(userId);
    if (!seller) throw new ForbiddenException('Seller profile not found');

    const inventory = await this.prisma.inventory.findUnique({ where: { productId } });
    if (!inventory) throw new NotFoundException('Inventory record not found');

    // Verify product belongs to seller
    const product = await this.prisma.product.findFirst({
      where: { id: productId, sellerId: seller.id },
    });
    if (!product) throw new ForbiddenException('Product does not belong to your store');

    if (quantity < 0) throw new BadRequestException('Quantity cannot be negative');

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.inventory.update({
        where: { productId },
        data: { availableQuantity: quantity },
      });

      // Sync product stockQuantity
      await tx.product.update({
        where: { id: productId },
        data: { stockQuantity: quantity },
      });

      return updated;
    });
  }

  // Internal: reserve stock when order is placed
  async reserveStock(productId: string, quantity: number, tx?: any): Promise<void> {
    const client = tx || this.prisma;

    const inventory = await client.inventory.findUnique({ where: { productId } });
    if (!inventory) throw new NotFoundException(`Inventory not found for product ${productId}`);

    if (inventory.availableQuantity < quantity) {
      throw new BadRequestException(`Insufficient stock for product ${productId}`);
    }

    await client.inventory.update({
      where: { productId },
      data: {
        availableQuantity: { decrement: quantity },
        reservedQuantity: { increment: quantity },
      },
    });
  }

  // Internal: release reserved stock (on cancellation)
  async releaseStock(productId: string, quantity: number, tx?: any): Promise<void> {
    const client = tx || this.prisma;
    await client.inventory.update({
      where: { productId },
      data: {
        availableQuantity: { increment: quantity },
        reservedQuantity: { decrement: quantity },
      },
    });
  }

  // Internal: confirm sold stock (on delivery)
  async confirmSold(productId: string, quantity: number, tx?: any): Promise<void> {
    const client = tx || this.prisma;
    await client.inventory.update({
      where: { productId },
      data: {
        reservedQuantity: { decrement: quantity },
        soldQuantity: { increment: quantity },
      },
    });
  }
}
