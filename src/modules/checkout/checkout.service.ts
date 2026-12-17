import { Request, Response } from 'express';
import { CartService } from '../cart/cart.service';
import { CouponService } from '../coupons/coupon.service';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { shippingService } from '../shipping/shipping.service';
import { calculateTax } from '../tax/utils/taxCalculator';
import { AppError } from '../../utils/AppError';
import { prisma } from '../../config/database';

export class CheckoutService {
  private cartService = new CartService();
  private couponService = new CouponService();
  private loyaltyService = new LoyaltyService();

  public async validateCheckout(
    req: Request,
    res: Response,
    payload: {
      addressId?: string;
      deliveryMethod: string;
      couponCode?: string;
      loyaltyPoints?: number;
    }
  ) {
    if (!req.user) {
      throw new AppError('Authentication required for checkout', 401);
    }
    const userId = req.user.id;

    // 1. Validate Cart & Inventory
    const cartItems = await this.cartService.getCart(req, res);
    if (!cartItems.items || cartItems.items.length === 0) {
      throw new AppError('Cart is empty', 400);
    }

    let subtotal = 0;
    let productDiscount = 0; // The difference between MRP and selling price

    const mappedItems = cartItems.items.map((item: any) => {
      if (!item.isAvailable) {
        throw new AppError(`Item ${item.product.name} is out of stock or unavailable`, 400);
      }
      if (item.availableStock < item.quantity) {
        throw new AppError(`Insufficient stock for ${item.product.name}. Available: ${item.availableStock}`, 400);
      }
      
      subtotal += item.lineTotal;
      productDiscount += (item.mrp - item.unitPrice) * item.quantity;

      return {
        id: item.id,
        productId: item.product.id,
        variantId: item.variant?.id,
        name: item.product.name,
        image: item.product.image,
        sku: item.variant?.sku,
        variantName: item.variant?.label,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        mrp: item.mrp,
        lineTotal: item.lineTotal,
        hsnSacCode: item.product.hsnSacCode,
        taxIncluded: item.product.taxIncluded
      };
    });

    // 2. Validate Address (if provided)
    let address = null;
    if (payload.addressId) {
      address = await prisma.address.findFirst({
        where: { id: payload.addressId, userId }
      });
      if (!address) {
        throw new AppError('Address not found or does not belong to you', 404);
      }
    }

    // 3. Validation of Shipping is deferred since it requires the address.

    // 4. Validate Coupon (if provided)
    let couponDiscountAmount = 0;
    let couponDetails = null;

    if (payload.couponCode) {
      const { coupon, discountAmount } = await this.couponService.validateCoupon(
        payload.couponCode,
        userId,
        subtotal
      );
      couponDiscountAmount = discountAmount;
      couponDetails = {
        id: coupon.id,
        code: coupon.code,
        discountType: coupon.discountType,
        value: coupon.discountValue,
      };
    }

    // 5. Validate Loyalty Points
    let loyaltyDiscountAmount = 0;
    if (payload.loyaltyPoints && payload.loyaltyPoints > 0) {
      const account = await this.loyaltyService.getBalance(userId);
      if (account.availablePoints < payload.loyaltyPoints) {
        throw new AppError('Insufficient loyalty points', 400);
      }
      loyaltyDiscountAmount = await this.loyaltyService.calculateRedemptionValue(payload.loyaltyPoints, subtotal);
    }

    // 6. Calculate Totals
    const shipping = await shippingService.calculateShipping(
      subtotal, 
      payload.deliveryMethod, 
      address ? {
        country: address.country,
        state: address.state,
        city: address.city,
        pincode: address.pincode
      } : {}
    );
    
    // Default tax calculation (mock store state)
    const storeState = 'Maharashtra';
    const customerState = address?.state || 'Maharashtra';
    const isInterState = storeState !== customerState;

    let totalTax = 0;
    
    const taxedItems = mappedItems.map(item => {
      // Find tax rates from item.hsnSacCode or use defaults
      const taxRate = item.hsnSacCode?.taxRate;
      
      const taxRes = calculateTax({
        itemPrice: item.unitPrice,
        quantity: item.quantity,
        discountAmount: 0, // Simplified: line level discount logic could be applied here
        taxIncluded: item.taxIncluded ?? true,
        gstRate: taxRate?.gstRate || 18,
        cgstRate: taxRate?.cgst || 9,
        sgstRate: taxRate?.sgst || 9,
        igstRate: taxRate?.igst || 18,
        cessRate: taxRate?.cess || 0,
        isInterState
      });

      totalTax += Number(taxRes.totalTax);
      
      return {
        ...item,
        taxDetails: taxRes
      };
    });

    const tax = totalTax;
    const grandTotal = subtotal - couponDiscountAmount - loyaltyDiscountAmount + shipping.shippingAmount + tax;

    return {
      items: taxedItems,
      totals: {
        subtotal,
        productDiscount,
        couponDiscount: couponDiscountAmount,
        loyaltyDiscount: loyaltyDiscountAmount,
        shipping: shipping.shippingAmount,
        tax,
        grandTotal
      },
      loyaltyPointsRedeemed: payload.loyaltyPoints || 0,
      coupon: couponDetails,
      addressSnapshot: address ? address : null,
      customerState,
      sellerState: storeState,
      deliveryMethod: payload.deliveryMethod,
      shippingDetails: shipping
    };
  }
}
