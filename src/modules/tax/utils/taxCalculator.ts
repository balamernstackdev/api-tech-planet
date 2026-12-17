import { Prisma } from '@prisma/client';

export interface TaxCalculationParams {
  itemPrice: number | Prisma.Decimal;
  quantity: number;
  discountAmount?: number | Prisma.Decimal; // Discount per line total
  taxIncluded: boolean;
  gstRate: number | Prisma.Decimal;
  cgstRate: number | Prisma.Decimal;
  sgstRate: number | Prisma.Decimal;
  igstRate: number | Prisma.Decimal;
  cessRate: number | Prisma.Decimal;
  isInterState: boolean;
}

export interface TaxCalculationResult {
  unitPrice: Prisma.Decimal; // Base price of a single unit before tax
  quantity: number;
  subtotal: Prisma.Decimal; // Qty * unitPrice before tax
  discount: Prisma.Decimal;
  taxableValue: Prisma.Decimal; // subtotal - discount
  cgst: Prisma.Decimal;
  sgst: Prisma.Decimal;
  igst: Prisma.Decimal;
  cess: Prisma.Decimal;
  totalTax: Prisma.Decimal;
  lineTotal: Prisma.Decimal; // taxableValue + totalTax
}

/**
 * Robust Tax Calculation Engine using Prisma.Decimal to prevent floating-point errors.
 */
export const calculateTax = (params: TaxCalculationParams): TaxCalculationResult => {
  const quantity = new Prisma.Decimal(params.quantity);
  const rawItemPrice = new Prisma.Decimal(params.itemPrice);
  const discount = new Prisma.Decimal(params.discountAmount || 0);
  const gstRate = new Prisma.Decimal(params.gstRate);
  
  let unitPriceBase: Prisma.Decimal;

  // Determine base price before tax
  if (params.taxIncluded) {
    // If tax included, basePrice = rawItemPrice / (1 + gstRate/100)
    const divisor = new Prisma.Decimal(1).plus(gstRate.dividedBy(100));
    unitPriceBase = rawItemPrice.dividedBy(divisor);
  } else {
    unitPriceBase = rawItemPrice;
  }

  const subtotal = unitPriceBase.times(quantity);
  let taxableValue = subtotal.minus(discount);

  if (taxableValue.lessThan(0)) taxableValue = new Prisma.Decimal(0);

  let cgst = new Prisma.Decimal(0);
  let sgst = new Prisma.Decimal(0);
  let igst = new Prisma.Decimal(0);
  const cessRate = new Prisma.Decimal(params.cessRate);
  const cess = taxableValue.times(cessRate).dividedBy(100);

  if (params.isInterState) {
    const igstRate = new Prisma.Decimal(params.igstRate);
    igst = taxableValue.times(igstRate).dividedBy(100);
  } else {
    const cgstRate = new Prisma.Decimal(params.cgstRate);
    const sgstRate = new Prisma.Decimal(params.sgstRate);
    cgst = taxableValue.times(cgstRate).dividedBy(100);
    sgst = taxableValue.times(sgstRate).dividedBy(100);
  }

  const totalTax = cgst.plus(sgst).plus(igst).plus(cess);
  const lineTotal = taxableValue.plus(totalTax);

  // Return exactly 2 decimal precision rounded appropriately for financial records
  return {
    unitPrice: unitPriceBase.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
    quantity: params.quantity,
    subtotal: subtotal.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
    discount: discount.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
    taxableValue: taxableValue.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
    cgst: cgst.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
    sgst: sgst.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
    igst: igst.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
    cess: cess.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
    totalTax: totalTax.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
    lineTotal: lineTotal.toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP),
  };
};
