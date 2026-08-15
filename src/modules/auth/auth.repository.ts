import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { OtpType } from '@prisma/client';

@Injectable()
export class AuthRepository {
  constructor(private prisma: PrismaService) {}

  async findUserByPhone(phone: string) {
    return this.prisma.user.findUnique({ where: { phone } });
  }

  async findUserById(id: string) {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async createUser(data: {
    firstName: string;
    lastName: string;
    phone: string;
    email?: string;
    passwordHash: string;
  }) {
    return this.prisma.user.create({ data });
  }

  async updateUser(id: string, data: Partial<{
    phoneVerified: boolean;
    emailVerified: boolean;
    passwordHash: string;
    status: any;
  }>) {
    return this.prisma.user.update({ where: { id }, data });
  }

  // ─── Refresh Tokens ───────────────────────────────────────────

  async createRefreshToken(userId: string, token: string, expiresAt: Date) {
    return this.prisma.refreshToken.create({
      data: { userId, token, expiresAt },
    });
  }

  async findRefreshToken(token: string) {
    return this.prisma.refreshToken.findUnique({ where: { token } });
  }

  async revokeRefreshToken(token: string) {
    return this.prisma.refreshToken.update({
      where: { token },
      data: { revoked: true },
    });
  }

  async revokeAllUserRefreshTokens(userId: string) {
    return this.prisma.refreshToken.updateMany({
      where: { userId, revoked: false },
      data: { revoked: true },
    });
  }

  // ─── OTP ──────────────────────────────────────────────────────

  async createOtp(userId: string, code: string, type: OtpType, expiresAt: Date) {
    // Invalidate existing OTPs of same type
    await this.prisma.otpCode.updateMany({
      where: { userId, type, used: false },
      data: { used: true },
    });

    return this.prisma.otpCode.create({
      data: { userId, code, type, expiresAt },
    });
  }

  async findValidOtp(userId: string, code: string, type: OtpType) {
    return this.prisma.otpCode.findFirst({
      where: {
        userId,
        code,
        type,
        used: false,
        expiresAt: { gt: new Date() },
      },
    });
  }

  async markOtpUsed(id: string) {
    return this.prisma.otpCode.update({
      where: { id },
      data: { used: true },
    });
  }
}
