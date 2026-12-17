import { PrismaClient } from '@prisma/client';
import { AppError } from '../../utils/AppError';

const prisma = new PrismaClient();

export class WarehouseService {
  /**
   * Create a new warehouse
   */
  public async createWarehouse(data: any) {
    const existing = await prisma.warehouse.findUnique({ where: { code: data.code } });
    if (existing) throw new AppError(`Warehouse code ${data.code} already in use`, 400);

    return await prisma.warehouse.create({
      data: {
        name: data.name,
        code: data.code,
        contactName: data.contactName,
        phone: data.phone,
        email: data.email,
        addressLine1: data.addressLine1,
        addressLine2: data.addressLine2,
        city: data.city,
        state: data.state,
        postalCode: data.postalCode,
        country: data.country,
        status: data.status || 'ACTIVE'
      }
    });
  }

  /**
   * Update an existing warehouse
   */
  public async updateWarehouse(id: string, data: any) {
    const existing = await prisma.warehouse.findUnique({ where: { id } });
    if (!existing) throw new AppError('Warehouse not found', 404);

    if (data.code && data.code !== existing.code) {
      const codeCheck = await prisma.warehouse.findUnique({ where: { code: data.code } });
      if (codeCheck) throw new AppError(`Warehouse code ${data.code} already in use`, 400);
    }

    return await prisma.warehouse.update({
      where: { id },
      data: {
        name: data.name,
        code: data.code,
        contactName: data.contactName,
        phone: data.phone,
        email: data.email,
        addressLine1: data.addressLine1,
        addressLine2: data.addressLine2,
        city: data.city,
        state: data.state,
        postalCode: data.postalCode,
        country: data.country,
        status: data.status
      }
    });
  }

  /**
   * Get all warehouses
   */
  public async getWarehouses() {
    return await prisma.warehouse.findMany({
      orderBy: { name: 'asc' }
    });
  }

  /**
   * Get warehouse by ID
   */
  public async getWarehouseById(id: string) {
    const warehouse = await prisma.warehouse.findUnique({
      where: { id },
      include: {
        _count: {
          select: {
            inventories: true,
            fulfillments: true
          }
        }
      }
    });
    if (!warehouse) throw new AppError('Warehouse not found', 404);
    return warehouse;
  }
}

export const warehouseService = new WarehouseService();
