import {
  Controller,
  Get,
  Post,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { ReviewsService } from './reviews.service';
import { CreateReviewDto } from './dto/create-review.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { Role } from '@prisma/client';

@ApiTags('Reviews')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Post()
  @Roles(Role.CUSTOMER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit a review (verified purchase only)' })
  async createReview(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateReviewDto,
  ) {
    const data = await this.reviewsService.createReview(userId, dto);
    return { success: true, data, message: 'Review submitted successfully' };
  }

  @Get('product/:productId')
  @Public()
  @ApiOperation({ summary: 'Get reviews for a product' })
  async getProductReviews(
    @Param('productId') productId: string,
    @Query() pagination: PaginationDto,
  ) {
    const data = await this.reviewsService.getProductReviews(productId, pagination);
    return { success: true, data };
  }

  @Get('seller/:sellerId')
  @Public()
  @ApiOperation({ summary: 'Get reviews for a seller' })
  async getSellerReviews(
    @Param('sellerId') sellerId: string,
    @Query() pagination: PaginationDto,
  ) {
    const data = await this.reviewsService.getSellerReviews(sellerId, pagination);
    return { success: true, data };
  }

  @Delete(':id')
  @Roles(Role.ADMIN, Role.SUPER_ADMIN, Role.CONTENT_MODERATOR)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove a review (Admin/Moderator)' })
  async removeReview(
    @CurrentUser('id') adminId: string,
    @Param('id') reviewId: string,
  ) {
    const result = await this.reviewsService.removeReview(adminId, reviewId);
    return { success: true, ...result };
  }
}
