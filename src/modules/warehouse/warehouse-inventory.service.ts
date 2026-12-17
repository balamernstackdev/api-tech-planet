import { PrismaClient } from '@prisma/client';
import { AppError } from '../../utils/AppError';

const prisma = new PrismaClient();

export class WarehouseInventoryService {
  /**
   * Get inventory for a warehouse
   */
  public async getWarehouseInventory(warehouseId: string, query: any) {
    const page = parseInt(query.page || '1');
    const limit = parseInt(query.limit || '20');
    const skip = (page - 1) * limit;

    const where: any = { warehouseId };

    if (query.search) {
      where.product = {
        name: { contains: query.search }
      };
    }

    if (query.stockStatus) {
      if (query.stockStatus === 'OUT_OF_STOCK') {
        where.availableQuantity = { lte: 0 };
      } else if (query.stockStatus === 'LOW_STOCK') {
        where.availableQuantity = { gt: 0, lte: prisma.warehouseInventory.fields.reorderLevel }; // Simplified logic, might need custom query for complex comparisons
      }
    }

    const [total, items] = await Promise.all([
      prisma.warehouseInventory.count({ where }),
      prisma.warehouseInventory.findMany({
        where,
        skip,
        take: limit,
        include: {
          product: { select: { id: true, name: true, sku: true, productType: true } },
          variant: { select: { id: true, sku: true, variantCode: true } }
        },
        orderBy: { updatedAt: 'desc' }
      })
    ]);

    // Calculate dynamic statuses
    const enrichedItems = items.map(item => {
      let status = 'AVAILABLE';
      if (item.availableQuantity <= 0) status = 'OUT_OF_STOCK';
      else if (item.availableQuantity <= item.reorderLevel) status = 'LOW_STOCK';
      
      return {
        ...item,
        status
      };
    });

    return {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      items: enrichedItems
    };
  }

  /**
   * Safe stock adjustment wrapper that syncs with global inventory
   * Must be run within a transaction (tx) if part of a larger operation, 
   * or it creates its own transaction.
   */
  public async adjustStock(
    warehouseId: string,
    productId: string,
    variantId: string | undefined | null,
    quantityDelta: number, // positive to add, negative to remove
    type: string, // e.g. 'ADJUSTMENT', 'RECEIPT', 'SALE'
    reason: string,
    createdBy: string,
    referenceType?: string,
    referenceId?: string
  ) {
    return await prisma.$transaction(async (tx) => {
      // 1. Fetch or create local warehouse inventory
      let localInv = await tx.warehouseInventory.findUnique({
        where: {
          warehouseId_productId_variantId: {
            warehouseId,
            productId,
            variantId: variantId || '' // using empty string if null, assuming schema handles it
          }
        }
      });

      // Prisma requires nulls to be handled carefully in unique indexes.
      // Wait, schema unique is `@@unique([warehouseId, productId, variantId])`. 
      // If variantId is null, Prisma handles it if we query via `findFirst`.
      if (!localInv) {
        localInv = await tx.warehouseInventory.findFirst({
          where: { warehouseId, productId, variantId }
        });
      }

      if (!localInv) {
        // Only allow creation if delta is positive (or 0)
        if (quantityDelta < 0) {
          throw new AppError('Cannot reduce stock: Item does not exist in this warehouse', 400);
        }
        localInv = await tx.warehouseInventory.create({
          data: {
            warehouseId,
            productId,
            variantId,
            availableQuantity: quantityDelta
          }
        });
      } else {
        const newLocalQty = localInv.availableQuantity + quantityDelta;
        if (newLocalQty < 0) {
          throw new AppError(`Insufficient stock in warehouse for product ${productId}`, 400);
        }
        localInv = await tx.warehouseInventory.update({
          where: { id: localInv.id },
          data: { availableQuantity: newLocalQty }
        });
      }

      // 2. Fetch or create global inventory (aggregate)
      // Since global inventory in schema requires `variantId`, 
      // we assume for now this only applies to variants, as per standard ecommerce.
      // If productType is SIMPLE, it should still have a default variant.
      if (!variantId) {
        throw new AppError('Variant ID is required for global inventory sync', 400);
      }

      let globalInv = await tx.inventory.findUnique({ where: { variantId } });
      if (!globalInv) {
        if (quantityDelta < 0) throw new AppError('Cannot reduce global stock: Item not found', 400);
        globalInv = await tx.inventory.create({
          data: {
            variantId,
            quantity: quantityDelta
          }
        });
      } else {
        const newGlobalQty = globalInv.quantity + quantityDelta;
        globalInv = await tx.inventory.update({
          where: { id: globalInv.id },
          data: { quantity: newGlobalQty }
        });
      }

      // 3. Record Inventory Movement
      await tx.inventoryMovement.create({
        data: {
          inventoryId: globalInv.id,
          warehouseId, // Added support
          type,
          quantity: quantityDelta,
          beforeQuantity: globalInv.quantity - quantityDelta,
          afterQuantity: globalInv.quantity,
          reason,
          referenceType,
          referenceId,
          createdBy
        }
      });

      return localInv;
    });
  }
}

export const warehouseInventoryService = new WarehouseInventoryService();
