import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { SellersService } from './sellers.service';
import { CreateSellerDto } from './dto/create-seller.dto';
import { UpdateSellerDto } from './dto/update-seller.dto';
import { VerifySellerDto } from './dto/verify-seller.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { Role, SellerVerificationStatus } from '@prisma/client';

@ApiTags('Sellers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('sellers')
export class SellersController {
  constructor(private readonly sellersService: SellersService) {}

  @Post('register')
  @Roles(Role.CUSTOMER, Role.SELLER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Register current user as a seller' })
  async register(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateSellerDto,
  ) {
    const data = await this.sellersService.registerSeller(userId, dto);
    return { success: true, data, message: 'Seller account created. Pending verification.' };
  }

  @Get('me')
  @Roles(Role.SELLER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get own seller profile' })
  async getMyProfile(@CurrentUser('id') userId: string) {
    const data = await this.sellersService.getMyProfile(userId);
    return { success: true, data };
  }

  @Patch('me')
  @Roles(Role.SELLER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Update own seller profile' })
  async updateMyProfile(
    @CurrentUser('id') userId: string,
    @Body() dto: UpdateSellerDto,
  ) {
    const data = await this.sellersService.updateMyProfile(userId, dto);
    return { success: true, data, message: 'Profile updated successfully' };
  }

  @Get()
  @Public()
  @ApiOperation({ summary: 'List verified sellers (public)' })
  @ApiQuery({ name: 'search', required: false })
  @ApiQuery({ name: 'city', required: false })
  async getPublicSellers(
    @Query() pagination: PaginationDto,
    @Query('search') search?: string,
    @Query('city') city?: string,
  ) {
    const data = await this.sellersService.getPublicSellers(pagination, search, city);
    return { success: true, data };
  }

  @Get('admin')
  @Roles(Role.ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_AGENT)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List all sellers (Admin only)' })
  @ApiQuery({ name: 'verificationStatus', required: false, enum: SellerVerificationStatus })
  @ApiQuery({ name: 'search', required: false })
  async getAllSellers(
    @Query() pagination: PaginationDto,
    @Query('verificationStatus') verificationStatus?: SellerVerificationStatus,
    @Query('search') search?: string,
  ) {
    const data = await this.sellersService.getAllSellers(pagination, verificationStatus, search);
    return { success: true, data };
  }

  @Get(':id')
  @Public()
  @ApiOperation({ summary: 'Get seller public profile' })
  async getPublicSeller(@Param('id') id: string) {
    const data = await this.sellersService.getPublicSellerById(id);
    return { success: true, data };
  }

  @Patch(':id/verification')
  @Roles(Role.ADMIN, Role.SUPER_ADMIN)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update seller verification status (Admin only)' })
  async updateVerification(
    @Param('id') id: string,
    @Body() dto: VerifySellerDto,
    @CurrentUser('id') adminId: string,
  ) {
    const data = await this.sellersService.updateVerificationStatus(id, dto, adminId);
    return { success: true, data, message: 'Verification status updated' };
  }
}
