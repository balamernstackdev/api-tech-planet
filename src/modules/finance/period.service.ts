import { prisma } from '../../config/database';
import { AppError } from '../../utils/AppError';

export class FinancialPeriodService {
  
  static async getPeriods() {
    return await prisma.financialPeriod.findMany({
      orderBy: { startDate: 'desc' }
    });
  }

  static async getActivePeriod(date: Date) {
    const period = await prisma.financialPeriod.findFirst({
      where: {
        startDate: { lte: date },
        endDate: { gte: date },
      }
    });
    return period;
  }

  static async createPeriod(data: { name: string; startDate: string; endDate: string }) {
    const existing = await prisma.financialPeriod.findUnique({ where: { name: data.name } });
    if (existing) throw new AppError(400, 'Period name already exists');

    return await prisma.financialPeriod.create({
      data: {
        name: data.name,
        startDate: new Date(data.startDate),
        endDate: new Date(data.endDate),
        status: 'OPEN'
      }
    });
  }

  static async lockPeriod(id: string) {
    return await prisma.financialPeriod.update({
      where: { id },
      data: { status: 'LOCKED' }
    });
  }

  static async validateDateIsUnlocked(date: Date) {
    const period = await this.getActivePeriod(date);
    if (period && period.status === 'LOCKED') {
      throw new AppError(400, `The financial period (${period.name}) for this date is LOCKED. You cannot post transactions in a locked period.`);
    }
    // If no period exists, we allow it, or we could strict enforce that a period must exist.
    // For now, allow if no period is explicitly locked.
    return true;
  }
}
