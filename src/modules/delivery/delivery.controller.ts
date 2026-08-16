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
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { DeliveryService } from './delivery.service';
import { AssignCourierDto } from './dto/assign-courier.dto';
import { RegisterCourierDto } from './dto/register-courier.dto';
import { UpdateDeliveryStatusDto } from './dto/update-delivery-status.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { Role } from '@prisma/client';

@ApiTags('Delivery')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('delivery')
export class DeliveryController {
  constructor(private readonly deliveryService: DeliveryService) {}

  // ─── Public ───────────────────────────────────────────────────

  @Get('zones')
  @Public()
  @ApiOperation({ summary: 'Get available delivery zones and fees' })
  getZones() {
    const data = this.deliveryService.getDeliveryZones();
    return { success: true, data };
  }

  // ─── Courier self-registration ────────────────────────────────

  @Post('courier/register')
  @Roles(Role.CUSTOMER, Role.COURIER)
  @ApiOperation({ summary: 'Register as a courier' })
  async registerCourier(
    @CurrentUser('id') userId: string,
    @Body() dto: RegisterCourierDto,
  ) {
    const data = await this.deliveryService.registerCourier(userId, dto);
    return { success: true, data, message: 'Courier profile created' };
  }

  @Get('courier/me')
  @Roles(Role.COURIER)
  @ApiOperation({ summary: 'Get my courier profile' })
  async getMyCourierProfile(@CurrentUser('id') userId: string) {
    const data = await this.deliveryService.getMyCourierProfile(userId);
    return { success: true, data };
  }

  @Get('courier/deliveries')
  @Roles(Role.COURIER)
  @ApiOperation({ summary: 'Get my assigned deliveries' })
  async getCourierDeliveries(
    @CurrentUser('id') userId: string,
    @Query() pagination: PaginationDto,
  ) {
    const data = await this.deliveryService.getCourierDeliveries(userId, pagination);
    return { success: true, data };
  }

  // ─── Order delivery tracking ──────────────────────────────────

  @Get('order/:orderId')
  @Roles(Role.CUSTOMER, Role.SELLER, Role.COURIER, Role.ADMIN, Role.SUPER_ADMIN, Role.LOGISTICS_MANAGER, Role.SUPPORT_AGENT)
  @ApiOperation({ summary: 'Get delivery status for an order' })
  async getDeliveryByOrder(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: Role,
    @Param('orderId') orderId: string,
  ) {
    const data = await this.deliveryService.getDeliveryByOrderId(orderId, userId, role);
    return { success: true, data };
  }

  // ─── Courier delivery status update ──────────────────────────

  @Patch('order/:orderId/status')
  @Roles(Role.COURIER, Role.ADMIN, Role.SUPER_ADMIN, Role.LOGISTICS_MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update delivery status (Courier or Admin)' })
  async updateDeliveryStatus(
    @CurrentUser('id') actorId: string,
    @CurrentUser('role') role: Role,
    @Param('orderId') orderId: string,
    @Body() dto: UpdateDeliveryStatusDto,
  ) {
    const data = await this.deliveryService.updateDeliveryStatus(actorId, role, orderId, dto);
    return { success: true, data, message: 'Delivery status updated' };
  }

  // ─── Admin / Logistics ────────────────────────────────────────

  @Post('order/:orderId/assign')
  @Roles(Role.ADMIN, Role.SUPER_ADMIN, Role.LOGISTICS_MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Assign courier to an order (Logistics Admin)' })
  async assignCourier(
    @CurrentUser('id') adminId: string,
    @Param('orderId') orderId: string,
    @Body() dto: AssignCourierDto,
  ) {
    const data = await this.deliveryService.assignCourier(adminId, orderId, dto);
    return { success: true, data, message: 'Courier assigned successfully' };
  }

  @Get('couriers')
  @Roles(Role.ADMIN, Role.SUPER_ADMIN, Role.LOGISTICS_MANAGER)
  @ApiOperation({ summary: 'List all couriers (Admin)' })
  async getAllCouriers(@Query() pagination: PaginationDto) {
    const data = await this.deliveryService.getAllCouriers(pagination);
    return { success: true, data };
  }

  @Patch('couriers/:courierId/toggle')
  @Roles(Role.ADMIN, Role.SUPER_ADMIN, Role.LOGISTICS_MANAGER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Activate or deactivate a courier (Admin)' })
  async toggleCourierStatus(
    @Param('courierId') courierId: string,
    @Body('isActive') isActive: boolean,
  ) {
    const data = await this.deliveryService.toggleCourierStatus(courierId, isActive);
    return { success: true, data, message: `Courier ${isActive ? 'activated' : 'deactivated'}` };
  }
}
