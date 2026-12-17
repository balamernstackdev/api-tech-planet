import { prisma } from '../../config/database';
import { Prisma } from '@prisma/client';

export class LedgerService {

  /**
   * Generates a Trial Balance
   * Total Debits MUST equal Total Credits
   */
  static async getTrialBalance() {
    // We aggregate lines grouped by Account
    const aggregations = await prisma.journalLine.groupBy({
      by: ['accountId'],
      _sum: {
        debit: true,
        credit: true
      }
    });

    const accounts = await prisma.account.findMany();
    const accountMap = new Map(accounts.map(a => [a.id, a]));

    let totalDebit = new Prisma.Decimal(0);
    let totalCredit = new Prisma.Decimal(0);

    const lines = aggregations.map(agg => {
      const acc = accountMap.get(agg.accountId);
      const debit = agg._sum.debit || new Prisma.Decimal(0);
      const credit = agg._sum.credit || new Prisma.Decimal(0);

      totalDebit = totalDebit.plus(debit);
      totalCredit = totalCredit.plus(credit);

      // Determine balance based on account type (Normal Balances)
      // Asset/Expense normally debit. Liability/Equity/Revenue normally credit.
      let balance = new Prisma.Decimal(0);
      if (acc?.type === 'ASSET' || acc?.type === 'EXPENSE') {
        balance = debit.minus(credit);
      } else {
        balance = credit.minus(debit);
      }

      return {
        accountCode: acc?.code || 'UNK',
        accountName: acc?.name || 'Unknown',
        type: acc?.type || 'UNKNOWN',
        totalDebit: debit,
        totalCredit: credit,
        balance
      };
    });

    lines.sort((a, b) => a.accountCode.localeCompare(b.accountCode));

    return {
      lines,
      totalDebit,
      totalCredit,
      difference: totalDebit.minus(totalCredit) // MUST be exactly 0
    };
  }

  /**
   * Generates a simple P&L for a date range
   */
  static async getProfitAndLoss(startDate: Date, endDate: Date) {
    const lines = await prisma.journalLine.findMany({
      where: {
        journalEntry: {
          date: {
            gte: startDate,
            lte: endDate
          }
        },
        account: {
          type: { in: ['REVENUE', 'EXPENSE'] }
        }
      },
      include: {
        account: true
      }
    });

    let totalRevenue = new Prisma.Decimal(0);
    let totalExpense = new Prisma.Decimal(0);

    const revenueLines: Record<string, Prisma.Decimal> = {};
    const expenseLines: Record<string, Prisma.Decimal> = {};

    for (const line of lines) {
      if (line.account.type === 'REVENUE') {
        const net = line.credit.minus(line.debit); // Revenue normal balance is credit
        revenueLines[line.account.name] = (revenueLines[line.account.name] || new Prisma.Decimal(0)).plus(net);
        totalRevenue = totalRevenue.plus(net);
      } else if (line.account.type === 'EXPENSE') {
        const net = line.debit.minus(line.credit); // Expense normal balance is debit
        expenseLines[line.account.name] = (expenseLines[line.account.name] || new Prisma.Decimal(0)).plus(net);
        totalExpense = totalExpense.plus(net);
      }
    }

    return {
      revenue: revenueLines,
      totalRevenue,
      expenses: expenseLines,
      totalExpense,
      netProfit: totalRevenue.minus(totalExpense)
    };
  }
}
