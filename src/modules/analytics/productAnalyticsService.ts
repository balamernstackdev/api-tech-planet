import { prisma } from '../../config/database';
import { AnalyticsService } from './analytics.service';
import { Prisma } from '@prisma/client';

export class ProductAnalyticsService extends AnalyticsService {
  
  static async getProductPerformance(startDate: Date, endDate: Date) {
    const items = await prisma.orderItem.findMany({
      where: {
        order: {
          createdAt: this.getDateFilter(startDate, endDate),
          orderStatus: { notIn: ['CANCELLED', 'RETURNED'] }
        }
      },
      include: {
        product: {
          include: { category: true }
        }
      }
    });

    const productMap = new Map<string, any>();

    items.forEach(item => {
      const pId = item.product.id;

      if (!productMap.has(pId)) {
        productMap.set(pId, {
          id: pId,
          sku: item.product.sku,
          name: item.product.name,
          category: item.product.category.name,
          unitsSold: 0,
          revenue: new Prisma.Decimal(0),
          cost: new Prisma.Decimal(0), // Would normally join with inventory/cost tracking
        });
      }

      const current = productMap.get(pId);
      current.unitsSold += item.quantity;
      current.revenue = current.revenue.plus(item.lineTotal);
      current.cost = current.cost.plus(new Prisma.Decimal(item.product.sellingPrice).mul(0.6).mul(item.quantity)); // Dummy COGS at 60% of current price for illustration, normally fetch from accounting
    });

    return Array.from(productMap.values()).map(p => ({
      ...p,
      grossProfit: p.revenue.minus(p.cost),
      margin: p.revenue.greaterThan(0) ? p.revenue.minus(p.cost).dividedBy(p.revenue).mul(100).toDecimalPlaces(2) : 0
    })).sort((a, b) => b.revenue.comparedTo(a.revenue));
  }
}
