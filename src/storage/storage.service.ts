import { Injectable, Logger, InternalServerErrorException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import ImageKit from 'imagekit';
import { MulterFile } from '../common/types/multer.type';

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private imagekit: ImageKit;

  constructor(private configService: ConfigService) {
    this.imagekit = new ImageKit({
      publicKey: this.configService.get<string>('storage.imagekitPublicKey') || '',
      privateKey: this.configService.get<string>('storage.imagekitPrivateKey') || '',
      urlEndpoint: this.configService.get<string>('storage.imagekitUrlEndpoint') || '',
    });
  }

  async uploadProductImage(
    file: MulterFile,
    productId: string,
  ): Promise<{ url: string; fileId: string }> {
    try {
      const fileName = `product_${productId}_${Date.now()}_${file.originalname}`;

      const result = await this.imagekit.upload({
        file: file.buffer,
        fileName,
        folder: `/burumal/products/${productId}`,
        tags: ['product', productId],
      });

      return { url: result.url, fileId: result.fileId };
    } catch (error) {
      this.logger.error(`ImageKit upload failed: ${error.message}`);
      throw new InternalServerErrorException('Failed to upload image');
    }
  }

  async deleteFile(fileId: string): Promise<void> {
    try {
      await this.imagekit.deleteFile(fileId);
    } catch (error) {
      // Log but don't throw — orphaned files can be cleaned up later
      this.logger.warn(`ImageKit delete failed for fileId ${fileId}: ${error.message}`);
    }
  }

  getAuthParams() {
    return this.imagekit.getAuthenticationParameters();
  }
}
