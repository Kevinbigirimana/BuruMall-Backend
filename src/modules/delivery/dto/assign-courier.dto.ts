import { IsString, IsNotEmpty, IsOptional, IsEnum, IsDateString } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { DeliveryType } from '@prisma/client';

export class AssignCourierDto {
  @ApiProperty({ description: 'Courier ID to assign' })
  @IsString()
  @IsNotEmpty()
  courierId: string;

  @ApiPropertyOptional({ enum: DeliveryType, default: DeliveryType.STANDARD })
  @IsOptional()
  @IsEnum(DeliveryType)
  type?: DeliveryType;

  @ApiPropertyOptional({ description: 'Estimated delivery datetime (ISO 8601)' })
  @IsOptional()
  @IsDateString()
  estimatedAt?: string;

  @ApiPropertyOptional({ description: 'Delivery notes for courier' })
  @IsOptional()
  @IsString()
  notes?: string;
}
