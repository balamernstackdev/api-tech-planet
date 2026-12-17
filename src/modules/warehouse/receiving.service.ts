import { PrismaClient } from '@prisma/client';
import { AppError } from '../../utils/AppError';
import { warehouseInventoryService } from './warehouse-inventory.service';

const prisma = new PrismaClient();

export class ReceivingService {
  /**
   * Create an expected receiving record
   */
  public async createReceiving(data: { warehouseId: string, sourceType: string, sourceId?: string, notes?: string, createdBy: string, items: { productId: string, variantId?: string, expectedQuantity: number }[] }) {
    return await prisma.receiving.create({
      data: {
        receivingNumber: `RCV-${Date.now()}`,
        warehouseId: data.warehouseId,
        sourceType: data.sourceType, // PURCHASE_ORDER, RETURN
        sourceId: data.sourceId,
        status: 'EXPECTED',
        notes: data.notes,
        createdBy: data.createdBy,
        items: {
          create: data.items.map(i => ({
             productId: i.productId,
             variantId: i.variantId,
             expectedQuantity: i.expectedQuantity
          }))
        }
      },
      include: { items: true }
    });
  }

  /**
   * Receive items into a warehouse
   */
  public async receiveItems(receivingId: string, adminId: string, itemsToReceive: { itemId: string, receivedQuantity: number, damagedQuantity?: number }[]) {
    return await prisma.$transaction(async (tx) => {
      const receiving = await tx.receiving.findUnique({
        where: { id: receivingId },
        include: { items: true }
      });
      if (!receiving) throw new AppError('Receiving record not found', 404);
      if (['RECEIVED', 'CANCELLED'].includes(receiving.status)) {
        throw new AppError('Receiving is already completed or cancelled', 400);
      }

      for (const reqItem of itemsToReceive) {
        const item = receiving.items.find(i => i.id === reqItem.itemId);
        if (!item) throw new AppError(`Receiving item ${reqItem.itemId} not found`, 404);

        if (item.receivedQuantity + reqItem.receivedQuantity > item.expectedQuantity) {
          throw new AppError(`Cannot receive more than expected for item`, 400);
        }

        await tx.receivingItem.update({
          where: { id: item.id },
          data: { 
            receivedQuantity: item.receivedQuantity + reqItem.receivedQuantity,
            damagedQuantity: item.damagedQuantity + (reqItem.damagedQuantity || 0)
          }
        });

        // Add to inventory if there's good quantity received
        if (reqItem.receivedQuantity > 0) {
          await warehouseInventoryService.adjustStock(
            receiving.warehouseId,
            item.productId,
            item.variantId,
            reqItem.receivedQuantity,
            'RECEIPT',
            `Received via ${receiving.receivingNumber}`,
            adminId,
            'RECEIVING',
            receiving.id
          );
        }
        
        // If there's damaged quantity, we could optionally track it in damagedQuantity column in warehouse inventory
        if (reqItem.damagedQuantity && reqItem.damagedQuantity > 0) {
           const localInv = await tx.warehouseInventory.findFirst({
              where: {
                warehouseId: receiving.warehouseId,
                productId: item.productId,
                variantId: item.variantId || ''
              }
           });
           if (localInv) {
             await tx.warehouseInventory.update({
               where: { id: localInv.id },
               data: { damagedQuantity: localInv.damagedQuantity + reqItem.damagedQuantity }
             });
           }
        }
      }

      // Re-evaluate status
      const updatedItems = await tx.receivingItem.findMany({ where: { receivingId } });
      const completelyReceived = updatedItems.every(i => (i.receivedQuantity + i.damagedQuantity) >= i.expectedQuantity);
      const someReceived = updatedItems.some(i => i.receivedQuantity > 0 || i.damagedQuantity > 0);

      const status = completelyReceived ? 'RECEIVED' : (someReceived ? 'PARTIALLY_RECEIVED' : 'RECEIVING');

      const updated = await tx.receiving.update({
        where: { id: receivingId },
        data: { status }
      });
      return updated;
    });
  }
}

export const receivingService = new ReceivingService();
