import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export const TaxService = {
  // --- TAX RATES ---

  getTaxRates: async (filters: { search?: string, status?: string } = {}) => {
    const where: any = {};
    if (filters.status) where.status = filters.status;
    if (filters.search) {
      where.OR = [
        { name: { contains: filters.search } },
        { code: { contains: filters.search } }
      ];
    }

    return await prisma.taxRate.findMany({
      where,
      orderBy: { effectiveFrom: 'desc' }
    });
  },

  getTaxRateById: async (id: string) => {
    return await prisma.taxRate.findUnique({ where: { id } });
  },

  createTaxRate: async (data: any) => {
    return await prisma.taxRate.create({ data });
  },

  updateTaxRate: async (id: string, data: any) => {
    return await prisma.taxRate.update({
      where: { id },
      data
    });
  },

  // Soft delete / deactivate
  deactivateTaxRate: async (id: string) => {
    return await prisma.taxRate.update({
      where: { id },
      data: { status: 'INACTIVE' }
    });
  },

  // --- HSN / SAC CODES ---

  getHsnSacCodes: async (filters: { search?: string, type?: string, status?: string } = {}) => {
    const where: any = {};
    if (filters.status) where.status = filters.status;
    if (filters.type) where.type = filters.type;
    if (filters.search) {
      where.OR = [
        { code: { contains: filters.search } },
        { description: { contains: filters.search } }
      ];
    }

    return await prisma.hsnSacCode.findMany({
      where,
      orderBy: { code: 'asc' }
    });
  },

  getHsnSacCodeById: async (id: string) => {
    return await prisma.hsnSacCode.findUnique({ where: { id } });
  },

  createHsnSacCode: async (data: any) => {
    return await prisma.hsnSacCode.create({ data });
  },

  updateHsnSacCode: async (id: string, data: any) => {
    return await prisma.hsnSacCode.update({
      where: { id },
      data
    });
  },

  deactivateHsnSacCode: async (id: string) => {
    return await prisma.hsnSacCode.update({
      where: { id },
      data: { status: 'INACTIVE' }
    });
  },
};
