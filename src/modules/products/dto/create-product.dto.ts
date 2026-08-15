import {
  IsString,
  IsNotEmpty,
  IsOptional,
  IsNumber,
  IsPositive,
  IsInt,
  Min,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateProductDto {
  @ApiProperty({ example: 'Samsung Galaxy A54' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  name: string;

  @ApiProperty({ example: 'cat-uuid-here', description: 'Category ID' })
  @IsString()
  @IsNotEmpty()
  categoryId: string;

  @ApiPropertyOptional({ example: 'Brand new Samsung Galaxy A54 with 128GB storage' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiProperty({ example: 450000, description: 'Price in BIF' })
  @Type(() => Number)
  @IsNumber()
  @IsPositive()
  price: number;

  @ApiPropertyOptional({ example: 'BIF', default: 'BIF' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiProperty({ example: 10, description: 'Initial stock quantity' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  stockQuantity: number;

  @ApiPropertyOptional({ example: 'SAM-A54-128', description: 'Stock keeping unit' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  sku?: string;
}
