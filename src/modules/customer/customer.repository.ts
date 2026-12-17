import { prisma } from '../../config/database';
import { Prisma } from '@prisma/client';

export class CustomerRepository {
  async findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: {
        id: true, userCode: true, firstName: true, lastName: true,
        email: true, phone: true, isActive: true, isEmailVerified: true,
        createdAt: true, role: { select: { name: true } }
      }
    });
  }

  async findByIdWithPassword(id: string) {
    return prisma.user.findUnique({ where: { id } });
  }

  async updateProfile(id: string, data: { firstName?: string; lastName?: string; phone?: string }) {
    return prisma.user.update({
      where: { id },
      data,
      select: {
        id: true, userCode: true, firstName: true, lastName: true,
        email: true, phone: true, role: { select: { name: true } }
      }
    });
  }

  async updatePassword(id: string, passwordHash: string) {
    return prisma.user.update({ where: { id }, data: { passwordHash } });
  }

  async checkPhoneExists(phone: string, excludeUserId: string) {
    return prisma.user.findFirst({ where: { phone, NOT: { id: excludeUserId } } });
  }

  // ─── Addresses ────────────────────────────────────────────────────────────

  async getAddresses(userId: string) {
    return prisma.address.findMany({
      where: { userId },
      orderBy: [{ isDefault: 'desc' }, { updatedAt: 'desc' }]
    });
  }

  async getAddressById(id: string, userId: string) {
    return prisma.address.findFirst({ where: { id, userId } });
  }

  async countAddresses(userId: string) {
    return prisma.address.count({ where: { userId } });
  }

  async createAddress(userId: string, data: Prisma.AddressCreateWithoutUserInput & { isDefault?: boolean }) {
    return prisma.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      }
      return tx.address.create({ data: { ...data, userId } });
    });
  }

  async updateAddress(id: string, userId: string, data: Prisma.AddressUpdateInput & { isDefault?: boolean }) {
    return prisma.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.address.updateMany({ where: { userId }, data: { isDefault: false } });
      }
      return tx.address.update({ where: { id }, data });
    });
  }

  async deleteAddress(id: string, userId: string) {
    return prisma.$transaction(async (tx) => {
      const addr = await tx.address.findFirst({ where: { id, userId } });
      if (!addr) return null;

      await tx.address.delete({ where: { id } });

      // If deleted was default, promote the most-recently-updated remaining address
      if (addr.isDefault) {
        const next = await tx.address.findFirst({
          where: { userId },
          orderBy: { updatedAt: 'desc' }
        });
        if (next) {
          await tx.address.update({ where: { id: next.id }, data: { isDefault: true } });
        }
      }
      return addr;
    });
  }
}
