import { prisma } from '../../config/database';
import { AppError } from '../../utils/AppError';

export class AccountService {
  
  static async getAccounts(query: any) {
    const { search, type, isActive } = query;
    const filter: any = {};
    if (search) {
      filter.OR = [
        { name: { contains: search } },
        { code: { contains: search } }
      ];
    }
    if (type) {
      filter.type = type;
    }
    if (isActive !== undefined) {
      filter.isActive = isActive === 'true';
    }

    return await prisma.account.findMany({
      where: filter,
      orderBy: { code: 'asc' }
    });
  }

  static async getAccountByCode(code: string) {
    return await prisma.account.findUnique({ where: { code } });
  }

  static async createAccount(data: { code: string; name: string; type: string; description?: string }) {
    const existing = await prisma.account.findUnique({ where: { code: data.code } });
    if (existing) throw new AppError(400, 'Account code already exists');
    
    return await prisma.account.create({ data });
  }

  static async updateAccount(id: string, data: { name?: string; description?: string; isActive?: boolean }) {
    return await prisma.account.update({
      where: { id },
      data
    });
  }

  static async deactivateAccount(id: string) {
    // Check if it's used in journal lines. We don't delete, we just deactivate.
    const count = await prisma.journalLine.count({ where: { accountId: id } });
    if (count > 0) {
      // Just deactivate
      return await prisma.account.update({
        where: { id },
        data: { isActive: false }
      });
    }
    
    // If not used, we can optionally delete, but safer to just deactivate
    return await prisma.account.update({
      where: { id },
      data: { isActive: false }
    });
  }
}
