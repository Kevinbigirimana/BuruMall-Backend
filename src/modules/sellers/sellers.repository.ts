import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { SellerVerificationStatus, UserStatus } from '@prisma/client';

const SELLER_PUBLIC_SELECT = {
  id: true,
  businessName: true,
  businessDescription: true,
  city: true,
  rating: true,
  verificationStatus: true,
  createdAt: true,
  user: {
    select: { firstName: true, lastName: true },
  },
};

const SELLER_FULL_SELECT = {
  id: true,
  userId: true,
  businessName: true,
  businessDescription: true,
  phone: true,
  email: true,
  address: true,
  city: true,
  status: true,
  verificationStatus: true,
  rating: true,
  totalSales: true,
  commissionRate: true,
  balance: true,
  createdAt: true,
  updatedAt: true,
  user: {
    select: { firstName: true, lastName: true, phone: true, email: true },
  },
};

@Injectable()
export class SellersRepository {
  constructor(private prisma: PrismaService) {}

  async findByUserId(userId: string) {
    return this.prisma.seller.findUnique({
      where: { userId },
      select: SELLER_FULL_SELECT,
    });
  }

  async findById(id: string) {
    return this.prisma.seller.findUnique({
      where: { id },
      select: SELLER_FULL_SELECT,
    });
  }

  async findPublicById(id: string) {
    return this.prisma.seller.findUnique({
      where: { id },
      select: SELLER_PUBLIC_SELECT,
    });
  }

  async create(userId: string, data: {
    businessName: string;
    businessDescription?: string;
    phone: string;
    email?: string;
    address?: string;
    city?: string;
  }) {
    return this.prisma.seller.create({
      data: { userId, ...data },
      select: SELLER_FULL_SELECT,
    });
  }

  async update(id: string, data: Partial<{
    businessName: string;
    businessDescription: string;
    phone: string;
    email: string;
    address: string;
    city: string;
  }>) {
    return this.prisma.seller.update({
      where: { id },
      data,
      select: SELLER_FULL_SELECT,
    });
  }

  async updateVerificationStatus(id: string, verificationStatus: SellerVerificationStatus) {
    return this.prisma.seller.update({
      where: { id },
      data: { verificationStatus },
      select: SELLER_FULL_SELECT,
    });
  }

  async updateStatus(id: string, status: UserStatus) {
    return this.prisma.seller.update({
      where: { id },
      data: { status },
      select: SELLER_FULL_SELECT,
    });
  }

  async findAll(params: {
    skip: number;
    take: number;
    verificationStatus?: SellerVerificationStatus;
    search?: string;
  }) {
    const where: any = {};

    if (params.verificationStatus) {
      where.verificationStatus = params.verificationStatus;
    }

    if (params.search) {
      where.OR = [
        { businessName: { contains: params.search, mode: 'insensitive' } },
        { city: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    const [sellers, total] = await this.prisma.$transaction([
      this.prisma.seller.findMany({
        where,
        skip: params.skip,
        take: params.take,
        select: SELLER_FULL_SELECT,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.seller.count({ where }),
    ]);

    return { sellers, total };
  }

  async findVerified(params: { skip: number; take: number; search?: string; city?: string }) {
    const where: any = { verificationStatus: SellerVerificationStatus.VERIFIED };

    if (params.search) {
      where.businessName = { contains: params.search, mode: 'insensitive' };
    }
    if (params.city) {
      where.city = { contains: params.city, mode: 'insensitive' };
    }

    const [sellers, total] = await this.prisma.$transaction([
      this.prisma.seller.findMany({
        where,
        skip: params.skip,
        take: params.take,
        select: SELLER_PUBLIC_SELECT,
        orderBy: { rating: 'desc' },
      }),
      this.prisma.seller.count({ where }),
    ]);

    return { sellers, total };
  }
}
