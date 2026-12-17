import { prisma } from '../../config/database';
import { AnalyticsService } from './analytics.service';
import { Prisma } from '@prisma/client';

export class SalesAnalyticsService extends AnalyticsService {
  
  static async getSalesTrend(startDate: Date, endDate: Date, interval: 'daily' | 'weekly' | 'monthly') {
    const dateFilter = this.getDateFilter(startDate, endDate);
    
    const orders = await prisma.order.findMany({
      where: {
        createdAt: dateFilter,
        orderStatus: { notIn: ['CANCELLED', 'RETURNED'] }
      },
      select: {
        id: true,
        grandTotal: true,
        createdAt: true
      },
      orderBy: { createdAt: 'asc' }
    });

    const trendMap = new Map<string, { revenue: Prisma.Decimal, orders: number }>();

    orders.forEach(order => {
      let key = '';
      const date = order.createdAt;
      
      if (interval === 'daily') {
        key = date.toISOString().split('T')[0];
      } else if (interval === 'monthly') {
        key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      } else {
        // Simple weekly bucketing
        const firstDay = new Date(date.setDate(date.getDate() - date.getDay()));
        key = firstDay.toISOString().split('T')[0];
      }

      const current = trendMap.get(key) || { revenue: new Prisma.Decimal(0), orders: 0 };
      current.revenue = current.revenue.plus(order.grandTotal);
      current.orders += 1;
      trendMap.set(key, current);
    });

    return Array.from(trendMap.entries()).map(([date, data]) => ({
      date,
      revenue: data.revenue,
      orders: data.orders
    }));
  }

  static async getSalesByCategory(startDate: Date, endDate: Date) {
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

    const categoryMap = new Map<string, { revenue: Prisma.Decimal, units: number, name: string }>();

    items.forEach(item => {
      const catId = item.product.categoryId;
      const catName = item.product.category.name;

      const current = categoryMap.get(catId) || { revenue: new Prisma.Decimal(0), units: 0, name: catName };
      current.revenue = current.revenue.plus(item.lineTotal);
      current.units += item.quantity;
      categoryMap.set(catId, current);
    });

    return Array.from(categoryMap.values()).sort((a, b) => b.revenue.comparedTo(a.revenue));
  }
}
