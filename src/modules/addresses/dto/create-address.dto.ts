import { IsString, IsNotEmpty, IsOptional, IsEnum, IsNumber, IsBoolean } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AddressType } from '@prisma/client';

export class CreateAddressDto {
  @ApiProperty({ enum: AddressType, default: AddressType.HOME })
  @IsEnum(AddressType)
  type: AddressType;

  @ApiProperty({ example: 'Bujumbura', description: 'City' })
  @IsString()
  @IsNotEmpty()
  city: string;

  @ApiPropertyOptional({ example: 'Bujumbura Mairie' })
  @IsOptional()
  @IsString()
  province?: string;

  @ApiPropertyOptional({ example: 'Mukaza' })
  @IsOptional()
  @IsString()
  commune?: string;

  @ApiPropertyOptional({ example: 'Zone 1' })
  @IsOptional()
  @IsString()
  zone?: string;

  @ApiPropertyOptional({ example: 'Quartier Asiatique' })
  @IsOptional()
  @IsString()
  quarter?: string;

  @ApiPropertyOptional({ example: 'Avenue de la Cathédrale' })
  @IsOptional()
  @IsString()
  street?: string;

  @ApiPropertyOptional({ example: 'Near the big market' })
  @IsOptional()
  @IsString()
  landmark?: string;

  @ApiPropertyOptional({ example: 'Yellow gate, 2nd floor' })
  @IsOptional()
  @IsString()
  additionalDirections?: string;

  @ApiPropertyOptional({ example: '+25761234567' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: -3.3869 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ example: 29.3599 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;
}
