import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  BadRequestException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { OtpType, UserStatus } from '@prisma/client';
import { AuthRepository } from './auth.repository';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { JwtPayload } from './strategies/jwt.strategy';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private authRepo: AuthRepository,
    private jwtService: JwtService,
    private configService: ConfigService,
  ) {}

  // ─── Register ─────────────────────────────────────────────────

  async register(dto: RegisterDto) {
    // Check if phone already exists
    const existing = await this.authRepo.findUserByPhone(dto.phone);
    if (existing) {
      throw new ConflictException('Phone number is already registered');
    }

    // Hash password
    const passwordHash = await bcrypt.hash(dto.password, 12);

    // Create user
    const user = await this.authRepo.createUser({
      firstName: dto.firstName,
      lastName: dto.lastName,
      phone: dto.phone,
      email: dto.email,
      passwordHash,
    });

    // Generate and send OTP for phone verification
    const otp = await this.generateOtp(user.id, OtpType.PHONE_VERIFICATION);

    // TODO: Send OTP via SMS when provider is configured
    // For now, return it in dev mode only
    this.logger.log(`OTP for ${user.phone}: ${otp}`);

    const tokens = await this.generateTokens(user);

    return {
      user: this.sanitizeUser(user),
      tokens,
      // Only expose OTP in development
      ...(this.configService.get('app.nodeEnv') === 'development' && { devOtp: otp }),
    };
  }

  // ─── Login ────────────────────────────────────────────────────

  async login(dto: LoginDto) {
    const user = await this.authRepo.findUserByPhone(dto.phone);

    if (!user) {
      throw new UnauthorizedException('Invalid phone number or password');
    }

    if (user.status === UserStatus.BLOCKED) {
      throw new UnauthorizedException('Your account has been blocked');
    }

    if (user.status === UserStatus.SUSPENDED) {
      throw new UnauthorizedException('Your account has been suspended');
    }

    const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid phone number or password');
    }

    const tokens = await this.generateTokens(user);

    return {
      user: this.sanitizeUser(user),
      tokens,
    };
  }

  // ─── Logout ───────────────────────────────────────────────────

  async logout(refreshToken: string) {
    const token = await this.authRepo.findRefreshToken(refreshToken);
    if (token) {
      await this.authRepo.revokeRefreshToken(refreshToken);
    }
    return { message: 'Logged out successfully' };
  }

  // ─── Refresh Token ────────────────────────────────────────────

  async refreshTokens(refreshToken: string) {
    const tokenRecord = await this.authRepo.findRefreshToken(refreshToken);

    if (!tokenRecord) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (tokenRecord.revoked) {
      // Potential token reuse — revoke all tokens for this user
      await this.authRepo.revokeAllUserRefreshTokens(tokenRecord.userId);
      throw new UnauthorizedException('Refresh token has been revoked');
    }

    if (tokenRecord.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh token has expired');
    }

    const user = await this.authRepo.findUserById(tokenRecord.userId);
    if (!user || user.status === UserStatus.BLOCKED || user.status === UserStatus.SUSPENDED) {
      throw new UnauthorizedException('Account is not active');
    }

    // Rotate: revoke old token, issue new pair
    await this.authRepo.revokeRefreshToken(refreshToken);
    const tokens = await this.generateTokens(user);

    return tokens;
  }

  // ─── Verify OTP ───────────────────────────────────────────────

  async verifyOtp(userId: string, code: string, type: OtpType) {
    const otp = await this.authRepo.findValidOtp(userId, code, type);

    if (!otp) {
      throw new BadRequestException('Invalid or expired OTP code');
    }

    await this.authRepo.markOtpUsed(otp.id);

    if (type === OtpType.PHONE_VERIFICATION) {
      await this.authRepo.updateUser(userId, {
        phoneVerified: true,
        status: UserStatus.ACTIVE,
      });
    } else if (type === OtpType.EMAIL_VERIFICATION) {
      await this.authRepo.updateUser(userId, { emailVerified: true });
    }

    return { message: 'Verified successfully' };
  }

  // ─── Resend OTP ───────────────────────────────────────────────

  async sendOtp(userId: string, type: OtpType) {
    const user = await this.authRepo.findUserById(userId);
    if (!user) throw new NotFoundException('User not found');

    const otp = await this.generateOtp(userId, type);

    // TODO: Send OTP via SMS/email when provider is configured
    this.logger.log(`OTP for ${user.phone}: ${otp}`);

    return {
      message: 'OTP sent successfully',
      ...(this.configService.get('app.nodeEnv') === 'development' && { devOtp: otp }),
    };
  }

  // ─── Forgot Password ──────────────────────────────────────────

  async forgotPassword(phone: string) {
    const user = await this.authRepo.findUserByPhone(phone);

    // Don't reveal if phone exists or not
    if (user) {
      const otp = await this.generateOtp(user.id, OtpType.PASSWORD_RESET);
      this.logger.log(`Password reset OTP for ${phone}: ${otp}`);
      // TODO: Send via SMS
    }

    return {
      message: 'If this phone number is registered, you will receive an OTP',
    };
  }

  // ─── Reset Password ───────────────────────────────────────────

  async resetPassword(phone: string, code: string, newPassword: string) {
    const user = await this.authRepo.findUserByPhone(phone);
    if (!user) {
      throw new BadRequestException('Invalid or expired OTP code');
    }

    const otp = await this.authRepo.findValidOtp(user.id, code, OtpType.PASSWORD_RESET);
    if (!otp) {
      throw new BadRequestException('Invalid or expired OTP code');
    }

    await this.authRepo.markOtpUsed(otp.id);

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.authRepo.updateUser(user.id, { passwordHash });

    // Revoke all refresh tokens on password reset
    await this.authRepo.revokeAllUserRefreshTokens(user.id);

    return { message: 'Password reset successfully' };
  }

  // ─── Private Helpers ──────────────────────────────────────────

  private async generateTokens(user: { id: string; phone: string; role: string }) {
    const payload: JwtPayload = {
      sub: user.id,
      phone: user.phone,
      role: user.role,
    };

    const secret = this.configService.get<string>('jwt.accessSecret')!;
    const expiresIn = (this.configService.get<string>('jwt.accessExpiresIn') ?? '15m') as `${number}${'s' | 'm' | 'h' | 'd'}`;

    const [accessToken, refreshToken] = await Promise.all([
      this.jwtService.signAsync(payload, { secret, expiresIn }),
      Promise.resolve(uuidv4()),
    ]);

    const refreshExpiresIn = this.configService.get<string>('jwt.refreshExpiresIn') || '30d';
    const days = parseInt(refreshExpiresIn.replace('d', ''), 10);
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + days);

    await this.authRepo.createRefreshToken(user.id, refreshToken, expiresAt);

    return { accessToken, refreshToken };
  }

  private async generateOtp(userId: string, type: OtpType): Promise<string> {
    const length = parseInt(this.configService.get('OTP_LENGTH') || '6', 10);
    const code = Math.floor(Math.random() * Math.pow(10, length))
      .toString()
      .padStart(length, '0');

    const expiresMinutes = parseInt(
      this.configService.get('OTP_EXPIRES_MINUTES') || '10',
      10,
    );
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + expiresMinutes);

    await this.authRepo.createOtp(userId, code, type, expiresAt);

    return code;
  }

  private sanitizeUser(user: any) {
    const { passwordHash, ...safe } = user;
    return safe;
  }
}
