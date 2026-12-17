import { prisma } from '../../config/database';
import { Prisma } from '@prisma/client';

export class BrandRepository {
  async findAll() {
    return prisma.brand.findMany({
      where: { isActive: true },
      include: {
        _count: {
          select: { products: { where: { status: 'ACTIVE' } } }
        }
      },
      orderBy: [
        { displayOrder: 'asc' },
        { name: 'asc' }
      ]
    });
  }

  async findAdminAll() {
    return prisma.brand.findMany({
      orderBy: { createdAt: 'desc' }
    });
  }

  async findBySlug(slug: string) {
    return prisma.brand.findUnique({
      where: { slug }
    });
  }

  async findById(id: string) {
    return prisma.brand.findUnique({
      where: { id },
      include: { products: { take: 1 } }
    });
  }

  async create(data: Prisma.BrandCreateInput) {
    return prisma.brand.create({ data });
  }

  async update(id: string, data: Prisma.BrandUpdateInput) {
    return prisma.brand.update({ where: { id }, data });
  }

  async delete(id: string) {
    return prisma.brand.delete({ where: { id } });
  }
}
