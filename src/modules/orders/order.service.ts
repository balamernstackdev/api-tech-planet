import { prisma } from '../../config/database';
import { AppError } from '../../utils/AppError';
import { CheckoutService } from '../checkout/checkout.service';
import { InventoryService } from '../inventory/inventory.service';
import crypto from 'crypto';
import { Request, Response } from 'express';
import { NotificationService } from '../notifications/notification.service';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { InvoiceService } from '../tax/invoice.service';
import { AccountingPostingService } from '../finance/accountingPostingService';

export class OrderService {
  private checkoutService = new CheckoutService();
  private inventoryService = new InventoryService();
  private notificationService = new NotificationService();
  private loyaltyService = new LoyaltyService();

  private generateOrderNumber(): string {
    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `ORD-${datePart}-${randomPart}`;
  }

  public async createOrder(
    req: Request,
    res: Response,
    payload: {
      addressId: string;
      deliveryMethod: string;
      couponCode?: string;
      loyaltyPoints?: number;
      paymentMethod: string;
      idempotencyKey?: string;
    }
  ) {
    const userId = req.user!.id;

    // 1. Check idempotency
    if (payload.idempotencyKey) {
      const existingKey = await prisma.idempotencyKey.findUnique({
        where: { key: payload.idempotencyKey }
      });
      if (existingKey) {
        if (existingKey.responseBody) {
          return existingKey.responseBody as any;
        } else {
          throw new AppError('Order is already being processed', 409);
        }
      }
      await prisma.idempotencyKey.create({
        data: {
          key: payload.idempotencyKey,
          path: req.originalUrl,
        }
      });
    }

    try {
      // 2. Validate everything via checkout service
      const checkoutData = await this.checkoutService.validateCheckout(req, res, payload);
      
      if (!checkoutData.addressSnapshot) {
        throw new AppError('Address is required to place an order', 400);
      }

      const orderNumber = this.generateOrderNumber();

      // 3. Transaction
      const order = await prisma.$transaction(async (tx) => {
        // a. Create Order
        const newOrder = await tx.order.create({
          data: {
            orderNumber,
            userId,
            subtotal: checkoutData.totals.subtotal,
            discount: checkoutData.totals.productDiscount,
            couponDiscount: checkoutData.totals.couponDiscount,
            shippingAmount: checkoutData.totals.shipping,
            taxAmount: checkoutData.totals.tax,
            grandTotal: checkoutData.totals.grandTotal,
            loyaltyPointsRedeemed: checkoutData.loyaltyPointsRedeemed,
            loyaltyDiscountAmount: checkoutData.totals.loyaltyDiscount,
            couponId: checkoutData.coupon?.id || null,
            shippingAddressSnapshot: checkoutData.addressSnapshot as any,
            billingAddressSnapshot: checkoutData.addressSnapshot as any, // Same for now
            customerState: checkoutData.customerState,
            sellerState: checkoutData.sellerState,
            deliveryMethod: payload.deliveryMethod,
            shippingMethodName: checkoutData.shippingDetails.methodName,
            estimatedDeliveryFrom: checkoutData.shippingDetails.estimatedDeliveryFrom,
            estimatedDeliveryTo: checkoutData.shippingDetails.estimatedDeliveryTo,
            paymentMethod: payload.paymentMethod,
            paymentStatus: 'PENDING',
            orderStatus: 'PENDING',
          }
        });

        // b. Create Order Items
        const orderItemsData = checkoutData.items.map((item: any) => ({
          orderId: newOrder.id,
          productId: item.productId,
          variantId: item.variantId,
          productNameSnapshot: item.name,
          skuSnapshot: item.sku || 'N/A',
          variantNameSnapshot: item.variantName,
          productImageSnapshot: item.image,
          unitPrice: item.unitPrice,
          quantity: item.quantity,
          discount: item.mrp - item.unitPrice,
          tax: Number(item.taxDetails.totalTax),
          cgst: Number(item.taxDetails.cgst),
          sgst: Number(item.taxDetails.sgst),
          igst: Number(item.taxDetails.igst),
          cess: Number(item.taxDetails.cess),
          hsnSacSnapshot: item.hsnSacCode?.code || null,
          lineTotal: Number(item.taxDetails.lineTotal)
        }));

        await tx.orderItem.createMany({ data: orderItemsData });

        // c. Deduct Inventory
        await this.inventoryService.deductStockTx(
          tx,
          checkoutData.items.map((i: any) => ({ productId: i.productId, variantId: i.variantId, quantity: i.quantity })),
          newOrder.id
        );

        // d. Record Coupon Usage (if any)
        if (checkoutData.coupon) {
          await tx.couponUsage.create({
            data: {
              couponId: checkoutData.coupon.id,
              userId,
              orderId: newOrder.id
            }
          });
        }

        // d2. Deduct Loyalty Points (if any)
        if (checkoutData.loyaltyPointsRedeemed > 0) {
          await this.loyaltyService.deductPointsTx(
            tx, 
            userId, 
            checkoutData.loyaltyPointsRedeemed, 
            newOrder.id, 
            `Redeemed on order ${newOrder.orderNumber}`
          );
        }

        // e. Clear Cart Items
        const cart = await tx.cart.findUnique({ where: { userId } });
        if (cart) {
          await tx.cartItem.deleteMany({ where: { cartId: cart.id } });
        }

        // f. Order Status History
        await tx.orderStatusHistory.create({
          data: {
            orderId: newOrder.id,
            fromStatus: null,
            toStatus: 'PENDING',
            note: 'Order placed',
            changedBy: userId
          }
        });

        return newOrder;
      }, {
        maxWait: 5000, // 5s
        timeout: 10000 // 10s
      });

      // Post to accounting ledger inside its own transaction context (or passed down if required)
      try {
        await prisma.$transaction(async (accTx) => {
          await AccountingPostingService.postSale(order.id, accTx);
        });
      } catch (accountingError) {
        console.error(`Failed to post accounting sale for order ${order.id}`, accountingError);
      }

      // Generate invoice
      try {
        await InvoiceService.generateInvoiceFromOrder(order.id);
      } catch (invoiceError) {
        console.error(`Failed to generate invoice for order ${order.id}`, invoiceError);
      }

      // 4. Update Idempotency Key
      if (payload.idempotencyKey) {
        await prisma.idempotencyKey.update({
          where: { key: payload.idempotencyKey },
          data: { responseBody: order as any }
        });
      }

      // 5. Send Notification
      this.notificationService.createNotification({
        recipientType: 'CUSTOMER',
        recipientId: userId,
        type: 'ORDER_CREATED',
        category: 'ORDER',
        title: 'Order Created',
        message: `Your order ${order.orderNumber} has been successfully placed.`,
        entityType: 'Order',
        entityId: order.id,
        channels: ['IN_APP', 'EMAIL', 'SMS']
      }).catch(console.error);

      // Send Admin Alert for new order
      this.notificationService.createNotification({
        recipientType: 'ADMIN_ROLE',
        recipientId: 'ALL_ADMINS',
        type: 'NEW_ORDER',
        category: 'ORDER',
        title: 'New Order Received',
        message: `Order ${order.orderNumber} placed for ${order.grandTotal}.`,
        entityType: 'Order',
        entityId: order.id,
      }).catch(console.error);

      return order;
    } catch (error) {
      if (payload.idempotencyKey) {
        await prisma.idempotencyKey.delete({ where: { key: payload.idempotencyKey } }).catch(() => {});
      }
      throw error;
    }
  }

