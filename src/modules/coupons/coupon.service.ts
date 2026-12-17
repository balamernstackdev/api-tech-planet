import { prisma } from '../../config/database';
import { AppError } from '../../utils/AppError';
import { Coupon } from '@prisma/client';

export class CouponService {
  /**
   * Validate a coupon code and calculate the discount for a given subtotal.
   * Ensures the coupon is active, within date range, meets minimum order,
   * and respects usage limits.
   */
  public async validateCoupon(
    code: string,
    userId: string,
    subtotal: number
  ): Promise<{ coupon: Coupon; discountAmount: number }> {
    const coupon = await prisma.coupon.findUnique({ where: { code } });

    if (!coupon) {
      throw new AppError('Invalid coupon code', 400);
    }

    if (!coupon.isActive) {
      throw new AppError('This coupon is no longer active', 400);
    }

    const now = new Date();
    if (now < coupon.startDate || now > coupon.endDate) {
      throw new AppError('This coupon is expired or not yet valid', 400);
    }

    if (subtotal < coupon.minimumOrderAmount) {
      throw new AppError(`Minimum order amount of ₹${coupon.minimumOrderAmount} not met`, 400);
    }

    // Check global usage limit
    if (coupon.usageLimit !== null) {
      const globalUsageCount = await prisma.couponUsage.count({
        where: { couponId: coupon.id }
      });
      if (globalUsageCount >= coupon.usageLimit) {
        throw new AppError('Coupon usage limit reached', 400);
      }
    }

    // Check per-user limit
    const userUsageCount = await prisma.couponUsage.count({
      where: { couponId: coupon.id, userId }
    });
    if (userUsageCount >= coupon.perUserLimit) {
      throw new AppError('You have already used this coupon the maximum allowed times', 400);
    }

    // Calculate discount
    let discountAmount = 0;
    if (coupon.discountType === 'PERCENTAGE') {
      discountAmount = (subtotal * coupon.discountValue) / 100;
      if (coupon.maximumDiscount && discountAmount > coupon.maximumDiscount) {
        discountAmount = coupon.maximumDiscount;
      }
    } else if (coupon.discountType === 'FIXED') {
      discountAmount = coupon.discountValue;
    }

    // Ensure we don't discount more than the subtotal
    if (discountAmount > subtotal) {
      discountAmount = subtotal;
    }

    return { coupon, discountAmount };
  }

  public async getCoupons() {
    return prisma.coupon.findMany({ orderBy: { createdAt: 'desc' } });
  }

  public async getCoupon(id: string) {
    const coupon = await prisma.coupon.findUnique({ where: { id } });
    if (!coupon) throw new AppError('Coupon not found', 404);
    return coupon;
  }

  public async createCoupon(data: any) {
    const existing = await prisma.coupon.findUnique({ where: { code: data.code } });
    if (existing) throw new AppError('Coupon code already exists', 409);

    return prisma.coupon.create({ data });
  }

  public async updateCoupon(id: string, data: any) {
    return prisma.coupon.update({
      where: { id },
      data
    });
  }

  public async deleteCoupon(id: string) {
    return prisma.coupon.delete({ where: { id } });
  }
}
