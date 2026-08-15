import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { SellerVerificationStatus } from '@prisma/client';

export class VerifySellerDto {
  @ApiProperty({ enum: SellerVerificationStatus })
  @IsEnum(SellerVerificationStatus)
  verificationStatus: SellerVerificationStatus;

  @ApiPropertyOptional({ description: 'Reason for rejection or suspension' })
  @IsOptional()
  @IsString()
  reason?: string;
}
