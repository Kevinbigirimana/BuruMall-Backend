import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Headers,
  UseGuards,
  HttpCode,
  HttpStatus,
  RawBodyRequest,
  Req,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { Request } from 'express';
import { PaymentsService } from './payments.service';
import { InitiatePaymentDto } from './dto/initiate-payment.dto';
import { RefundPaymentDto } from './dto/refund-payment.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Role } from '@prisma/client';

@ApiTags('Payments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('payments')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('initiate')
  @Roles(Role.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Initiate payment for an order' })
  async initiatePayment(
    @CurrentUser('id') userId: string,
    @Body() dto: InitiatePaymentDto,
  ) {
    const data = await this.paymentsService.initiatePayment(userId, dto);
    return { success: true, data, message: 'Payment initiated' };
  }

  @Get(':orderId')
  @Roles(Role.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get payment status for an order' })
  async getPaymentStatus(
    @CurrentUser('id') userId: string,
    @Param('orderId') orderId: string,
  ) {
    const data = await this.paymentsService.getPaymentStatus(userId, orderId);
    return { success: true, data };
  }

  // ─── Webhooks ─────────────────────────────────────────────────
  // These are called by payment providers, not by our frontend.
  // Authentication is via provider signature verification, not JWT.

  @Public()
  @Post('webhook/:provider')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Payment provider webhook endpoint (provider-authenticated)' })
  @ApiParam({ name: 'provider', example: 'mock', description: 'Provider name' })
  async handleWebhook(
    @Param('provider') provider: string,
    @Body() payload: any,
    @Headers('x-webhook-signature') signature: string,
  ) {
    const result = await this.paymentsService.handleWebhook(
      provider,
      payload,
      signature || '',
    );
    return result;
  }

  // ─── Admin ────────────────────────────────────────────────────

  @Post(':orderId/refund')
  @Roles(Role.ADMIN, Role.SUPER_ADMIN, Role.FINANCE_ADMIN)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Issue refund for an order (Admin/Finance)' })
  async refundPayment(
    @CurrentUser('id') adminId: string,
    @Param('orderId') orderId: string,
    @Body() dto: RefundPaymentDto,
  ) {
    const data = await this.paymentsService.refundPayment(adminId, orderId, dto);
    return { success: true, data, message: 'Refund processed' };
  }

  // ─── Dev only ─────────────────────────────────────────────────

  @Public()
  @Post('mock/confirm/:reference')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '[DEV ONLY] Simulate payment success for testing' })
  async mockConfirm(@Param('reference') reference: string) {
    const result = await this.paymentsService.mockConfirm(reference);
    return { success: true, data: result, message: 'Mock payment confirmed' };
  }
}
