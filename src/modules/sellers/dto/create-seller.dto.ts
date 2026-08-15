import { IsString, IsNotEmpty, IsOptional, IsEmail, MaxLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateSellerDto {
  @ApiProperty({ example: 'Jean Shop', description: 'Business name' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  businessName: string;

  @ApiPropertyOptional({ example: 'We sell quality electronics in Bujumbura' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  businessDescription?: string;

  @ApiProperty({ example: '+25761234567', description: 'Business phone number' })
  @IsString()
  @IsNotEmpty()
  phone: string;

  @ApiPropertyOptional({ example: 'shop@example.com' })
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: 'Avenue du Commerce, No 12' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  address?: string;

  @ApiPropertyOptional({ example: 'Bujumbura', default: 'Bujumbura' })
  @IsOptional()
  @IsString()
  city?: string;
}
