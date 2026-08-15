import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { CategoriesRepository } from './categories.repository';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

@Injectable()
export class CategoriesService {
  constructor(private categoriesRepo: CategoriesRepository) {}

  async getAll(onlyActive = true) {
    return this.categoriesRepo.findAll(onlyActive);
  }

  async getById(id: string) {
    const category = await this.categoriesRepo.findById(id);
    if (!category) throw new NotFoundException('Category not found');
    return category;
  }

  async create(dto: CreateCategoryDto) {
    const slug = generateSlug(dto.name);

    const existing = await this.categoriesRepo.findBySlug(slug);
    if (existing) {
      throw new ConflictException('A category with this name already exists');
    }

    if (dto.parentId) {
      const parent = await this.categoriesRepo.findById(dto.parentId);
      if (!parent) throw new NotFoundException('Parent category not found');
    }

    return this.categoriesRepo.create({
      name: dto.name,
      slug,
      description: dto.description,
      parentId: dto.parentId,
      imageUrl: dto.imageUrl,
      sortOrder: dto.sortOrder ?? 0,
    });
  }

  async update(id: string, dto: UpdateCategoryDto) {
    const category = await this.categoriesRepo.findById(id);
    if (!category) throw new NotFoundException('Category not found');

    const updateData: any = { ...dto };

    if (dto.name && dto.name !== category.name) {
      const slug = generateSlug(dto.name);
      const existing = await this.categoriesRepo.findBySlug(slug);
      if (existing && existing.id !== id) {
        throw new ConflictException('A category with this name already exists');
      }
      updateData.slug = slug;
    }

    return this.categoriesRepo.update(id, updateData);
  }

  async delete(id: string) {
    const category = await this.categoriesRepo.findById(id);
    if (!category) throw new NotFoundException('Category not found');

    const hasProducts = await this.categoriesRepo.hasProducts(id);
    if (hasProducts) {
      throw new BadRequestException('Cannot delete a category that has products');
    }

    const hasChildren = await this.categoriesRepo.hasChildren(id);
    if (hasChildren) {
      throw new BadRequestException('Cannot delete a category that has subcategories');
    }

    await this.categoriesRepo.delete(id);
    return { message: 'Category deleted successfully' };
  }
}
