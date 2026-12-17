import { PrismaClient, Prisma } from '@prisma/client';
import { AppError } from '../../utils/AppError';
import { receivingService } from '../warehouse/receiving.service';

const prisma = new PrismaClient();

export class PurchaseOrderService {
  /**
   * Get purchase orders with filtering and pagination
   */
  public async getPurchaseOrders(params?: { search?: string, supplierId?: string, warehouseId?: string, status?: string }) {
    const where: Prisma.PurchaseOrderWhereInput = {};
    if (params?.supplierId) where.supplierId = params.supplierId;
    if (params?.warehouseId) where.warehouseId = params.warehouseId;
    if (params?.status) where.status = params.status;
    if (params?.search) {
      where.OR = [
        { poNumber: { contains: params.search } },
        { supplier: { name: { contains: params.search } } }
      ];
    }

    return await prisma.purchaseOrder.findMany({
      where,
      include: {
        supplier: true,
        warehouse: true,
        items: true
      },
      orderBy: { createdAt: 'desc' }
    });
  }

  /**
   * Get single PO
   */
  public async getPurchaseOrderById(id: string) {
    const po = await prisma.purchaseOrder.findUnique({
      where: { id },
      include: {
        supplier: true,
        warehouse: true,
        items: {
          include: {
            product: true,
            variant: true
          }
        },
        statusHistory: {
          orderBy: { createdAt: 'desc' },
          include: { user: true }
        }
      }
    });
    if (!po) throw new AppError('Purchase order not found', 404);
    return po;
  }

  /**
   * Create Draft PO
   */
  public async createPurchaseOrder(data: {
    supplierId: string,
    warehouseId: string,
    expectedDeliveryDate?: Date,
    paymentTerms?: string,
    notes?: string,
    shippingAmount?: number,
    discountAmount?: number,
    items: { productId: string, variantId?: string, quantity: number }[]
  }, userId: string) {
    
    // Server side calculation
    let subtotal = 0;
    let taxAmount = 0;
    const poItems: any[] = [];

    // Fetch supplier products to get the locked in purchase cost
    const supplierProducts = await prisma.supplierProduct.findMany({
      where: {
        supplierId: data.supplierId,
        productId: { in: data.items.map(i => i.productId) }
      }
    });

    for (const item of data.items) {
      if (item.quantity <= 0) throw new AppError('Quantity must be greater than 0', 400);
      
      const supplierProduct = supplierProducts.find(
        sp => sp.productId === item.productId && (sp.variantId === item.variantId || (!sp.variantId && !item.variantId))
      );

      if (!supplierProduct) {
        throw new AppError(`Product ${item.productId} is not associated with this supplier`, 400);
      }

      if (item.quantity < supplierProduct.minimumOrderQuantity) {
        throw new AppError(`Quantity for ${item.productId} is below minimum order quantity of ${supplierProduct.minimumOrderQuantity}`, 400);
      }

      // We'll assume a flat 18% tax for demonstration if product not fetched, but let's fetch product tax
      const product = await prisma.product.findUnique({ where: { id: item.productId } });
      const taxRate = product?.taxRate || 0;

      const unitCost = supplierProduct.purchaseCost;
      const lineTotal = unitCost * item.quantity;
      const tax = (lineTotal * taxRate) / 100;

      subtotal += lineTotal;
      taxAmount += tax;

      poItems.push({
        productId: item.productId,
        variantId: item.variantId,
        supplierSku: supplierProduct.supplierSku,
        quantity: item.quantity,
        unitCost,
        tax,
        discount: 0,
        lineTotal
      });
    }

    const shippingAmount = data.shippingAmount || 0;
    const discountAmount = data.discountAmount || 0;
    const grandTotal = subtotal + taxAmount + shippingAmount - discountAmount;

    return await prisma.$transaction(async (tx) => {
      const po = await tx.purchaseOrder.create({
        data: {
          poNumber: `PO-${Date.now()}`,
          supplierId: data.supplierId,
          warehouseId: data.warehouseId,
          expectedDeliveryDate: data.expectedDeliveryDate,
          paymentTerms: data.paymentTerms,
          notes: data.notes,
          subtotal,
          taxAmount,
          shippingAmount,
          discountAmount,
          grandTotal,
          status: 'DRAFT',
          items: {
            create: poItems
          }
        },
        include: { items: true }
      });

      await tx.purchaseOrderStatusHistory.create({
        data: {
          purchaseOrderId: po.id,
          userId,
          oldStatus: '',
          newStatus: 'DRAFT',
          reason: 'Created Draft PO'
        }
      });

      return po;
    });
  }

  /**
   * Submit PO for approval
   */
  public async submitForApproval(id: string, userId: string) {
    return await this.updateStatus(id, 'DRAFT', 'PENDING_APPROVAL', userId, 'Submitted for approval');
  }

  /**
   * Approve PO
   */
  public async approvePurchaseOrder(id: string, userId: string) {
    return await prisma.$transaction(async (tx) => {
      const po = await this.updateStatus(id, 'PENDING_APPROVAL', 'APPROVED', userId, 'Approved', tx);
      
      // Auto-create a receiving record expected for this PO
      await receivingService.createReceiving({
        warehouseId: po.warehouseId,
        sourceType: 'PURCHASE_ORDER',
        sourceId: po.id,
        notes: `Auto-generated for PO ${po.poNumber}`,
        createdBy: userId,
        items: po.items.map((i: any) => ({
          productId: i.productId,
          variantId: i.variantId || undefined,
          expectedQuantity: i.quantity
        }))
      });

      return po;
    });
  }

  /**
   * Reject PO
   */
  public async rejectPurchaseOrder(id: string, userId: string, reason: string) {
    if (!reason) throw new AppError('Rejection reason is required', 400);
    return await this.updateStatus(id, 'PENDING_APPROVAL', 'DRAFT', userId, `Rejected: ${reason}`);
  }

  /**
   * Cancel PO
   */
  public async cancelPurchaseOrder(id: string, userId: string, reason: string) {
    return await this.updateStatus(id, 'ANY', 'CANCELLED', userId, reason || 'Cancelled');
  }

  /**
   * Internal helper to update status with history
   */
  private async updateStatus(id: string, expectedStatus: string, newStatus: string, userId: string, reason?: string, tx?: any) {
    const db = tx || prisma;
    const po = await db.purchaseOrder.findUnique({ where: { id }, include: { items: true } });
    if (!po) throw new AppError('PO not found', 404);

    if (expectedStatus !== 'ANY' && po.status !== expectedStatus) {
      throw new AppError(`PO is currently ${po.status}, expected ${expectedStatus} to transition to ${newStatus}`, 400);
    }

    const updated = await db.purchaseOrder.update({
      where: { id },
      data: { status: newStatus }
    });

    await db.purchaseOrderStatusHistory.create({
      data: {
        purchaseOrderId: id,
        userId,
        oldStatus: po.status,
        newStatus,
        reason
      }
    });

    return updated;
  }
}

export const purchaseOrderService = new PurchaseOrderService();
