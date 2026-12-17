import { prisma } from '../../config/database';
import { Prisma } from '@prisma/client';

export class ReviewRepository {
  async create(data: Prisma.ReviewUncheckedCreateInput) {
    return prisma.review.create({ data });
  }

  async update(id: string, data: Prisma.ReviewUpdateInput) {
    return prisma.review.update({
      where: { id },
      data
    });
  }

  async delete(id: string) {
    return prisma.review.delete({
      where: { id }
    });
  }

  async findById(id: string) {
    return prisma.review.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, firstName: true, lastName: true, email: true } },
        product: { select: { id: true, name: true, sku: true, images: { take: 1, where: { isPrimary: true } } } }
      }
    });
  }

  async findByProductAndUser(productId: string, userId: string) {
    return prisma.review.findFirst({
      where: { productId, userId }
    });
  }

  async findAllForProduct(productId: string, params: any) {
    const { page = 1, limit = 10, sort = 'newest' } = params;
    const skip = (page - 1) * limit;

    const where = { productId, status: 'APPROVED' };

    let orderBy: any = { createdAt: 'desc' };
    if (sort === 'oldest') orderBy = { createdAt: 'asc' };
    else if (sort === 'highest') orderBy = { rating: 'desc' };
    else if (sort === 'lowest') orderBy = { rating: 'asc' };

    const [total, reviews] = await prisma.$transaction([
      prisma.review.count({ where }),
      prisma.review.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          user: { select: { id: true, firstName: true, lastName: true } }
        }
      })
    ]);

    return { total, reviews, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findAllForCustomer(userId: string) {
    return prisma.review.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: {
        product: { select: { id: true, name: true, slug: true, images: { take: 1, where: { isPrimary: true } } } }
      }
    });
  }

  async findAllForAdmin(params: any) {
    const { page = 1, limit = 20, sort = 'newest', status, search } = params;
    const skip = (page - 1) * limit;

    const where: Prisma.ReviewWhereInput = {};
    if (status) where.status = status;

    if (search) {
      where.OR = [
        { title: { contains: search } },
        { comment: { contains: search } },
        { user: { firstName: { contains: search } } },
        { user: { lastName: { contains: search } } },
        { user: { email: { contains: search } } },
        { product: { name: { contains: search } } },
        { product: { sku: { contains: search } } }
      ];
    }

    let orderBy: any = { createdAt: 'desc' };
    if (sort === 'oldest') orderBy = { createdAt: 'asc' };
    else if (sort === 'highest') orderBy = { rating: 'desc' };
    else if (sort === 'lowest') orderBy = { rating: 'asc' };

    const [total, reviews] = await prisma.$transaction([
      prisma.review.count({ where }),
      prisma.review.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          user: { select: { id: true, firstName: true, lastName: true, email: true } },
          product: { select: { id: true, name: true, sku: true, images: { take: 1, where: { isPrimary: true } } } }
        }
      })
    ]);

    return { total, reviews, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async getProductRatingAggregation(productId: string) {
    const aggregations = await prisma.review.groupBy({
      by: ['rating'],
      where: { productId, status: 'APPROVED' },
      _count: { rating: true }
    });

    let totalReviews = 0;
    let sumRating = 0;
    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    for (const agg of aggregations) {
      totalReviews += agg._count.rating;
      sumRating += agg.rating * agg._count.rating;
      distribution[agg.rating] = agg._count.rating;
    }

    const averageRating = totalReviews > 0 ? Number((sumRating / totalReviews).toFixed(1)) : 0;

    return { averageRating, totalReviews, distribution };
  }

  async updateProductRatingCache(productId: string, averageRating: number, reviewCount: number) {
    return prisma.product.update({
      where: { id: productId },
      data: { averageRating, reviewCount }
    });
  }

  async findEligibleOrderItem(userId: string, productId: string) {
    return prisma.orderItem.findFirst({
      where: {
        productId,
        order: {
          userId,
          orderStatus: 'DELIVERED'
        },
        reviews: {
          none: {} // Cannot have an existing review on this order item
        }
      }
    });
  }
}
