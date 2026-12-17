import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export class ShipmentService {
  /**
   * Create a new shipment for an order
   */
  public async createShipment(
    orderId: string, 
    carrierId: string | undefined,
    trackingNumber: string | undefined,
    items: { orderItemId: string; quantity: number }[],
    estimatedDeliveryFrom?: Date,
    estimatedDeliveryTo?: Date
  ) {
    return await prisma.$transaction(async (tx) => {
      // Validate order
      const order = await tx.order.findUnique({
        where: { id: orderId },
        include: { items: { include: { shipmentItems: true } } }
      });
      if (!order) throw new Error('Order not found');

      // Validate quantities
      for (const item of items) {
        const orderItem = order.items.find(i => i.id === item.orderItemId);
        if (!orderItem) throw new Error(`Order item ${item.orderItemId} not found in this order`);
        
        const shippedQty = orderItem.shipmentItems.reduce((sum, si) => sum + si.quantity, 0);
        if (shippedQty + item.quantity > orderItem.quantity) {
          throw new Error(`Cannot ship ${item.quantity} for item ${item.orderItemId}. Only ${orderItem.quantity - shippedQty} unshipped.`);
        }
      }

      // Create shipment
      const shipmentNumber = `SHP-${Date.now()}`;
      const shipment = await tx.shipment.create({
        data: {
          shipmentNumber,
          orderId,
          carrierId,
          trackingNumber,
          status: 'PENDING',
          estimatedDeliveryFrom,
          estimatedDeliveryTo,
          items: {
            create: items.map(i => ({
              orderItemId: i.orderItemId,
              quantity: i.quantity
            }))
          }
        },
        include: { items: true }
      });

      // Add initial tracking event
      await tx.shipmentTrackingEvent.create({
        data: {
          shipmentId: shipment.id,
          status: 'PENDING',
          description: 'Shipment Created'
        }
      });

      return shipment;
    });
  }

  /**
   * Update shipment status and optionally track location
   */
  public async updateShipmentStatus(
    shipmentId: string, 
    status: string, 
    location?: string, 
    description?: string
  ) {
    return await prisma.$transaction(async (tx) => {
      const shipment = await tx.shipment.findUnique({
        where: { id: shipmentId },
        include: { order: { include: { shipments: true } } }
      });
      if (!shipment) throw new Error('Shipment not found');

      // Basic validation (prevent reverse transitions ideally, but keeping it flexible)
      if (shipment.status === 'DELIVERED' && status === 'IN_TRANSIT') {
        throw new Error('Cannot transition from DELIVERED to IN_TRANSIT');
      }

      const updateData: any = { status };
      if (status === 'SHIPPED') updateData.shippedAt = new Date();
      if (status === 'DELIVERED') updateData.deliveredAt = new Date();

      const updated = await tx.shipment.update({
        where: { id: shipmentId },
        data: updateData
      });

      await tx.shipmentTrackingEvent.create({
        data: {
          shipmentId,
          status,
          location,
          description: description || `Status updated to ${status}`
        }
      });

      // Handle order-level statuses if all items are shipped/delivered
      // For simplicity, we just mark order as SHIPPED/DELIVERED if the first shipment gets there
      if (status === 'DELIVERED') {
        await tx.order.update({
          where: { id: shipment.orderId },
          data: { orderStatus: 'DELIVERED' }
        });
      }

      return updated;
    });
  }

  /**
   * Get shipment by ID with tracking
   */
  public async getShipment(id: string) {
    return await prisma.shipment.findUnique({
      where: { id },
      include: {
        items: { include: { orderItem: { include: { product: true } } } },
        trackingEvents: { orderBy: { occurredAt: 'desc' } },
        carrier: true
      }
    });
  }

  /**
   * List shipments
   */
  public async getShipments(options: { orderId?: string }) {
    const where: any = {};
    if (options.orderId) where.orderId = options.orderId;
    
    return await prisma.shipment.findMany({
      where,
      include: {
        carrier: true,
        order: { include: { user: true } }
      },
      orderBy: { createdAt: 'desc' }
    });
  }
}

export const shipmentService = new ShipmentService();
