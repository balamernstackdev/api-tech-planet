import { PrismaClient } from '@prisma/client';
import { AppError } from '../../utils/AppError';
import { shipmentService } from '../shipping/shipment.service'; // We will use the existing shipment system for handoff

const prisma = new PrismaClient();

export class FulfillmentService {

  /**
   * Allocate an order to a warehouse
   */
  public async allocateOrder(orderId: string, warehouseId: string, itemAllocations: { orderItemId: string, quantity: number }[]) {
    return await prisma.$transaction(async (tx) => {
      // 1. Verify warehouse
      const warehouse = await tx.warehouse.findUnique({ where: { id: warehouseId } });
      if (!warehouse || warehouse.status !== 'ACTIVE') {
        throw new AppError('Warehouse is inactive or not found', 400);
      }

      // 2. Fetch order items
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: { include: { product: true } } }
      });
      if (!order) throw new AppError('Order not found', 404);

      // 3. Create Fulfillment
      const fulfillment = await tx.fulfillment.create({
        data: {
          orderId,
          warehouseId,
          status: 'ALLOCATED',
        }
      });

      // 4. Validate stock and create items
      for (const alloc of itemAllocations) {
        const orderItem = order.items.find(i => i.id === alloc.orderItemId);
        if (!orderItem) throw new AppError(`Item ${alloc.orderItemId} not found in order`, 400);

        if (!orderItem.variantId) {
            throw new AppError(`Allocation not supported for non-variant products in this implementation`, 400);
        }

        // Fetch local warehouse inventory
        const localInv = await tx.warehouseInventory.findUnique({
          where: {
            warehouseId_productId_variantId: {
              warehouseId,
              productId: orderItem.productId,
              variantId: orderItem.variantId
            }
          }
        });

        if (!localInv || localInv.availableQuantity < alloc.quantity) {
          throw new AppError(`Insufficient local stock at ${warehouse.name} for item ${orderItem.product.name}`, 400);
        }

        // Reserve stock locally
        await tx.warehouseInventory.update({
          where: { id: localInv.id },
          data: {
            availableQuantity: localInv.availableQuantity - alloc.quantity,
            reservedQuantity: localInv.reservedQuantity + alloc.quantity
          }
        });

        // Add to fulfillment
        await tx.fulfillmentItem.create({
          data: {
            fulfillmentId: fulfillment.id,
            orderItemId: alloc.orderItemId,
            productId: orderItem.productId,
            variantId: orderItem.variantId,
            quantity: alloc.quantity
          }
        });
      }

      // Update global inventory to reflect reservation?
      // Our existing inventoryService might already do this at order creation, 
      // so we rely on the previous checkout reservation. We just reserve it locally.

