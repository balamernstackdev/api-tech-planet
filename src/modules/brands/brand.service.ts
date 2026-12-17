import { BrandRepository } from './brand.repository';
import { AppError } from '../../utils/AppError';
import { invalidateMegaMenuCache } from '../categories/megaMenuCache';

export class BrandService {
  private repository = new BrandRepository();

  async getPublicBrands() {
    return this.repository.findAll();
  }

  async getAdminBrands() {
    return this.repository.findAdminAll();
  }

  async getBrandBySlug(slug: string) {
    const brand = await this.repository.findBySlug(slug);
    if (!brand || !brand.isActive) {
      throw new AppError('Brand not found', 404);
    }
    return brand;
  }

  async createBrand(data: any) {
    const existing = await this.repository.findBySlug(data.slug);
    if (existing) {
      throw new AppError('Brand slug already exists', 409);
    }
    
    const created = await this.repository.create({
      name: data.name,
      slug: data.slug,
      description: data.description,
      logo: data.logo,
      banner: data.banner,
      website: data.website,
      isActive: data.isActive ?? true,
      isFeatured: data.isFeatured ?? false,
      displayOrder: data.displayOrder ?? 0,
      seoTitle: data.seoTitle,
      seoDescription: data.seoDescription
    });
    invalidateMegaMenuCache();
    return created;
  }

  async updateBrand(id: string, data: any) {
    const brand = await this.repository.findById(id);
    if (!brand) throw new AppError('Brand not found', 404);

    if (data.slug && data.slug !== brand.slug) {
      const existing = await this.repository.findBySlug(data.slug);
      if (existing) throw new AppError('Brand slug already exists', 409);
    }

    const updated = await this.repository.update(id, data);
    invalidateMegaMenuCache();
    return updated;
  }

  async deleteBrand(id: string) {
    const brand = await this.repository.findById(id);
    if (!brand) throw new AppError('Brand not found', 404);

    if (brand.products.length > 0) {
      throw new AppError('Cannot delete brand with associated products', 409);
    }

    const deleted = await this.repository.delete(id);
    invalidateMegaMenuCache();
    return deleted;
  }
}