  public async getCustomerOrders(userId: string, query: any) {
    const page = parseInt(query.page || '1');
    const limit = parseInt(query.limit || '10');
    const skip = (page - 1) * limit;

    const where: any = { userId };
    if (query.status) where.orderStatus = query.status;

    const [total, orders] = await Promise.all([
      prisma.order.count({ where }),
      prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: { items: true }
      })
    ]);

    return { total, page, limit, totalPages: Math.ceil(total / limit), orders };
  }

  public async getOrderById(orderId: string, userId?: string) {
    const where: any = { id: orderId };
    if (userId) where.userId = userId;

    const order = await prisma.order.findFirst({
      where,
      include: {
        items: true,
        payments: true,
        statusHistory: { orderBy: { createdAt: 'desc' } },
        coupon: true
      }
    });

    if (!order) throw new AppError('Order not found', 404);
    return order;
  }

  public async updateOrderStatus(orderId: string, status: string, adminId: string) {
    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order) throw new AppError('Order not found', 404);

      const updated = await tx.order.update({
        where: { id: orderId },
        data: { orderStatus: status }
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: order.orderStatus,
          toStatus: status,
          note: `Status updated by Admin`,
          changedBy: adminId
        }
      });

      return updated;
    });

    // Handle Loyalty Earn points if order is DELIVERED
    if (status === 'DELIVERED') {
      const earnable = await this.loyaltyService.calculateEarnablePoints(result.subtotal);
      if (earnable > 0) {
        await this.loyaltyService.awardPoints(
          result.userId,
          earnable,
          'ORDER',
          result.id,
          `Earned from order ${result.orderNumber}`
        );
      }
    }

    // Send Notification out of transaction
    if (result.orderStatus === 'SHIPPED') {
      this.notificationService.createNotification({
        recipientType: 'CUSTOMER',
        recipientId: result.userId,
        type: 'ORDER_SHIPPED',
        category: 'SHIPPING',
        title: 'Order Shipped',
        message: `Your order ${result.orderNumber} has been shipped.`,
        entityType: 'Order',
        entityId: result.id,
        channels: ['IN_APP', 'EMAIL', 'SMS']
      }).catch(console.error);
    } else if (result.orderStatus === 'DELIVERED') {
      this.notificationService.createNotification({
        recipientType: 'CUSTOMER',
        recipientId: result.userId,
        type: 'ORDER_DELIVERED',
        category: 'SHIPPING',
        title: 'Order Delivered',
        message: `Your order ${result.orderNumber} was delivered successfully.`,
        entityType: 'Order',
        entityId: result.id,
        channels: ['IN_APP', 'EMAIL']
      }).catch(console.error);
    }

    return result;
  }

  public async cancelOrder(orderId: string, userId: string) {
    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({ where: { id: orderId, userId } });
      if (!order) throw new AppError('Order not found', 404);

      if (!['PENDING', 'CONFIRMED'].includes(order.orderStatus)) {
        throw new AppError('Order cannot be cancelled at this stage', 400);
      }

      const updated = await tx.order.update({
        where: { id: orderId },
        data: { orderStatus: 'CANCELLED' }
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId,
          fromStatus: order.orderStatus,
          toStatus: 'CANCELLED',
          note: 'Cancelled by customer',
          changedBy: userId
        }
      });

      // Optionally restock inventory here if desired, or let a webhook handle it.
      // For now, we will restock immediately on cancel.
      const items = await tx.orderItem.findMany({ where: { orderId } });
      for (const item of items) {
        if (item.variantId) {
          const inv = await tx.inventory.findUnique({ where: { variantId: item.variantId } });
          if (inv) {
            await tx.inventory.update({
              where: { id: inv.id },
              data: { quantity: { increment: item.quantity } }
            });
            await tx.inventoryMovement.create({
              data: {
                inventoryId: inv.id,
                type: 'RETURN',
                quantity: item.quantity,
                beforeQuantity: inv.quantity,
                afterQuantity: inv.quantity + item.quantity,
                reason: 'Order cancelled',
                referenceType: 'ORDER',
                referenceId: orderId,
                createdBy: userId
              }
            });
          }
        }
      }

      // Reverse any loyalty points earned from this order if it was delivered
      if (order.orderStatus === 'DELIVERED') {
        const earnable = await this.loyaltyService.calculateEarnablePoints(order.subtotal);
        if (earnable > 0) {
          await this.loyaltyService.reversePoints(
            userId,
            earnable,
            'ORDER',
            orderId,
            `Points reversed for cancelled order ${order.orderNumber}`
          );
        }
      }

      return updated;
    });

    // Send Notification
    this.notificationService.createNotification({
      recipientType: 'CUSTOMER',
      recipientId: userId,
      type: 'ORDER_CANCELLED',
      category: 'ORDER',
      title: 'Order Cancelled',
      message: `Your order ${result.orderNumber} has been cancelled.`,
      entityType: 'Order',
      entityId: orderId,
      channels: ['IN_APP', 'EMAIL']
    }).catch(console.error);

    return result;
  }
}
