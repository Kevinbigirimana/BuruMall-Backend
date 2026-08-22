import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  HttpCode,
  HttpStatus,
  ParseFilePipe,
  MaxFileSizeValidator,
  FileTypeValidator,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiTags,
  ApiOperation,
  ApiBearerAuth,
  ApiConsumes,
  ApiBody,
} from '@nestjs/swagger';
import { MulterFile } from '../../common/types/multer.type';
import { ProductsService } from './products.service';
import { CreateProductDto } from './dto/create-product.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ModerateProductDto } from './dto/moderate-product.dto';
import { ProductFilterDto } from './dto/product-filter.dto';
import { Public } from '../../common/decorators/public.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '@prisma/client';

@ApiTags('Products')
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('products')
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  // ─── Public ───────────────────────────────────────────────────

  @Get()
  @Public()
  @ApiOperation({ summary: 'List active products with filters' })
  async getProducts(@Query() filter: ProductFilterDto) {
    const data = await this.productsService.getActiveProducts(filter);
    return { success: true, data };
  }

  @Get('seller/me')
  @Roles(Role.SELLER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get own products (Seller only)' })
  async getMyProducts(
    @CurrentUser('id') userId: string,
    @Query() filter: ProductFilterDto,
  ) {
    const data = await this.productsService.getMyProducts(userId, filter);
    return { success: true, data };
  }

  @Get(':id')
  @Public()
  @ApiOperation({ summary: 'Get product by ID' })
  async getProduct(@Param('id') id: string) {
    const data = await this.productsService.getProductById(id);
    return { success: true, data };
  }

  // ─── Seller ───────────────────────────────────────────────────

  @Post()
  @Roles(Role.SELLER)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a product (Seller only)' })
  async createProduct(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateProductDto,
  ) {
    const data = await this.productsService.createProduct(userId, dto);
    return { success: true, data, message: 'Product submitted for review' };
  }

  @Patch(':id')
  @Roles(Role.SELLER)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update own product (Seller only)' })
  async updateProduct(
    @CurrentUser('id') userId: string,
    @Param('id') productId: string,
    @Body() dto: UpdateProductDto,
  ) {
    const data = await this.productsService.updateProduct(userId, productId, dto);
    return { success: true, data, message: 'Product updated' };
  }

  @Delete(':id')
  @Roles(Role.SELLER)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Archive own product (Seller only)' })
  async archiveProduct(
    @CurrentUser('id') userId: string,
    @Param('id') productId: string,
  ) {
    const data = await this.productsService.archiveProduct(userId, productId);
    return { success: true, data, message: 'Product archived' };
  }

  @Post(':id/images')
  @Roles(Role.SELLER)
  @ApiBearerAuth()
  @UseInterceptors(FileInterceptor('image'))
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        image: { type: 'string', format: 'binary' },
        isPrimary: { type: 'boolean' },
      },
    },
  })
  @ApiOperation({ summary: 'Upload product image (Seller only)' })
  async uploadImage(
    @CurrentUser('id') userId: string,
    @Param('id') productId: string,
    @UploadedFile(
      new ParseFilePipe({
        validators: [
          new MaxFileSizeValidator({ maxSize: 5 * 1024 * 1024 }), // 5MB
          new FileTypeValidator({ fileType: /^image\/(jpeg|png|webp)$/ }),
        ],
      }),
    )
    file: MulterFile,
    @Body('isPrimary') isPrimary: boolean,
  ) {
    const data = await this.productsService.uploadProductImage(
      userId,
      productId,
      file,
      isPrimary,
    );
    return { success: true, data, message: 'Image uploaded successfully' };
  }

  @Delete(':id/images/:imageId')
  @Roles(Role.SELLER)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Remove product image (Seller only)' })
  async removeImage(
    @CurrentUser('id') userId: string,
    @Param('id') productId: string,
    @Param('imageId') imageId: string,
  ) {
    const result = await this.productsService.removeProductImage(userId, productId, imageId);
    return { success: true, ...result };
  }

  // ─── Admin ────────────────────────────────────────────────────

  @Patch(':id/status')
  @Roles(Role.ADMIN, Role.SUPER_ADMIN, Role.CONTENT_MODERATOR)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Moderate product status (Admin only)' })
  async moderateProduct(
    @CurrentUser('id') adminId: string,
    @Param('id') productId: string,
    @Body() dto: ModerateProductDto,
  ) {
    const data = await this.productsService.moderateProduct(adminId, productId, dto);
    return { success: true, data, message: 'Product status updated' };
  }
}
