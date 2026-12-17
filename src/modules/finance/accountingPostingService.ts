import { Prisma } from '@prisma/client';
import { JournalService, JournalLineInput } from './journal.service';
import { AppError } from '../../utils/AppError';
import { prisma } from '../../config/database';

export class AccountingPostingService {

  // Configured Default Accounts (These would normally be loaded from DB settings)
  // For safety, we look them up dynamically or fail if missing.
  static async getAccountIdByCode(code: string, tx: Prisma.TransactionClient): Promise<string> {
    const acc = await tx.account.findUnique({ where: { code } });
    if (!acc) throw new AppError(500, `Critical Accounting Error: Required Account Code ${code} is missing from the Chart of Accounts.`);
    return acc.id;
  }

  /**
   * Post a SALE from an Order
   * Debits: Accounts Receivable (1200)
   * Credits: Product Sales Revenue (4100), Shipping Revenue (4200), Tax Payable (2200)
   */
  static async postSale(orderId: string, tx: Prisma.TransactionClient) {
    const order = await tx.order.findUnique({ where: { id: orderId }, include: { items: true } });
    if (!order) throw new AppError(404, 'Order not found');

    const arAccount = await this.getAccountIdByCode('1200', tx);
    const revenueAccount = await this.getAccountIdByCode('4100', tx);
    const shippingRevAccount = await this.getAccountIdByCode('4200', tx);
    const taxPayableAccount = await this.getAccountIdByCode('2200', tx);
    const discountAccount = await this.getAccountIdByCode('5200', tx); // Expense/Contra

    let totalRevenue = new Prisma.Decimal(0);
    let totalTax = new Prisma.Decimal(0);
    let totalDiscount = new Prisma.Decimal(0);

    for (const item of order.items) {
      totalRevenue = totalRevenue.plus(item.lineTotal); // Base total before tax
      totalTax = totalTax.plus(item.tax);
      totalDiscount = totalDiscount.plus(item.discount);
    }

    const shippingAmt = order.shippingAmount;
    const arAmount = order.totalAmount; // This is what the customer owes

    const lines: JournalLineInput[] = [];

    // Debit AR
    lines.push({ accountId: arAccount, debit: arAmount, credit: 0, description: `AR for Order ${order.orderNumber}` });

    // Debit Discounts if any
    const orderLevelDiscounts = Number(order.couponDiscountAmount) + Number(order.loyaltyDiscountAmount);
    if (orderLevelDiscounts > 0) {
      lines.push({ accountId: discountAccount, debit: orderLevelDiscounts, credit: 0, description: 'Order Level Discounts' });
    }

    // Credit Product Sales Revenue
    lines.push({ accountId: revenueAccount, debit: 0, credit: totalRevenue, description: `Product Revenue` });

    // Credit Tax
    if (totalTax.greaterThan(0)) {
      lines.push({ accountId: taxPayableAccount, debit: 0, credit: totalTax, description: `GST on Order` });
    }

    // Credit Shipping Revenue
    if (Number(shippingAmt) > 0) {
      lines.push({ accountId: shippingRevAccount, debit: 0, credit: shippingAmt, description: `Shipping Revenue` });
    }

    await JournalService.postJournalEntry({
      date: order.createdAt,
      description: `Sales Invoice for Order ${order.orderNumber}`,
      referenceType: 'SALE',
      referenceId: order.id,
      lines
    }, tx);
  }