      return fulfillment;
    });
  }

  /**
   * Pick an item
   */
  public async pickItem(fulfillmentId: string, orderItemId: string, pickedQuantity: number) {
    return await prisma.$transaction(async (tx) => {
      const fItem = await tx.fulfillmentItem.findUnique({
        where: { fulfillmentId_orderItemId: { fulfillmentId, orderItemId } },
        include: { fulfillment: true }
      });
      if (!fItem) throw new AppError('Fulfillment item not found', 404);

      if (fItem.pickedQuantity + pickedQuantity > fItem.quantity) {
        throw new AppError('Cannot pick more than allocated quantity', 400);
      }

      const updated = await tx.fulfillmentItem.update({
        where: { id: fItem.id },
        data: { pickedQuantity: fItem.pickedQuantity + pickedQuantity }
      });

      // Update Fulfillment Status
      if (fItem.fulfillment.status === 'ALLOCATED') {
        await tx.fulfillment.update({
          where: { id: fulfillmentId },
          data: { status: 'PICKING' }
        });
      }

      // Check if completely picked
      const allItems = await tx.fulfillmentItem.findMany({ where: { fulfillmentId } });
      const completelyPicked = allItems.every(i => i.pickedQuantity === i.quantity);
      if (completelyPicked) {
        await tx.fulfillment.update({
          where: { id: fulfillmentId },
          data: { status: 'PICKED' }
        });
      }

      return updated;
    });
  }

  /**
   * Pack an item into a package
   */
  public async packItems(fulfillmentId: string, items: { orderItemId: string, quantity: number }[], dimensions?: { weight?: number, length?: number, width?: number, height?: number }) {
    return await prisma.$transaction(async (tx) => {
      const fulfillment = await tx.fulfillment.findUnique({
        where: { id: fulfillmentId },
        include: { items: true }
      });
      if (!fulfillment) throw new AppError('Fulfillment not found', 404);

      if (['PENDING', 'ALLOCATED', 'PICKING'].includes(fulfillment.status)) {
         // Optionally allow packing before fully picked, but let's enforce picked first for strict workflow
         if (fulfillment.status !== 'PICKED') {
           throw new AppError('Fulfillment must be fully picked before packing begins', 400);
         }
      }

      const pkg = await tx.package.create({
        data: {
          fulfillmentId,
          packageNumber: `PKG-${Date.now()}`,
          weight: dimensions?.weight,
          length: dimensions?.length,
          width: dimensions?.width,
          height: dimensions?.height,
          status: 'PACKED'
        }
      });

      for (const item of items) {
        const fItem = fulfillment.items.find(i => i.orderItemId === item.orderItemId);
        if (!fItem) throw new AppError(`Item ${item.orderItemId} not part of fulfillment`, 400);

        if (fItem.packedQuantity + item.quantity > fItem.pickedQuantity) {
          throw new AppError(`Cannot pack more than picked quantity for item`, 400);
        }

        await tx.fulfillmentItem.update({
          where: { id: fItem.id },
          data: { packedQuantity: fItem.packedQuantity + item.quantity }
        });

        await tx.packageItem.create({
          data: {
            packageId: pkg.id,
            orderItemId: item.orderItemId,
            quantity: item.quantity
          }
        });
      }

      // Update status
      if (fulfillment.status === 'PICKED') {
         await tx.fulfillment.update({
           where: { id: fulfillmentId },
           data: { status: 'PACKING' }
         });
      }

      const allItems = await tx.fulfillmentItem.findMany({ where: { fulfillmentId } });
      const completelyPacked = allItems.every(i => i.packedQuantity === i.quantity);
      if (completelyPacked) {
        await tx.fulfillment.update({
          where: { id: fulfillmentId },
          data: { status: 'READY_FOR_SHIPMENT' }
        });
      }

      return pkg;
    });
  }

  /**
   * Create Shipment Handoff
   */
  public async createShipmentHandoff(fulfillmentId: string, carrierId?: string, trackingNumber?: string) {
    // Cannot run in standard transaction if shipmentService creates its own transaction, but we will call it sequentially
    const fulfillment = await prisma.fulfillment.findUnique({
      where: { id: fulfillmentId },
      include: { items: true, warehouse: true }
    });
    
    if (!fulfillment) throw new AppError('Fulfillment not found', 404);
    if (fulfillment.status !== 'READY_FOR_SHIPMENT') throw new AppError('Fulfillment is not ready for shipment', 400);

    // Call existing shipping system
    const items = fulfillment.items.map(i => ({ orderItemId: i.orderItemId, quantity: i.quantity }));
    const shipment = await shipmentService.createShipment(
      fulfillment.orderId,
      carrierId,
      trackingNumber,
      items
    );

    // Mark fulfillment as shipped and release local reservation
    await prisma.$transaction(async (tx) => {
      await tx.fulfillment.update({
        where: { id: fulfillmentId },
        data: { status: 'SHIPPED' }
      });

      for (const fItem of fulfillment.items) {
        if (!fItem.variantId) continue;
        const localInv = await tx.warehouseInventory.findUnique({
          where: {
            warehouseId_productId_variantId: {
              warehouseId: fulfillment.warehouseId,
              productId: fItem.productId,
              variantId: fItem.variantId
            }
          }
        });
        if (localInv) {
           await tx.warehouseInventory.update({
             where: { id: localInv.id },
             data: {
               reservedQuantity: Math.max(0, localInv.reservedQuantity - fItem.quantity)
             }
           });
        }
      }
    });

    return shipment;
  }
}

export const fulfillmentService = new FulfillmentService();
