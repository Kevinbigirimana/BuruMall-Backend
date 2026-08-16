import { IsString, IsNotEmpty, IsOptional } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class RegisterCourierDto {
  @ApiPropertyOptional({ example: 'Motorcycle', description: 'Vehicle type' })
  @IsOptional()
  @IsString()
  vehicle?: string;

  @ApiPropertyOptional({ example: 'Bujumbura Centre', description: 'Operating zone' })
  @IsOptional()
  @IsString()
  zone?: string;
}