  /**
   * Post a PAYMENT from a Customer
   * Debits: Cash/Bank (1100), Gateway Fees (5300)
   * Credits: Accounts Receivable (1200)
   */
  static async postPayment(paymentId: string, tx: Prisma.TransactionClient) {
    const payment = await tx.payment.findUnique({ where: { id: paymentId }, include: { order: true } });
    if (!payment) return;

    const cashAccount = await this.getAccountIdByCode('1100', tx);
    const arAccount = await this.getAccountIdByCode('1200', tx);
    const feeAccount = await this.getAccountIdByCode('5300', tx);

    const grossAmount = new Prisma.Decimal(payment.amount);
    
    // Gateway Fee Mock calculation (e.g. 2% + flat 3 rupees)
    const gatewayFee = grossAmount.mul(0.02).plus(3).toDecimalPlaces(2);
    const netReceived = grossAmount.minus(gatewayFee);

    const lines: JournalLineInput[] = [
      { accountId: cashAccount, debit: netReceived, credit: 0, description: 'Net Payment Received' },
      { accountId: feeAccount, debit: gatewayFee, credit: 0, description: 'Payment Gateway Fees' },
      { accountId: arAccount, debit: 0, credit: grossAmount, description: `Clear AR for Order ${payment.order?.orderNumber}` }
    ];

    await JournalService.postJournalEntry({
      date: payment.createdAt,
      description: `Payment Received for Order ${payment.order?.orderNumber}`,
      referenceType: 'PAYMENT',
      referenceId: payment.id,
      lines
    }, tx);
  }

  /**
   * Post a REFUND
   * Reverses Revenue and Tax, Debits Cash
   */
  static async postRefund(refundId: string, tx: Prisma.TransactionClient) {
    const refund = await tx.refund.findUnique({ where: { id: refundId }, include: { order: true } });
    if (!refund) return;

    const cashAccount = await this.getAccountIdByCode('1100', tx);
    const revenueAccount = await this.getAccountIdByCode('4100', tx);
    const taxPayableAccount = await this.getAccountIdByCode('2200', tx);

    // Simplified proportional reversal logic
    // For a real system we would calculate exact tax lines from returned items
    const refundRatio = new Prisma.Decimal(refund.amount).dividedBy(refund.order.totalAmount);
    const reversedTax = new Prisma.Decimal(refund.order.taxAmount).mul(refundRatio).toDecimalPlaces(2);
    const reversedRev = new Prisma.Decimal(refund.amount).minus(reversedTax);

    const lines: JournalLineInput[] = [
      { accountId: revenueAccount, debit: reversedRev, credit: 0, description: 'Revenue Reversal' },
      { accountId: taxPayableAccount, debit: reversedTax, credit: 0, description: 'Tax Reversal' },
      { accountId: cashAccount, debit: 0, credit: refund.amount, description: 'Refund Paid Out' }
    ];

    await JournalService.postJournalEntry({
      date: refund.createdAt,
      description: `Refund for Order ${refund.order.orderNumber}`,
      referenceType: 'REFUND',
      referenceId: refund.id,
      lines
    }, tx);
  }

  /**
   * Post a PURCHASE receipt
   * Debits: Inventory (1300)
   * Credits: Accounts Payable (2100)
   */
  static async postPurchase(purchaseOrderId: string, tx: Prisma.TransactionClient) {
    const po = await tx.purchaseOrder.findUnique({ where: { id: purchaseOrderId }, include: { supplier: true } });
    if (!po) return;

    const inventoryAccount = await this.getAccountIdByCode('1300', tx);
    const apAccount = await this.getAccountIdByCode('2100', tx);
    const inputTaxAccount = await this.getAccountIdByCode('1400', tx);

    // Simplified PO total (would normally aggregate lines)
    const lines: JournalLineInput[] = [
      { accountId: inventoryAccount, debit: po.subtotal, credit: 0, description: 'Inventory Received' },
      { accountId: inputTaxAccount, debit: po.taxTotal, credit: 0, description: 'Input GST' },
      { accountId: apAccount, debit: 0, credit: po.totalAmount, description: `AP to Supplier ${po.supplier.name}` }
    ];

    await JournalService.postJournalEntry({
      date: new Date(),
      description: `PO Received: ${po.poNumber}`,
      referenceType: 'PURCHASE',
      referenceId: po.id,
      lines
    }, tx);
  }

}
