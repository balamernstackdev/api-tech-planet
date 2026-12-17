import { CustomerRepository } from './customer.repository';
import { AppError } from '../../utils/AppError';
import { hashPassword, comparePassword } from '../../utils/password';

export class CustomerService {
  private repo = new CustomerRepository();

  async getProfile(userId: string) {
    const user = await this.repo.findById(userId);
    if (!user) throw new AppError('User not found', 404);
    return user;
  }

  async updateProfile(userId: string, data: { firstName?: string; lastName?: string; phone?: string }) {
    if (data.phone) {
      const conflict = await this.repo.checkPhoneExists(data.phone, userId);
      if (conflict) throw new AppError('Phone number is already in use', 409);
    }
    return this.repo.updateProfile(userId, data);
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const user = await this.repo.findByIdWithPassword(userId);
    if (!user) throw new AppError('User not found', 404);

    const valid = await comparePassword(currentPassword, user.passwordHash);
    if (!valid) throw new AppError('Current password is incorrect', 400);

    const passwordHash = await hashPassword(newPassword);
    await this.repo.updatePassword(userId, passwordHash);
  }

  // ─── Addresses ────────────────────────────────────────────────────────────

  async getAddresses(userId: string) {
    return this.repo.getAddresses(userId);
  }

  async getAddress(id: string, userId: string) {
    const addr = await this.repo.getAddressById(id, userId);
    if (!addr) throw new AppError('Address not found', 404);
    return addr;
  }

  async createAddress(userId: string, data: any) {
    const count = await this.repo.countAddresses(userId);
    // First address is automatically the default
    if (count === 0) data.isDefault = true;
    return this.repo.createAddress(userId, data);
  }

  async updateAddress(id: string, userId: string, data: any) {
    const addr = await this.repo.getAddressById(id, userId);
    if (!addr) throw new AppError('Address not found', 404);
    return this.repo.updateAddress(id, userId, data);
  }

  async deleteAddress(id: string, userId: string) {
    const result = await this.repo.deleteAddress(id, userId);
    if (!result) throw new AppError('Address not found', 404);
    return result;
  }
}
