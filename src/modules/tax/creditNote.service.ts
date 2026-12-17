import { PrismaClient, Prisma } from '@prisma/client';

const prisma = new PrismaClient();

export const CreditNoteService = {
  createCreditNote: async (data: {
    originalInvoiceId: string,
    reason: string,
    taxableAdjustment: number,
    cgstAdjustment: number,
    sgstAdjustment: number,
    igstAdjustment: number,
  }) => {
    return await prisma.$transaction(async (tx) => {
      // Basic validation
      const invoice = await tx.invoice.findUnique({ where: { id: data.originalInvoiceId } });
      if (!invoice) throw new Error("Invoice not found");
      
      const totalAdjustment = new Prisma.Decimal(data.taxableAdjustment)
        .plus(data.cgstAdjustment)
        .plus(data.sgstAdjustment)
        .plus(data.igstAdjustment);

      const cnNumber = `CN/${Date.now().toString().slice(-6)}`; // Simple sequential identifier for now

      const creditNote = await tx.creditNote.create({
        data: {
          creditNoteNumber: cnNumber,
          originalInvoiceId: data.originalInvoiceId,
          reason: data.reason,
          taxableAdjustment: data.taxableAdjustment,
          cgstAdjustment: data.cgstAdjustment,
          sgstAdjustment: data.sgstAdjustment,
          igstAdjustment: data.igstAdjustment,
          totalAdjustment
        }
      });

      // Also log reversal tax transactions
      const taxes = [
        { type: 'CGST', amount: data.cgstAdjustment },
        { type: 'SGST', amount: data.sgstAdjustment },
        { type: 'IGST', amount: data.igstAdjustment },
      ];
      
      for (const tax of taxes) {
        if (new Prisma.Decimal(tax.amount).greaterThan(0)) {
          await tx.taxTransaction.create({
            data: {
              creditNoteId: creditNote.id,
              type: 'RETURN',
              taxType: tax.type,
              amount: new Prisma.Decimal(tax.amount).negated() // Credit notes negate tax
            }
          });
        }
      }

      return creditNote;
    });
  },

  getCreditNotes: async () => {
    return await prisma.creditNote.findMany({
      orderBy: { createdAt: 'desc' },
      include: { originalInvoice: true }
    });
  },

  getCreditNoteById: async (id: string) => {
    return await prisma.creditNote.findUnique({
      where: { id },
      include: { originalInvoice: true }
    });
  }
};
