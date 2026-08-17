import { Test, TestingModule } from '@nestjs/testing';
import { AuthService } from '../../src/modules/auth/auth.service';
import { AuthRepository } from '../../src/modules/auth/auth.repository';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { UserStatus, Role, OtpType } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

// Mock AuthRepository
const mockAuthRepo = {
  findUserByPhone: jest.fn(),
  findUserById: jest.fn(),
  createUser: jest.fn(),
  updateUser: jest.fn(),
  createRefreshToken: jest.fn(),
  findRefreshToken: jest.fn(),
  revokeRefreshToken: jest.fn(),
  revokeAllUserRefreshTokens: jest.fn(),
  createOtp: jest.fn(),
  findValidOtp: jest.fn(),
  markOtpUsed: jest.fn(),
};

const mockJwtService = {
  signAsync: jest.fn().mockResolvedValue('mock-access-token'),
};

const mockConfigService = {
  get: jest.fn((key: string) => {
    const config: Record<string, string> = {
      'jwt.accessSecret': 'test-secret',
      'jwt.accessExpiresIn': '15m',
      'jwt.refreshExpiresIn': '30d',
      'app.nodeEnv': 'test',
      OTP_LENGTH: '6',
      OTP_EXPIRES_MINUTES: '10',
    };
    return config[key];
  }),
};

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: AuthRepository, useValue: mockAuthRepo },
        { provide: JwtService, useValue: mockJwtService },
        { provide: ConfigService, useValue: mockConfigService },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jest.clearAllMocks();
  });

  describe('register', () => {
    const registerDto = {
      firstName: 'Jean',
      lastName: 'Ndayizeye',
      phone: '+25761234567',
      password: 'SecurePass123!',
    };

    it('should throw ConflictException if phone already exists', async () => {
      mockAuthRepo.findUserByPhone.mockResolvedValue({ id: 'existing-user' });

      await expect(service.register(registerDto)).rejects.toThrow(ConflictException);
    });

    it('should create user and return tokens on success', async () => {
      mockAuthRepo.findUserByPhone.mockResolvedValue(null);
      mockAuthRepo.createUser.mockResolvedValue({
        id: 'new-user-id',
        firstName: 'Jean',
        lastName: 'Ndayizeye',
        phone: '+25761234567',
        role: Role.CUSTOMER,
        status: UserStatus.PENDING_VERIFICATION,
        passwordHash: 'hashed',
      });
      mockAuthRepo.createOtp.mockResolvedValue({});
      mockAuthRepo.createRefreshToken.mockResolvedValue({});

      const result = await service.register(registerDto);

      expect(result.user).toBeDefined();
      expect(result.user).not.toHaveProperty('passwordHash');
      expect(result.tokens).toBeDefined();
      expect(result.tokens.accessToken).toBe('mock-access-token');
    });

    it('should hash the password before storing', async () => {
      mockAuthRepo.findUserByPhone.mockResolvedValue(null);
      mockAuthRepo.createUser.mockResolvedValue({
        id: 'uid',
        phone: '+25761234567',
        role: Role.CUSTOMER,
        status: UserStatus.PENDING_VERIFICATION,
        passwordHash: '',
      });
      mockAuthRepo.createOtp.mockResolvedValue({});
      mockAuthRepo.createRefreshToken.mockResolvedValue({});

      await service.register(registerDto);

      const createCall = mockAuthRepo.createUser.mock.calls[0][0];
      expect(createCall.passwordHash).not.toBe(registerDto.password);
      const isHashed = await bcrypt.compare(registerDto.password, createCall.passwordHash);
      expect(isHashed).toBe(true);
    });
  });

  describe('login', () => {
    const loginDto = { phone: '+25761234567', password: 'SecurePass123!' };
    const hashedPassword = bcrypt.hashSync('SecurePass123!', 12);

    it('should throw UnauthorizedException for unknown phone', async () => {
      mockAuthRepo.findUserByPhone.mockResolvedValue(null);
      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException for wrong password', async () => {
      mockAuthRepo.findUserByPhone.mockResolvedValue({
        id: 'uid',
        phone: '+25761234567',
        passwordHash: hashedPassword,
        status: UserStatus.ACTIVE,
        role: Role.CUSTOMER,
      });

      await expect(
        service.login({ ...loginDto, password: 'wrongpassword' })
      ).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException for BLOCKED user', async () => {
      mockAuthRepo.findUserByPhone.mockResolvedValue({
        id: 'uid',
        phone: '+25761234567',
        passwordHash: hashedPassword,
        status: UserStatus.BLOCKED,
        role: Role.CUSTOMER,
      });

      await expect(service.login(loginDto)).rejects.toThrow(UnauthorizedException);
    });

    it('should return user and tokens on successful login', async () => {
      mockAuthRepo.findUserByPhone.mockResolvedValue({
        id: 'uid',
        firstName: 'Jean',
        lastName: 'Test',
        phone: '+25761234567',
        passwordHash: hashedPassword,
        status: UserStatus.ACTIVE,
        role: Role.CUSTOMER,
      });
      mockAuthRepo.createRefreshToken.mockResolvedValue({});

      const result = await service.login(loginDto);

      expect(result.user).toBeDefined();
      expect(result.user).not.toHaveProperty('passwordHash');
      expect(result.tokens.accessToken).toBe('mock-access-token');
    });
  });

  describe('refreshTokens', () => {
    it('should throw UnauthorizedException for invalid token', async () => {
      mockAuthRepo.findRefreshToken.mockResolvedValue(null);
      await expect(service.refreshTokens('bad-token')).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException for revoked token', async () => {
      mockAuthRepo.findRefreshToken.mockResolvedValue({
        id: 'tid',
        userId: 'uid',
        token: 'tok',
        revoked: true,
        expiresAt: new Date(Date.now() + 999999),
      });
      mockAuthRepo.revokeAllUserRefreshTokens.mockResolvedValue({});

      await expect(service.refreshTokens('tok')).rejects.toThrow(UnauthorizedException);
    });

    it('should throw UnauthorizedException for expired token', async () => {
      mockAuthRepo.findRefreshToken.mockResolvedValue({
        id: 'tid',
        userId: 'uid',
        token: 'tok',
        revoked: false,
        expiresAt: new Date(Date.now() - 1000), // expired
      });

      await expect(service.refreshTokens('tok')).rejects.toThrow(UnauthorizedException);
    });

    it('should rotate tokens on valid refresh', async () => {
      mockAuthRepo.findRefreshToken.mockResolvedValue({
        id: 'tid',
        userId: 'uid',
        token: 'valid-token',
        revoked: false,
        expiresAt: new Date(Date.now() + 86400000),
      });
      mockAuthRepo.findUserById.mockResolvedValue({
        id: 'uid',
        phone: '+25761234567',
        role: Role.CUSTOMER,
        status: UserStatus.ACTIVE,
      });
      mockAuthRepo.revokeRefreshToken.mockResolvedValue({});
      mockAuthRepo.createRefreshToken.mockResolvedValue({});

      const result = await service.refreshTokens('valid-token');

      expect(result.accessToken).toBe('mock-access-token');
      expect(mockAuthRepo.revokeRefreshToken).toHaveBeenCalledWith('valid-token');
    });
  });
});
