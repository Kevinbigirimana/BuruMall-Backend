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
} from '@nestjs/swagger';
import { OrdersService } from './orders.service';
import { CreateOrderDto } from './dto/create-order.dto';
import { UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { OrderFilterDto } from './dto/order-filter.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '@prisma/client';

@ApiTags('Orders')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  // ─── Customer ─────────────────────────────────────────────────

  @Post()
  @Roles(Role.CUSTOMER)
  @ApiOperation({ summary: 'Place order from cart (checkout)' })
  async createOrder(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateOrderDto,
  ) {
    const data = await this.ordersService.createOrder(userId, dto);
    return { success: true, data, message: 'Order placed successfully' };
  }

  @Get('my')
  @Roles(Role.CUSTOMER)
  @ApiOperation({ summary: 'Get my orders' })
  async getMyOrders(
    @CurrentUser('id') userId: string,
    @Query() filter: OrderFilterDto,
  ) {
    const data = await this.ordersService.getMyOrders(userId, filter);
    return { success: true, data };
  }

  @Get('my/:id')
  @Roles(Role.CUSTOMER)
  @ApiOperation({ summary: 'Get my order by ID' })
  async getMyOrderById(
    @CurrentUser('id') userId: string,
    @Param('id') orderId: string,
  ) {
    const data = await this.ordersService.getMyOrderById(userId, orderId);
    return { success: true, data };
  }

  @Post('my/:id/cancel')
  @Roles(Role.CUSTOMER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel my order (PENDING or PAYMENT_PENDING only)' })
  async cancelOrder(
    @CurrentUser('id') userId: string,
    @Param('id') orderId: string,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    const data = await this.ordersService.cancelOrder(userId, orderId, dto.reason);
    return { success: true, data, message: 'Order cancelled' };
  }

  // ─── Seller ───────────────────────────────────────────────────

  @Get('seller')
  @Roles(Role.SELLER)
  @ApiOperation({ summary: 'Get seller orders' })
  async getSellerOrders(
    @CurrentUser('id') userId: string,
    @Query() filter: OrderFilterDto,
  ) {
    const data = await this.ordersService.getSellerOrders(userId, filter);
    return { success: true, data };
  }

  @Patch('seller/:id/status')
  @Roles(Role.SELLER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update order status (Seller — confirm, cancel, processing, ready)' })
  async updateStatusAsSeller(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: Role,
    @Param('id') orderId: string,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    const data = await this.ordersService.updateStatus(userId, role, orderId, dto);
    return { success: true, data, message: 'Order status updated' };
  }

  // ─── Courier ──────────────────────────────────────────────────

  @Patch('courier/:id/status')
  @Roles(Role.COURIER)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update delivery status (Courier)' })
  async updateStatusAsCourier(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: Role,
    @Param('id') orderId: string,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    const data = await this.ordersService.updateStatus(userId, role, orderId, dto);
    return { success: true, data, message: 'Order status updated' };
  }

  // ─── Admin ────────────────────────────────────────────────────

  @Get('admin')
  @Roles(Role.ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_AGENT, Role.LOGISTICS_MANAGER)
  @ApiOperation({ summary: 'List all orders (Admin)' })
  async getAllOrders(@Query() filter: OrderFilterDto) {
    const data = await this.ordersService.getAllOrders(filter);
    return { success: true, data };
  }

  @Get('admin/:id')
  @Roles(Role.ADMIN, Role.SUPER_ADMIN, Role.SUPPORT_AGENT)
  @ApiOperation({ summary: 'Get order by ID (Admin)' })
  async getOrderById(@Param('id') orderId: string) {
    const data = await this.ordersService.getOrderById(orderId);
    return { success: true, data };
  }

  @Patch('admin/:id/status')
  @Roles(Role.ADMIN, Role.SUPER_ADMIN, Role.LOGISTICS_MANAGER, Role.FINANCE_ADMIN)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update order status (Admin)' })
  async updateStatusAsAdmin(
    @CurrentUser('id') userId: string,
    @CurrentUser('role') role: Role,
    @Param('id') orderId: string,
    @Body() dto: UpdateOrderStatusDto,
  ) {
    const data = await this.ordersService.updateStatus(userId, role, orderId, dto);
    return { success: true, data, message: 'Order status updated' };
  }
}
