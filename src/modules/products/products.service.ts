import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { ProductsRepository } from './products.repository';
import { SellersRepository } from '../sellers/sellers.repository';
import { CategoriesRepository } from '../categories/categories.repository';
import { StorageService } from '../../storage/storage.service';
import { AuditService } from '../../audit/audit.service';
import { MulterFile } from '../../common/types/multer.type';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ModerateProductDto } from './dto/moderate-product.dto';
import { ProductFilterDto } from './dto/product-filter.dto';
import { getPaginationParams, buildPaginationMeta } from '../../common/dto/pagination.dto';
import { AuditAction, ProductStatus, SellerVerificationStatus } from '@prisma/client';

function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-') + '-' + Date.now();
}

@Injectable()
export class ProductsService {
  constructor(
    private productsRepo: ProductsRepository,
    private sellersRepo: SellersRepository,
    private categoriesRepo: CategoriesRepository,
    private storageService: StorageService,
    private auditService: AuditService,
  ) {}

  // ─── Public ───────────────────────────────────────────────────

  async getActiveProducts(filter: ProductFilterDto) {
    const { skip, take } = getPaginationParams(filter);
    const { products, total } = await this.productsRepo.findActive({
      skip,
      take,
      search: filter.search,
      categoryId: filter.categoryId,
      sellerId: filter.sellerId,
      minPrice: filter.minPrice,
      maxPrice: filter.maxPrice,
    });
    return {
      items: products,
      meta: buildPaginationMeta(total, filter.page || 1, filter.limit || 20),
    };
  }

  async getProductById(id: string) {
    const product = await this.productsRepo.findById(id);
    if (!product) throw new NotFoundException('Product not found');
    if (product.status !== ProductStatus.ACTIVE) {
      throw new NotFoundException('Product not found');
    }
    // Fire and forget view count
    this.productsRepo.incrementViews(id).catch(() => {});
    return product;
  }

  async getProductBySlug(slug: string) {
    const product = await this.productsRepo.findBySlug(slug);
    if (!product || product.status !== ProductStatus.ACTIVE) {
      throw new NotFoundException('Product not found');
    }
    this.productsRepo.incrementViews(product.id).catch(() => {});
    return product;
  }

  // ─── Seller ───────────────────────────────────────────────────

  async createProduct(userId: string, dto: CreateProductDto) {
    const seller = await this.sellersRepo.findByUserId(userId);
    if (!seller) throw new ForbiddenException('Seller profile not found');

    if (seller.verificationStatus !== SellerVerificationStatus.VERIFIED) {
      throw new ForbiddenException('Your seller account must be verified before listing products');
    }

    const category = await this.categoriesRepo.findById(dto.categoryId);
    if (!category) throw new NotFoundException('Category not found');

    const slug = generateSlug(dto.name);

    const product = await this.productsRepo.create({
      sellerId: seller.id,
      categoryId: dto.categoryId,
      name: dto.name,
      slug,
      description: dto.description,
      price: dto.price,
      currency: dto.currency ?? 'BIF',
      stockQuantity: dto.stockQuantity,
      sku: dto.sku,
    });

    await this.auditService.log({
      actor: userId,
      action: AuditAction.PRODUCT_CREATED,
      entity: 'Product',
      entityId: product.id,
      metadata: { name: product.name, sellerId: seller.id },
    });

    return product;
  }

  async updateProduct(userId: string, productId: string, dto: UpdateProductDto) {
    const product = await this.productsRepo.findById(productId);
    if (!product) throw new NotFoundException('Product not found');

    const seller = await this.sellersRepo.findByUserId(userId);
    if (!seller || product.seller.id !== seller.id) {
      throw new ForbiddenException('You can only update your own products');
    }

    // If seller edits an active product, send back to pending approval
    const statusReset =
      product.status === ProductStatus.ACTIVE
        ? { status: ProductStatus.PENDING_APPROVAL }
        : {};

    return this.productsRepo.update(productId, { ...dto, ...statusReset });
  }

  async archiveProduct(userId: string, productId: string) {
    const product = await this.productsRepo.findById(productId);
    if (!product) throw new NotFoundException('Product not found');

    const seller = await this.sellersRepo.findByUserId(userId);
    if (!seller || product.seller.id !== seller.id) {
      throw new ForbiddenException('You can only archive your own products');
    }

    return this.productsRepo.updateStatus(productId, ProductStatus.ARCHIVED);
  }

  async getMyProducts(userId: string, filter: ProductFilterDto) {
    const seller = await this.sellersRepo.findByUserId(userId);
    if (!seller) throw new NotFoundException('Seller profile not found');

    const { skip, take } = getPaginationParams(filter);
    const { products, total } = await this.productsRepo.findBySellerId(seller.id, { skip, take });
    return {
      items: products,
      meta: buildPaginationMeta(total, filter.page || 1, filter.limit || 20),
    };
  }

  // ─── Images ───────────────────────────────────────────────────

  async uploadProductImage(
    userId: string,
    productId: string,
    file: MulterFile,
    isPrimary: boolean,
  ) {
    const product = await this.productsRepo.findById(productId);
    if (!product) throw new NotFoundException('Product not found');

    const seller = await this.sellersRepo.findByUserId(userId);
    if (!seller || product.seller.id !== seller.id) {
      throw new ForbiddenException('You can only add images to your own products');
    }

    const images = await this.productsRepo.getImages(productId);
    if (images.length >= 8) {
      throw new BadRequestException('Maximum 8 images per product');
    }

    const { url, fileId } = await this.storageService.uploadProductImage(file, productId);

    return this.productsRepo.addImage(productId, {
      url,
      fileId,
      isPrimary: isPrimary || images.length === 0,
      sortOrder: images.length,
    });
  }

  async removeProductImage(userId: string, productId: string, imageId: string) {
    const product = await this.productsRepo.findById(productId);
    if (!product) throw new NotFoundException('Product not found');

    const seller = await this.sellersRepo.findByUserId(userId);
    if (!seller || product.seller.id !== seller.id) {
      throw new ForbiddenException('You can only remove images from your own products');
    }

    await this.productsRepo.removeImage(imageId, productId);
    return { message: 'Image removed successfully' };
  }

  // ─── Admin ────────────────────────────────────────────────────

  async moderateProduct(adminId: string, productId: string, dto: ModerateProductDto) {
    const product = await this.productsRepo.findById(productId);
    if (!product) throw new NotFoundException('Product not found');

    const updated = await this.productsRepo.updateStatus(productId, dto.status);

    const action =
      dto.status === ProductStatus.ACTIVE
        ? AuditAction.PRODUCT_APPROVED
        : dto.status === ProductStatus.SUSPENDED
        ? AuditAction.PRODUCT_REMOVED
        : AuditAction.PRODUCT_REJECTED;

    await this.auditService.log({
      actor: adminId,
      action,
      entity: 'Product',
      entityId: productId,
      metadata: { status: dto.status, reason: dto.reason },
    });

    return updated;
  }

  async getAdminProductById(productId: string) {
    const product = await this.productsRepo.findById(productId);
    if (!product) throw new NotFoundException('Product not found');
    return product;
  }
}
