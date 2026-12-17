import { Prisma } from '@prisma/client';
import { AppError } from '../../utils/AppError';
import { NotificationService } from '../notifications/notification.service';

export class InventoryService {
  private notificationService = new NotificationService();
  /**
   * Safely deduct stock for a list of items within a transaction.
   * Creates an InventoryMovement record for each deduction.
   */
  public async deductStockTx(
    tx: Prisma.TransactionClient,
    items: { productId: string; variantId?: string | null; quantity: number }[],
    orderId: string
  ) {
    for (const item of items) {
      if (!item.variantId) {
        throw new AppError(`Cannot deduct stock for product ${item.productId} without a variantId. Simple products are currently mapped to a default variant.`, 400);
      }

      // 1. Fetch current inventory with row-level locking (if using raw SQL FOR UPDATE, but in Prisma we rely on conditional update)
      // Since Prisma doesn't have a direct FOR UPDATE without raw SQL, we use conditional decrement
      const inventory = await tx.inventory.findUnique({
        where: { variantId: item.variantId }
      });

      if (!inventory) {
        throw new AppError(`Inventory not found for variant ${item.variantId}`, 404);
      }

      const availableStock = inventory.quantity - inventory.reservedQuantity;
      if (availableStock < item.quantity) {
        throw new AppError(`Insufficient stock for variant ${item.variantId}. Available: ${availableStock}, Requested: ${item.quantity}`, 400);
      }

      // 2. Perform conditional update to ensure stock doesn't go below 0 concurrently
      const updateResult = await tx.inventory.updateMany({
        where: {
          id: inventory.id,
          quantity: {
            gte: item.quantity + inventory.reservedQuantity
          }
        },
        data: {
          quantity: {
            decrement: item.quantity
          }
        }
      });

      if (updateResult.count === 0) {
        throw new AppError(`Concurrent update failed: Insufficient stock for variant ${item.variantId} during deduction.`, 409);
      }

      // 3. Create movement record
      await tx.inventoryMovement.create({
        data: {
          inventoryId: inventory.id,
          type: 'SALE',
          quantity: -item.quantity,
          beforeQuantity: inventory.quantity,
          afterQuantity: inventory.quantity - item.quantity,
          reason: 'Order placed',
          referenceType: 'ORDER',
          referenceId: orderId,
          notes: `Order ${orderId}`,
          createdBy: 'SYSTEM'
        }
      });

      // 4. Low Stock or Out of Stock notifications out of transaction context
      const newStock = inventory.quantity - item.quantity;
      if (newStock === 0) {
        this.notificationService.createNotification({
          recipientType: 'ADMIN_ROLE',
          recipientId: 'ALL_ADMINS',
          type: 'OUT_OF_STOCK',
          category: 'SYSTEM',
          title: 'Out of Stock Alert',
          message: `Variant ${item.variantId} is completely out of stock.`,
          entityType: 'Variant',
          entityId: item.variantId,
          priority: 'CRITICAL'
        }).catch(console.error);
      } else if (newStock <= inventory.lowStockThreshold) {
        this.notificationService.createNotification({
          recipientType: 'ADMIN_ROLE',
          recipientId: 'ALL_ADMINS',
          type: 'LOW_STOCK',
          category: 'SYSTEM',
          title: 'Low Stock Alert',
          message: `Variant ${item.variantId} has dropped to ${newStock} units.`,
          entityType: 'Variant',
          entityId: item.variantId,
          priority: 'HIGH'
        }).catch(console.error);
      }
    }
  }
}
