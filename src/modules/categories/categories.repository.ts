import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';

@Injectable()
export class CategoriesRepository {
  constructor(private prisma: PrismaService) {}

  async findAll(onlyActive = true) {
    return this.prisma.category.findMany({
      where: onlyActive ? { isActive: true, parentId: null } : { parentId: null },
      include: {
        children: {
          where: onlyActive ? { isActive: true } : {},
          include: {
            children: {
              where: onlyActive ? { isActive: true } : {},
            },
          },
          orderBy: { sortOrder: 'asc' },
        },
      },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async findById(id: string) {
    return this.prisma.category.findUnique({
      where: { id },
      include: {
        parent: true,
        children: {
          include: { children: true },
          orderBy: { sortOrder: 'asc' },
        },
      },
    });
  }

  async findBySlug(slug: string) {
    return this.prisma.category.findUnique({ where: { slug } });
  }

  async create(data: {
    name: string;
    slug: string;
    description?: string;
    parentId?: string;
    imageUrl?: string;
    sortOrder?: number;
  }) {
    return this.prisma.category.create({ data });
  }

  async update(id: string, data: Partial<{
    name: string;
    slug: string;
    description: string;
    parentId: string;
    imageUrl: string;
    sortOrder: number;
    isActive: boolean;
  }>) {
    return this.prisma.category.update({ where: { id }, data });
  }

  async delete(id: string) {
    return this.prisma.category.delete({ where: { id } });
  }

  async hasProducts(id: string): Promise<boolean> {
    const count = await this.prisma.product.count({ where: { categoryId: id } });
    return count > 0;
  }

  async hasChildren(id: string): Promise<boolean> {
    const count = await this.prisma.category.count({ where: { parentId: id } });
    return count > 0;
  }
}
