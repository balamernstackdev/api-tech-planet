import { PrismaClient, Prisma } from '@prisma/client';
import { AppError } from '../../utils/AppError';

const prisma = new PrismaClient();

export class SupplierService {
  /**
   * Get all suppliers with optional filtering
   */
  public async getSuppliers(params?: { search?: string; status?: string }) {
    const where: Prisma.SupplierWhereInput = {};
    if (params?.status) where.status = params.status;
    if (params?.search) {
      where.OR = [
        { name: { contains: params.search } },
        { supplierCode: { contains: params.search } },
        { email: { contains: params.search } }
      ];
    }
    
    return await prisma.supplier.findMany({
      where,
      orderBy: { name: 'asc' }
    });
  }

  /**
   * Get supplier by ID
   */
  public async getSupplierById(id: string) {
    const supplier = await prisma.supplier.findUnique({
      where: { id },
      include: {
        products: {
          include: {
            product: true,
            variant: true
          }
        }
      }
    });
    if (!supplier) throw new AppError('Supplier not found', 404);
    return supplier;
  }

  /**
   * Create a new supplier
   */
  public async createSupplier(data: Prisma.SupplierCreateInput) {
    const existing = await prisma.supplier.findUnique({
      where: { supplierCode: data.supplierCode }
    });
    if (existing) throw new AppError('Supplier code must be unique', 400);

    return await prisma.supplier.create({ data });
  }

  /**
   * Update a supplier
   */
  public async updateSupplier(id: string, data: Prisma.SupplierUpdateInput) {
    return await prisma.supplier.update({
      where: { id },
      data
    });
  }

  /**
   * Add a product to a supplier
   */
  public async addSupplierProduct(supplierId: string, data: { productId: string, variantId?: string, supplierSku?: string, purchaseCost: number, minimumOrderQuantity?: number, leadTimeDays?: number, isPrimary?: boolean }) {
    // If variantId is undefined, make sure it handles null or specific value matching
    const existingList = await prisma.supplierProduct.findMany({
      where: {
        supplierId,
        productId: data.productId,
        variantId: data.variantId || null
      }
    });
    const existing = existingList[0];

    if (existing) {
      return await prisma.supplierProduct.update({
        where: { id: existing.id },
        data
      });
    }

    return await prisma.supplierProduct.create({
      data: {
        supplierId,
        productId: data.productId,
        variantId: data.variantId,
        supplierSku: data.supplierSku,
        purchaseCost: data.purchaseCost,
        minimumOrderQuantity: data.minimumOrderQuantity || 1,
        leadTimeDays: data.leadTimeDays || 0,
        isPrimary: data.isPrimary || false
      }
    });
  }

  /**
   * Remove a product from a supplier
   */
  public async removeSupplierProduct(id: string) {
    return await prisma.supplierProduct.delete({
      where: { id }
    });
  }
}

export const supplierService = new SupplierService();
