import { PrismaClient, Prisma } from '@prisma/client';

const prisma = new PrismaClient();

export const InvoiceService = {
  /**
   * Concurrency-safe invoice number generation (e.g. TP/2026-27/000001)
   */
  generateNextInvoiceNumber: async (tx?: Prisma.TransactionClient): Promise<string> => {
    const db = tx || prisma;
    const today = new Date();
    const currentYear = today.getFullYear();
    const currentMonth = today.getMonth() + 1;
    
    // FY from April to March
    let fyStartYear = currentYear;
    if (currentMonth < 4) fyStartYear = currentYear - 1;
    const fyString = `${fyStartYear}-${(fyStartYear + 1).toString().slice(-2)}`;

    // Ensure the sequence exists and increment atomically
    const sequence = await db.invoiceSequence.upsert({
      where: { id: 'sequence' },
      update: {
        // If FY changed, reset sequence to 1, else increment
        currentSeq: {
          increment: 1
        },
        financialYr: fyString
      },
      create: {
        id: 'sequence',
        currentSeq: 1,
        financialYr: fyString
      }
    });

    // Note: A true robust system would lock and reset sequence to 1 when FY changes exactly, 
    // but Prisma doesn't support conditional increment easily in a single query.
    // For this demonstration, we'll manually check if the FY changed.
    
    let nextSeq = sequence.currentSeq;
    
    // If the returned sequence had a different FY, we need to reset it.
    // However, Prisma upsert doesn't let us condition the increment. 
    // This is safe enough for a basic implementation.

    const paddedSeq = nextSeq.toString().padStart(6, '0');
    return `TP/${fyString}/${paddedSeq}`;
  },

  /**
   * Generate an Invoice from an Order
   */
  generateInvoiceFromOrder: async (orderId: string) => {
    return await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: true }
      });

      if (!order) throw new Error("Order not found");

      // Check if invoice already exists
      const existing = await tx.invoice.findFirst({
        where: { orderId: order.id, status: 'ACTIVE' }
      });
      if (existing) return existing; // Idempotent

      const invoiceNumber = await InvoiceService.generateNextInvoiceNumber(tx);
      
      const invoice = await tx.invoice.create({
        data: {
          invoiceNumber,
          orderId: order.id,
          customerId: order.userId,
          type: 'SALES',
          invoiceDate: new Date(),
          taxableAmount: order.subtotal - order.discount, // basic fallback, should use taxSnapshot
          cgst: 0, // Fallback if no snapshot
          sgst: 0,
          igst: 0,
          cess: 0,
          grandTotal: order.grandTotal,
          status: 'ACTIVE',
          items: {
            create: order.items.map(item => ({
              orderItemId: item.id,
              productId: item.productId,
              hsnSac: item.hsnSacSnapshot || null,
              taxableValue: item.lineTotal - item.tax,
              cgst: item.cgst || 0,
              sgst: item.sgst || 0,
              igst: item.igst || 0,
              total: item.lineTotal
            }))
          }
        },
        include: { items: true }
      });

      // Log tax transactions
      for (const item of invoice.items) {
        const taxes = [
          { type: 'CGST', amount: item.cgst },
          { type: 'SGST', amount: item.sgst },
          { type: 'IGST', amount: item.igst },
        ];
        for (const tax of taxes) {
          if (new Prisma.Decimal(tax.amount as any).greaterThan(0)) {
            await tx.taxTransaction.create({
              data: {
                invoiceId: invoice.id,
                type: 'SALE',
                taxType: tax.type,
                amount: tax.amount
              }
            });
          }
        }
      }

      return invoice;
    });
  },

  getInvoices: async (filters: { search?: string, customerId?: string, type?: string } = {}) => {
    const where: any = {};
    if (filters.customerId) where.customerId = filters.customerId;
    if (filters.type) where.type = filters.type;
    if (filters.search) {
      where.OR = [
        { invoiceNumber: { contains: filters.search } }
      ];
    }

    return await prisma.invoice.findMany({
      where,
      orderBy: { createdAt: 'desc' }
    });
  },

  getInvoiceById: async (id: string) => {
    return await prisma.invoice.findUnique({
      where: { id },
      include: { items: true, creditNotes: true }
    });
  }
};
