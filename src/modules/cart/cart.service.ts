import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { AddToCartDto } from './dto/add-to-cart.dto';
import { UpdateCartItemDto } from './dto/update-cart-item.dto';
import { ProductStatus } from '@prisma/client';
import Decimal from 'decimal.js';

@Injectable()
export class CartService {
  constructor(private prisma: PrismaService) {}

  // ─── Get or create cart ───────────────────────────────────────

  private async getOrCreateCart(userId: string) {
    let cart = await this.prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          include: {
            product: {
              include: {
                images: {
                  where: { isPrimary: true },
                  take: 1,
                },
                inventory: true,
                seller: { select: { id: true, businessName: true, city: true } },
              },
            },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!cart) {
      cart = await this.prisma.cart.create({
        data: { userId },
        include: {
          items: {
            include: {
              product: {
                include: {
                  images: { where: { isPrimary: true }, take: 1 },
                  inventory: true,
                  seller: { select: { id: true, businessName: true, city: true } },
                },
              },
            },
            orderBy: { createdAt: 'asc' },
          },
        },
      });
    }

    return cart;
  }

  // ─── Calculate totals (server-side only) ─────────────────────

  private calculateTotals(items: any[]) {
    const subtotal = items.reduce((sum, item) => {
      const price = new Decimal(item.product.price);
      return sum.plus(price.times(item.quantity));
    }, new Decimal(0));

    // Delivery fee calculation (flat rate for MVP — will be zone-based in Phase 5)
    const deliveryFee = items.length > 0 ? new Decimal(2000) : new Decimal(0); // 2000 BIF flat

    const total = subtotal.plus(deliveryFee);

    return {
      subtotal: subtotal.toFixed(2),
      deliveryFee: deliveryFee.toFixed(2),
      discount: '0.00',
      total: total.toFixed(2),
      currency: 'BIF',
      itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    };
  }

  // ─── Get cart ─────────────────────────────────────────────────

  async getCart(userId: string) {
    const cart = await this.getOrCreateCart(userId);
    const totals = this.calculateTotals(cart.items);

    return {
      id: cart.id,
      items: cart.items.map((item) => ({
        id: item.id,
        quantity: item.quantity,
        unitPrice: item.product.price,
        subtotal: new Decimal(item.product.price).times(item.quantity).toFixed(2),
        product: {
          id: item.product.id,
          name: item.product.name,
          slug: item.product.slug,
          price: item.product.price,
          currency: item.product.currency,
          status: item.product.status,
          availableQuantity: item.product.inventory?.availableQuantity ?? 0,
          image: item.product.images[0]?.url ?? null,
          seller: item.product.seller,
        },
      })),
      totals,
    };
  }

  // ─── Add item ─────────────────────────────────────────────────

  async addItem(userId: string, dto: AddToCartDto) {
    // Validate product
    const product = await this.prisma.product.findUnique({
      where: { id: dto.productId },
      include: { inventory: true },
    });

    if (!product || product.status !== ProductStatus.ACTIVE) {
      throw new NotFoundException('Product not found or not available');
    }

    const available = product.inventory?.availableQuantity ?? 0;
    if (available < dto.quantity) {
      throw new BadRequestException(
        `Only ${available} units available for this product`,
      );
    }

    const cart = await this.getOrCreateCart(userId);

    // Check if item already in cart
    const existingItem = await this.prisma.cartItem.findUnique({
      where: { cartId_productId: { cartId: cart.id, productId: dto.productId } },
    });

    if (existingItem) {
      const newQuantity = existingItem.quantity + dto.quantity;
      if (newQuantity > available) {
        throw new BadRequestException(
          `Cannot add ${dto.quantity} more — only ${available - existingItem.quantity} additional units available`,
        );
      }
      await this.prisma.cartItem.update({
        where: { id: existingItem.id },
        data: { quantity: newQuantity },
      });
    } else {
      await this.prisma.cartItem.create({
        data: { cartId: cart.id, productId: dto.productId, quantity: dto.quantity },
      });
    }

    return this.getCart(userId);
  }

  // ─── Update item ──────────────────────────────────────────────

  async updateItem(userId: string, itemId: string, dto: UpdateCartItemDto) {
    const cart = await this.getOrCreateCart(userId);

    const item = await this.prisma.cartItem.findFirst({
      where: { id: itemId, cartId: cart.id },
      include: { product: { include: { inventory: true } } },
    });

    if (!item) throw new NotFoundException('Cart item not found');

    const available = item.product.inventory?.availableQuantity ?? 0;
    if (dto.quantity > available) {
      throw new BadRequestException(`Only ${available} units available`);
    }

    await this.prisma.cartItem.update({
      where: { id: itemId },
      data: { quantity: dto.quantity },
    });

    return this.getCart(userId);
  }

  // ─── Remove item ──────────────────────────────────────────────

  async removeItem(userId: string, itemId: string) {
    const cart = await this.getOrCreateCart(userId);

    const item = await this.prisma.cartItem.findFirst({
      where: { id: itemId, cartId: cart.id },
    });

    if (!item) throw new NotFoundException('Cart item not found');

    await this.prisma.cartItem.delete({ where: { id: itemId } });

    return this.getCart(userId);
  }

  // ─── Clear cart ───────────────────────────────────────────────

  async clearCart(userId: string) {
    const cart = await this.prisma.cart.findUnique({ where: { userId } });
    if (cart) {
      await this.prisma.cartItem.deleteMany({ where: { cartId: cart.id } });
    }
    return { message: 'Cart cleared successfully' };
  }

  // ─── Internal: get cart for checkout ─────────────────────────

  async getCartForCheckout(userId: string) {
    const cart = await this.prisma.cart.findUnique({
      where: { userId },
      include: {
        items: {
          include: {
            product: {
              include: {
                inventory: true,
                seller: true,
              },
            },
          },
        },
      },
    });

    if (!cart || cart.items.length === 0) {
      throw new BadRequestException('Your cart is empty');
    }

    return cart;
  }
}
