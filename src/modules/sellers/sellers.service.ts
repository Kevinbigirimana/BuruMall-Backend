import {
  Injectable,
  ConflictException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { SellersRepository } from './sellers.repository';
import { CreateSellerDto } from './dto/create-seller.dto';
import { UpdateSellerDto } from './dto/update-seller.dto';
import { VerifySellerDto } from './dto/verify-seller.dto';
import { PaginationDto, getPaginationParams, buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../database/prisma.service';
import { SellerVerificationStatus, Role } from '@prisma/client';
import { AuditService } from '../../audit/audit.service';
import { AuditAction } from '@prisma/client';

@Injectable()
export class SellersService {
  constructor(
    private sellersRepo: SellersRepository,
    private prisma: PrismaService,
    private auditService: AuditService,
  ) {}

  // ─── Register as Seller ───────────────────────────────────────

  async registerSeller(userId: string, dto: CreateSellerDto) {
    const existing = await this.sellersRepo.findByUserId(userId);
    if (existing) {
      throw new ConflictException('You already have a seller account');
    }

    // Update user role to SELLER
    const seller = await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { role: Role.SELLER },
      });

      return tx.seller.create({
        data: {
          userId,
          businessName: dto.businessName,
          businessDescription: dto.businessDescription,
          phone: dto.phone,
          email: dto.email,
          address: dto.address,
          city: dto.city ?? 'Bujumbura',
        },
      });
    });

    await this.auditService.log({
      actor: userId,
      action: AuditAction.SELLER_REGISTERED,
      entity: 'Seller',
      entityId: seller.id,
      metadata: { businessName: seller.businessName },
    });

    return seller;
  }

  // ─── Own Profile ──────────────────────────────────────────────

  async getMyProfile(userId: string) {
    const seller = await this.sellersRepo.findByUserId(userId);
    if (!seller) throw new NotFoundException('Seller profile not found');
    return seller;
  }

  async updateMyProfile(userId: string, dto: UpdateSellerDto) {
    const seller = await this.sellersRepo.findByUserId(userId);
    if (!seller) throw new NotFoundException('Seller profile not found');
    return this.sellersRepo.update(seller.id, dto);
  }

  // ─── Public ───────────────────────────────────────────────────

  async getPublicSellers(pagination: PaginationDto, search?: string, city?: string) {
    const { skip, take } = getPaginationParams(pagination);
    const { sellers, total } = await this.sellersRepo.findVerified({ skip, take, search, city });
    return {
      items: sellers,
      meta: buildPaginationMeta(total, pagination.page || 1, pagination.limit || 20),
    };
  }

  async getPublicSellerById(id: string) {
    const seller = await this.sellersRepo.findPublicById(id);
    if (!seller) throw new NotFoundException('Seller not found');
    return seller;
  }

  // ─── Admin ────────────────────────────────────────────────────

  async getAllSellers(
    pagination: PaginationDto,
    verificationStatus?: SellerVerificationStatus,
    search?: string,
  ) {
    const { skip, take } = getPaginationParams(pagination);
    const { sellers, total } = await this.sellersRepo.findAll({
      skip,
      take,
      verificationStatus,
      search,
    });
    return {
      items: sellers,
      meta: buildPaginationMeta(total, pagination.page || 1, pagination.limit || 20),
    };
  }

  async updateVerificationStatus(id: string, dto: VerifySellerDto, adminId: string) {
    const seller = await this.sellersRepo.findById(id);
    if (!seller) throw new NotFoundException('Seller not found');

    const updated = await this.sellersRepo.updateVerificationStatus(id, dto.verificationStatus);

    const action =
      dto.verificationStatus === SellerVerificationStatus.VERIFIED
        ? AuditAction.SELLER_APPROVED
        : dto.verificationStatus === SellerVerificationStatus.REJECTED
        ? AuditAction.SELLER_REJECTED
        : AuditAction.SELLER_SUSPENDED;

    await this.auditService.log({
      actor: adminId,
      action,
      entity: 'Seller',
      entityId: id,
      metadata: { reason: dto.reason, status: dto.verificationStatus },
    });

    return updated;
  }
}
