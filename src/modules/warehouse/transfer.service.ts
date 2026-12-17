import { PrismaClient } from '@prisma/client';
import { AppError } from '../../utils/AppError';
import { warehouseInventoryService } from './warehouse-inventory.service';

const prisma = new PrismaClient();

export class TransferService {
  /**
   * Create an inventory transfer
   */
  public async createTransfer(data: { sourceWarehouseId: string, destinationWarehouseId: string, reason?: string, notes?: string, createdBy: string, items: { productId: string, variantId?: string, quantity: number }[] }) {
    if (data.sourceWarehouseId === data.destinationWarehouseId) {
      throw new AppError('Source and destination warehouse cannot be the same', 400);
    }
    
    return await prisma.$transaction(async (tx) => {
      // Create draft transfer
      const transfer = await tx.inventoryTransfer.create({
        data: {
          transferNumber: `TRF-${Date.now()}`,
          sourceWarehouseId: data.sourceWarehouseId,
          destinationWarehouseId: data.destinationWarehouseId,
          status: 'REQUESTED',
          reason: data.reason,
          notes: data.notes,
          createdBy: data.createdBy,
          items: {
            create: data.items.map(i => ({
              productId: i.productId,
              variantId: i.variantId,
              quantity: i.quantity
            }))
          }
        },
        include: { items: true }
      });
      return transfer;
    });
  }

  /**
   * Approve a transfer, placing items IN_TRANSIT and deducting from source
   */
  public async approveTransfer(transferId: string, adminId: string) {
    return await prisma.$transaction(async (tx) => {
      const transfer = await tx.inventoryTransfer.findUnique({
        where: { id: transferId },
        include: { items: true }
      });
      
      if (!transfer) throw new AppError('Transfer not found', 404);
      if (transfer.status !== 'REQUESTED') throw new AppError('Transfer cannot be approved from current state', 400);

      // Deduct from source warehouse using Inventory service wrapper
      for (const item of transfer.items) {
        await warehouseInventoryService.adjustStock(
          transfer.sourceWarehouseId,
          item.productId,
          item.variantId,
          -item.quantity, // deduction
          'TRANSFER',
          `Transfer out to WH: ${transfer.destinationWarehouseId} - TRF: ${transfer.transferNumber}`,
          adminId,
          'TRANSFER',
          transfer.id
        );
      }

      const updated = await tx.inventoryTransfer.update({
        where: { id: transferId },
        data: { status: 'IN_TRANSIT' }
      });
      
      return updated;
    });
  }

  /**
   * Receive a transfer, increasing destination stock
   */
  public async receiveTransfer(transferId: string, adminId: string) {
    return await prisma.$transaction(async (tx) => {
      const transfer = await tx.inventoryTransfer.findUnique({
        where: { id: transferId },
        include: { items: true }
      });
      
      if (!transfer) throw new AppError('Transfer not found', 404);
      if (transfer.status !== 'IN_TRANSIT') throw new AppError('Transfer cannot be received from current state', 400);

      for (const item of transfer.items) {
        await warehouseInventoryService.adjustStock(
          transfer.destinationWarehouseId,
          item.productId,
          item.variantId,
          item.quantity, // addition
          'TRANSFER',
          `Transfer in from WH: ${transfer.sourceWarehouseId} - TRF: ${transfer.transferNumber}`,
          adminId,
          'TRANSFER',
          transfer.id
        );
      }

      const updated = await tx.inventoryTransfer.update({
        where: { id: transferId },
        data: { status: 'RECEIVED' }
      });
      
      return updated;
    });
  }
}

export const transferService = new TransferService();
