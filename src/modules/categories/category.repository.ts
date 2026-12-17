import { prisma } from '../../config/database';
import { Prisma } from '@prisma/client';

export class CategoryRepository {
  async findAll() {
    return prisma.category.findMany({
      where: { isActive: true, parentId: null },
      include: {
        _count: { select: { products: true } },
        children: {
          where: { isActive: true },
          include: {
            _count: { select: { products: true } },
            children: {
              where: { isActive: true },
              include: {
                _count: { select: { products: true } }
              }
            }
          }
        }
      },
      orderBy: { sortOrder: 'asc' }
    });
  }

  async findAdminAll() {
    return prisma.category.findMany({
      orderBy: { createdAt: 'desc' },
      include: { parent: true }
    });
  }

  async findBySlug(slug: string) {
    return prisma.category.findUnique({
      where: { slug }
    });
  }

  async findById(id: string) {
    return prisma.category.findUnique({
      where: { id },
      include: { children: true, products: { take: 1 } }
    });
  }

  async create(data: Prisma.CategoryCreateInput) {
    return prisma.category.create({ data });
  }

  async update(id: string, data: Prisma.CategoryUpdateInput) {
    return prisma.category.update({ where: { id }, data });
  }

  async delete(id: string) {
    return prisma.category.delete({ where: { id } });
  }
}
