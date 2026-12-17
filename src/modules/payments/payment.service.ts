import { prisma } from '../../config/database';
import { AppError } from '../../utils/AppError';
import { PaymentProvider, MockPaymentProvider } from './payment.provider';
import { Request } from 'express';
import { NotificationService } from '../notifications/notification.service';

export class PaymentService {
  private provider: PaymentProvider;
  private notificationService = new NotificationService();

  constructor() {
    // Inject mock for now. In production, conditionally load Razorpay/Stripe based on env.
    this.provider = new MockPaymentProvider();
  }

  public async createPayment(orderId: string, userId: string) {
    const order = await prisma.order.findFirst({ where: { id: orderId, userId } });
    if (!order) throw new AppError('Order not found', 404);

    if (order.paymentStatus === 'PAID') {
      throw new AppError('Order is already paid', 400);
    }

    if (order.paymentMethod === 'COD') {
      // For COD, just return success immediately. No external provider call needed.
      return { status: 'COD_PENDING' };
    }

    // Call external provider
    const providerResponse = await this.provider.createPayment(order.id, order.grandTotal, 'INR');

    // Store the intent
    await prisma.payment.create({
      data: {
        orderId: order.id,
        provider: 'MOCK',
        amount: order.grandTotal,
        currency: 'INR',
        status: 'PENDING',
        method: order.paymentMethod,
        providerPaymentId: providerResponse.providerOrderId
      }
    });

    return providerResponse;
  }

  public async handleWebhook(req: Request) {
    const signature = req.headers['x-provider-signature'] as string || '';
    
    // Verify authenticity
    if (!this.provider.verifyWebhook(req.body, signature)) {
      throw new AppError('Invalid webhook signature', 400);
    }

    // Process payload
    const data = await this.provider.processWebhook(req.body);
    
    // Find payment record by providerOrderId or metadata. In mock, we pass orderId in payload.
    const orderId = req.body.orderId;
    if (!orderId) throw new AppError('Missing orderId in webhook', 400);

    return prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId } });
      if (!order) throw new AppError('Order not found', 404);

      if (order.paymentStatus === 'PAID') {
        return { message: 'Already processed' }; // Idempotent
      }

      await tx.payment.create({
        data: {
          orderId: order.id,
          provider: 'MOCK_WEBHOOK',
          amount: data.amount,
          currency: data.currency,
          status: data.status,
          method: 'ONLINE',
          providerPaymentId: data.providerPaymentId,
          paidAt: data.status === 'PAID' ? new Date() : null,
        }
      });

      if (data.status === 'PAID') {
        await tx.order.update({
          where: { id: order.id },
          data: { paymentStatus: 'PAID', orderStatus: 'CONFIRMED' }
        });

        await tx.orderStatusHistory.create({
          data: {
            orderId: order.id,
            fromStatus: order.orderStatus,
            toStatus: 'CONFIRMED',
            note: 'Payment successful',
            changedBy: 'SYSTEM'
          }
        });

        // Send payment success notification
        this.notificationService.createNotification({
          recipientType: 'CUSTOMER',
          recipientId: order.userId,
          type: 'PAYMENT_SUCCESS',
          category: 'PAYMENT',
          title: 'Payment Successful',
          message: `We have received your payment of INR ${data.amount} for Order ${order.orderNumber}.`,
          entityType: 'Order',
          entityId: order.id,
          channels: ['IN_APP', 'EMAIL']
        }).catch(console.error);

      } else {
        await tx.order.update({
          where: { id: order.id },
          data: { paymentStatus: 'FAILED' }
        });

        // Send payment failure notification
        this.notificationService.createNotification({
          recipientType: 'CUSTOMER',
          recipientId: order.userId,
          type: 'PAYMENT_FAILED',
          category: 'PAYMENT',
          title: 'Payment Failed',
          message: `Your payment of INR ${data.amount} for Order ${order.orderNumber} has failed.`,
          entityType: 'Order',
          entityId: order.id,
          priority: 'HIGH',
          channels: ['IN_APP', 'EMAIL']
        }).catch(console.error);

        // Admin alert for payment issue
        this.notificationService.createNotification({
          recipientType: 'ADMIN_ROLE',
          recipientId: 'ALL_ADMINS',
          type: 'PAYMENT_ISSUE',
          category: 'PAYMENT',
          title: 'Payment Failed',
          message: `Payment failed for Order ${order.orderNumber}.`,
          entityType: 'Order',
          entityId: order.id,
          priority: 'HIGH'
        }).catch(console.error);
      }

      return { message: 'Webhook processed successfully' };
    });
  }
}
