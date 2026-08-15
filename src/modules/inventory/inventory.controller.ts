import { Controller, Get, Patch, Param, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { IsInt, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';
import { InventoryService } from './inventory.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '@prisma/client';

class UpdateStockDto {
  @ApiProperty({ example: 25, description: 'New available quantity' })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  quantity: number;
}

@ApiTags('Inventory')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('inventory')
export class InventoryController {
  constructor(private readonly inventoryService: InventoryService) {}

  @Get(':productId')
  @Roles(Role.SELLER, Role.ADMIN, Role.SUPER_ADMIN)
  @ApiOperation({ summary: 'Get inventory for a product' })
  async getInventory(@Param('productId') productId: string) {
    const data = await this.inventoryService.getInventory(productId);
    return { success: true, data };
  }

  @Patch(':productId')
  @Roles(Role.SELLER)
  @ApiOperation({ summary: 'Update product stock quantity (Seller only)' })
  async updateStock(
    @CurrentUser('id') userId: string,
    @Param('productId') productId: string,
    @Body() dto: UpdateStockDto,
  ) {
    const data = await this.inventoryService.updateStock(userId, productId, dto.quantity);
    return { success: true, data, message: 'Stock updated successfully' };
  }
}
