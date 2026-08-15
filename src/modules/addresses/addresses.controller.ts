import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AddressesService } from './addresses.service';
import { CreateAddressDto } from './dto/create-address.dto';
import { UpdateAddressDto } from './dto/update-address.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Addresses')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('addresses')
export class AddressesController {
  constructor(private readonly addressesService: AddressesService) {}

  @Get()
  @ApiOperation({ summary: 'Get my saved addresses' })
  async getMyAddresses(@CurrentUser('id') userId: string) {
    const data = await this.addressesService.getMyAddresses(userId);
    return { success: true, data };
  }

  @Post()
  @ApiOperation({ summary: 'Add a new address' })
  async create(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateAddressDto,
  ) {
    const data = await this.addressesService.create(userId, dto);
    return { success: true, data, message: 'Address saved successfully' };
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update an address' })
  async update(
    @CurrentUser('id') userId: string,
    @Param('id') addressId: string,
    @Body() dto: UpdateAddressDto,
  ) {
    const data = await this.addressesService.update(userId, addressId, dto);
    return { success: true, data, message: 'Address updated successfully' };
  }

  @Patch(':id/default')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Set address as default' })
  async setDefault(
    @CurrentUser('id') userId: string,
    @Param('id') addressId: string,
  ) {
    const data = await this.addressesService.setDefault(userId, addressId);
    return { success: true, data, message: 'Default address updated' };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete an address' })
  async delete(
    @CurrentUser('id') userId: string,
    @Param('id') addressId: string,
  ) {
    const result = await this.addressesService.delete(userId, addressId);
    return { success: true, ...result };
  }
}
