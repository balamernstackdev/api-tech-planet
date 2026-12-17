import { prisma } from '../../config/database';
import { AnalyticsService } from './analytics.service';
import { Prisma } from '@prisma/client';

export class OverviewAnalyticsService extends AnalyticsService {
  
  static async getOverview(startDate: Date, endDate: Date) {
    const dateFilter = this.getDateFilter(startDate, endDate);

    // 1. Orders & Sales
    const orderAgg = await prisma.order.aggregate({
      where: {
        createdAt: dateFilter,
        orderStatus: { notIn: ['CANCELLED', 'RETURNED'] }
      },
      _count: { id: true },
      _sum: {
        grandTotal: true,
        subtotal: true,
        taxAmount: true,
      }
    });

    const totalOrders = orderAgg._count.id;
    const grossRevenue = new Prisma.Decimal(orderAgg._sum.grandTotal ?? 0);
    const netRevenue = new Prisma.Decimal(orderAgg._sum.subtotal ?? 0);
    const aov = totalOrders > 0 ? grossRevenue.dividedBy(totalOrders) : new Prisma.Decimal(0);

    // 2. Customers
    const totalCustomers = await prisma.user.count({
      where: {
        role: { name: 'CUSTOMER' },
        createdAt: dateFilter
      }
    });

    // 3. Refunds
    const refundAgg = await prisma.order.aggregate({
      where: { createdAt: dateFilter, paymentStatus: 'REFUNDED' },
      _sum: { grandTotal: true },
      _count: { id: true }
    });
    const totalRefunds = new Prisma.Decimal(refundAgg._sum.grandTotal ?? 0);

    // 4. Financial (from Ledger)
    // Querying JournalLines for Net Profit approximation (Revenue - Expense)
    const journalLines = await prisma.journalLine.groupBy({
      by: ['accountId'],
      where: {
        journalEntry: { date: dateFilter },
        account: { type: { in: ['REVENUE', 'EXPENSE'] } }
      },
      _sum: { debit: true, credit: true }
    });

    const accounts = await prisma.account.findMany({ where: { type: { in: ['REVENUE', 'EXPENSE'] } }});
    const accMap = new Map(accounts.map(a => [a.id, a.type]));

    let totalRev = new Prisma.Decimal(0);
    let totalExp = new Prisma.Decimal(0);

    for (const jl of journalLines) {
      const type = accMap.get(jl.accountId);
      const debit = jl._sum.debit || new Prisma.Decimal(0);
      const credit = jl._sum.credit || new Prisma.Decimal(0);
      if (type === 'REVENUE') {
        totalRev = totalRev.plus(credit.minus(debit));
      } else if (type === 'EXPENSE') {
        totalExp = totalExp.plus(debit.minus(credit));
      }
    }

    const netProfit = totalRev.minus(totalExp);
    let grossMargin = new Prisma.Decimal(0);
    if (totalRev.greaterThan(0)) {
      grossMargin = netProfit.dividedBy(totalRev).mul(100);
    }

    return {
      orders: totalOrders,
      grossRevenue,
      netRevenue,
      aov,
      newCustomers: totalCustomers,
      refundsAmount: totalRefunds,
      refundCount: refundAgg._count.id,
      netProfit,
      grossMargin
    };
  }

  // Helper for KPI comparison
  static async getOverviewWithComparison(startDate: Date, endDate: Date) {
    const current = await this.getOverview(startDate, endDate);
    
    // Calculate previous period
    const duration = endDate.getTime() - startDate.getTime();
    const prevStartDate = new Date(startDate.getTime() - duration);
    const prevEndDate = new Date(endDate.getTime() - duration);

    const previous = await this.getOverview(prevStartDate, prevEndDate);

    return {
      current,
      previous,
      dateRange: { startDate, endDate },
      prevDateRange: { startDate: prevStartDate, endDate: prevEndDate }
    };
  }
}
