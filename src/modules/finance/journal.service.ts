import { prisma } from '../../config/database';
import { AppError } from '../../utils/AppError';
import { Prisma } from '@prisma/client';
import { FinancialPeriodService } from './period.service';

export interface JournalLineInput {
  accountId: string;
  debit: number | Prisma.Decimal;
  credit: number | Prisma.Decimal;
  description?: string;
}

export interface JournalEntryInput {
  date: Date;
  description: string;
  referenceType?: string;
  referenceId?: string;
  lines: JournalLineInput[];
  createdBy?: string;
}

export class JournalService {

  /**
   * Generates a unique Journal Number (e.g., JE-2026-0001)
   */
  static async generateJournalNumber(tx: Prisma.TransactionClient): Promise<string> {
    const year = new Date().getFullYear();
    const count = await tx.journalEntry.count({
      where: {
        journalNumber: { startsWith: `JE-${year}-` }
      }
    });
    const seq = (count + 1).toString().padStart(5, '0');
    return `JE-${year}-${seq}`;
  }

  /**
   * Post a strictly balanced journal entry inside an external or internal transaction
   */
  static async postJournalEntry(input: JournalEntryInput, existingTx?: Prisma.TransactionClient) {
    // 1. Validate Date
    await FinancialPeriodService.validateDateIsUnlocked(input.date);

    // 2. Validate Lines exist
    if (!input.lines || input.lines.length < 2) {
      throw new AppError(400, 'A journal entry must have at least two lines.');
    }

    // 3. Validate Debit == Credit exactly using Decimal
    let totalDebit = new Prisma.Decimal(0);
    let totalCredit = new Prisma.Decimal(0);

    for (const line of input.lines) {
      totalDebit = totalDebit.plus(line.debit);
      totalCredit = totalCredit.plus(line.credit);
    }

    if (!totalDebit.equals(totalCredit)) {
      throw new AppError(400, `Journal entry unbalanced. Debits: ${totalDebit.toString()}, Credits: ${totalCredit.toString()}`);
    }

    // 4. Ensure we execute inside a transaction
    const execute = async (tx: Prisma.TransactionClient) => {
      // Create idempotency check if referenceId exists
      if (input.referenceId && input.referenceType) {
        const existingJE = await tx.journalEntry.findFirst({
          where: {
            referenceId: input.referenceId,
            referenceType: input.referenceType
          }
        });
        
        if (existingJE) {
          console.warn(`Idempotency check: Journal already exists for ${input.referenceType} ${input.referenceId}. Skipping.`);
          return existingJE; // Silent idempotency
        }
      }

      const journalNumber = await this.generateJournalNumber(tx);

      return await tx.journalEntry.create({
        data: {
          journalNumber,
          date: input.date,
          description: input.description,
          referenceType: input.referenceType,
          referenceId: input.referenceId,
          createdBy: input.createdBy,
          lines: {
            create: input.lines.map(line => ({
              accountId: line.accountId,
              debit: line.debit,
              credit: line.credit,
              description: line.description
            }))
          }
        },
        include: { lines: true }
      });
    };

    if (existingTx) {
      return await execute(existingTx);
    } else {
      return await prisma.$transaction(execute);
    }
  }

  static async getJournalEntries(query: any) {
    const { referenceType, referenceId, startDate, endDate, skip, take } = query;
    const filter: any = {};
    
    if (referenceType) filter.referenceType = referenceType;
    if (referenceId) filter.referenceId = referenceId;
    if (startDate && endDate) {
      filter.date = { gte: new Date(startDate as string), lte: new Date(endDate as string) };
    }

    return await prisma.journalEntry.findMany({
      where: filter,
      include: {
        lines: {
          include: { account: true }
        }
      },
      orderBy: { date: 'desc' },
      skip: skip ? Number(skip) : 0,
      take: take ? Number(take) : 50
    });
  }

}
