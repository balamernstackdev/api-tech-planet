import { prisma } from '../../config/database';
import { AppError } from '../../utils/AppError';

export class LoyaltyService {
  public async getBalance(userId: string) {
    let account = await prisma.loyaltyAccount.findUnique({
      where: { userId }
    });

    if (!account) {
      account = await prisma.loyaltyAccount.create({
        data: { userId }
      });
    }

    return account;
  }

  public async getTransactions(userId: string, query: any) {
    const page = parseInt(query.page || '1');
    const limit = parseInt(query.limit || '10');
    const skip = (page - 1) * limit;

    const account = await this.getBalance(userId);

    const [total, transactions] = await Promise.all([
      prisma.loyaltyTransaction.count({ where: { accountId: account.id } }),
      prisma.loyaltyTransaction.findMany({
        where: { accountId: account.id },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit
      })
    ]);

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      transactions
    };
  }

  public async getActiveRules() {
    return prisma.loyaltyRule.findMany({
      where: {
        isActive: true,
        OR: [
          { startDate: null, endDate: null },
          { startDate: { lte: new Date() }, endDate: null },
          { startDate: null, endDate: { gte: new Date() } },
          { startDate: { lte: new Date() }, endDate: { gte: new Date() } }
        ]
      }
    });
  }

  // Calculate points for an order. Assuming "points" on rule is per 100 Rs of subtotal.
  public async calculateEarnablePoints(subtotal: number) {
    const rules = await this.getActiveRules();
    const purchaseRule = rules.find(r => r.ruleType === 'PURCHASE');
    
    if (!purchaseRule) return 0;
    if (purchaseRule.minimumValue && subtotal < purchaseRule.minimumValue) return 0;

    const earnable = Math.floor(subtotal / 100) * purchaseRule.points;
    
    if (purchaseRule.maximumValue && earnable > purchaseRule.maximumValue) {
      return purchaseRule.maximumValue;
    }

    return earnable;
  }

  // Redeem points value
  public async calculateRedemptionValue(points: number, subtotal: number) {
    const rules = await this.getActiveRules();
    const redemptionRule = rules.find(r => r.ruleType === 'REDEMPTION');
    
    if (!redemptionRule) throw new AppError('Redemption is not currently available', 400);

    if (points % redemptionRule.points !== 0) {
      throw new AppError(`Points must be redeemed in multiples of ${redemptionRule.points}`, 400);
    }

    const value = (points / redemptionRule.points) * (redemptionRule.conversionRate || 0);

    if (redemptionRule.maximumValue) {
      const maxDiscount = subtotal * (redemptionRule.maximumValue / 100);
      if (value > maxDiscount) {
        throw new AppError(`You can only cover up to ${redemptionRule.maximumValue}% of the order with points`, 400);
      }
    }

    return value;
  }

  // Execute point deduction
  public async deductPointsTx(tx: any, userId: string, points: number, referenceId: string, description: string) {
    const account = await tx.loyaltyAccount.findUnique({
      where: { userId }
    });

    if (!account || account.availablePoints < points) {
      throw new AppError('Insufficient loyalty points', 400);
    }

    const balanceBefore = account.availablePoints;
    const balanceAfter = balanceBefore - points;

    await tx.loyaltyAccount.update({
      where: { id: account.id },
      data: {
        availablePoints: balanceAfter,
        lifetimeRedeemed: account.lifetimeRedeemed + points
      }
    });

    await tx.loyaltyTransaction.create({
      data: {
        accountId: account.id,
        type: 'REDEEM',
        points: -points,
        balanceBefore,
        balanceAfter,
        referenceType: 'ORDER',
        referenceId,
        description
      }
    });
  }

  // Execute point earning
  public async awardPoints(userId: string, points: number, referenceType: string, referenceId: string, description: string) {
    return prisma.$transaction(async (tx) => {
      let account = await tx.loyaltyAccount.findUnique({
        where: { userId }
      });

      if (!account) {
        account = await tx.loyaltyAccount.create({ data: { userId } });
      }

      const balanceBefore = account.availablePoints;
      const balanceAfter = balanceBefore + points;

      await tx.loyaltyAccount.update({
        where: { id: account.id },
        data: {
          availablePoints: balanceAfter,
          lifetimeEarned: account.lifetimeEarned + points
        }
      });

      await tx.loyaltyTransaction.create({
        data: {
          accountId: account.id,
          type: 'EARN',
          points,
          balanceBefore,
          balanceAfter,
          referenceType,
          referenceId,
          description,
        }
      });

      return balanceAfter;
    });
  }
  
  public async reversePoints(userId: string, points: number, referenceType: string, referenceId: string, description: string) {
      return prisma.$transaction(async (tx) => {
      let account = await tx.loyaltyAccount.findUnique({
        where: { userId }
      });

      if (!account) return;

      const balanceBefore = account.availablePoints;
      const balanceAfter = balanceBefore - points;

      await tx.loyaltyAccount.update({
        where: { id: account.id },
        data: {
          availablePoints: balanceAfter,
          lifetimeEarned: Math.max(0, account.lifetimeEarned - points)
        }
      });

      await tx.loyaltyTransaction.create({
        data: {
          accountId: account.id,
          type: 'REVERSAL',
          points: -points,
          balanceBefore,
          balanceAfter,
          referenceType,
          referenceId,
          description,
        }
      });

      return balanceAfter;
    });
  }
}
