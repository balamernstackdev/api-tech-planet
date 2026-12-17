import { prisma } from '../../config/database';
import { AnalyticsService } from './analytics.service';
import { Prisma } from '@prisma/client';

export class CustomerAnalyticsService extends AnalyticsService {
  
  static async getCustomerMetrics(startDate: Date, endDate: Date) {
    const dateFilter = this.getDateFilter(startDate, endDate);

    const orders = await prisma.order.findMany({
      where: {
        createdAt: dateFilter,
        status: { notIn: ['CANCELLED'] }
      },
      select: {
        userId: true,
        totalAmount: true,
        createdAt: true
      }
    });

    const userMap = new Map<string, { orders: number, revenue: Prisma.Decimal, lastOrder: Date }>();

    orders.forEach(o => {
      const current = userMap.get(o.userId) || { orders: 0, revenue: new Prisma.Decimal(0), lastOrder: o.createdAt };
      current.orders += 1;
      current.revenue = current.revenue.plus(o.totalAmount);
      if (o.createdAt > current.lastOrder) {
        current.lastOrder = o.createdAt;
      }
      userMap.set(o.userId, current);
    });

    let newCustomers = 0;
    let returningCustomers = 0;
    let totalRev = new Prisma.Decimal(0);

    Array.from(userMap.values()).forEach(c => {
      totalRev = totalRev.plus(c.revenue);
      if (c.orders === 1) {
        newCustomers++;
      } else {
        returningCustomers++;
      }
    });

    return {
      activeCustomers: userMap.size,
      newCustomers,
      returningCustomers,
      totalRevenue: totalRev,
      aov: userMap.size > 0 ? totalRev.dividedBy(orders.length) : 0,
      ordersPerCustomer: userMap.size > 0 ? orders.length / userMap.size : 0
    };
  }

  static async getCohortAnalysis() {
    // simplified cohort based on signup month
    const users = await prisma.user.findMany({
      where: { role: 'CUSTOMER' },
      select: { id: true, createdAt: true }
    });

    const cohorts = new Map<string, { total: number, ids: Set<string> }>();

    users.forEach(u => {
      const month = `${u.createdAt.getFullYear()}-${String(u.createdAt.getMonth() + 1).padStart(2, '0')}`;
      if (!cohorts.has(month)) {
        cohorts.set(month, { total: 0, ids: new Set() });
      }
      cohorts.get(month)!.total += 1;
      cohorts.get(month)!.ids.add(u.id);
    });

    const orders = await prisma.order.findMany({
      where: { status: { notIn: ['CANCELLED'] } },
      select: { userId: true, createdAt: true }
    });

    const results = Array.from(cohorts.entries()).map(([month, data]) => {
      const month0Str = month;
      
      const retention = {
        m0: 100,
        m1: 0,
        m2: 0,
      };

      const m1Users = new Set();
      const m2Users = new Set();

      orders.forEach(o => {
        if (data.ids.has(o.userId)) {
          const oMonth = `${o.createdAt.getFullYear()}-${String(o.createdAt.getMonth() + 1).padStart(2, '0')}`;
          if (oMonth !== month0Str) {
            // simplified Month calculation
            const orderDate = o.createdAt;
            const cohortDate = new Date(`${month}-01`);
            const diffMonths = (orderDate.getFullYear() - cohortDate.getFullYear()) * 12 + (orderDate.getMonth() - cohortDate.getMonth());
            
            if (diffMonths === 1) m1Users.add(o.userId);
            if (diffMonths === 2) m2Users.add(o.userId);
          }
        }
      });

      return {
        cohort: month,
        acquired: data.total,
        m0: 100,
        m1: data.total > 0 ? Math.round((m1Users.size / data.total) * 100) : 0,
        m2: data.total > 0 ? Math.round((m2Users.size / data.total) * 100) : 0,
      };
    });

    return results.sort((a, b) => b.cohort.localeCompare(a.cohort));
  }
}
