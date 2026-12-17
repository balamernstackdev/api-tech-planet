import { ProductRepository } from './product.repository';
import { AppError } from '../../utils/AppError';

export class ProductService {
  private repository = new ProductRepository();

  async getProducts(query: any, isAdmin: boolean = false) {
    if (!isAdmin) {
      query.status = 'ACTIVE'; // Force active for public
    }
    return this.repository.findAll(query);
  }

  async getProductsByIds(ids: string[]) {
    return this.repository.findByIds(ids);
  }

  async getProductBySlug(slug: string, isAdmin: boolean = false) {
    const product = await this.repository.findBySlug(slug, isAdmin);
    if (!product) throw new AppError('Product not found', 404);
    
    if (!isAdmin && product.status !== 'ACTIVE') {
      throw new AppError('Product not found', 404);
    }
    return product;
  }

  async createProduct(data: any) {
    if (await this.repository.checkSkuExists(data.sku)) {
      throw new AppError('SKU already exists', 409);
    }
    
    if (data.sellingPrice > data.mrp) {
      throw new AppError('Selling price cannot exceed MRP', 400);
    }

    if (data.variants) {
      for (const v of data.variants) {
        if (await this.repository.checkSkuExists(v.sku)) {
          throw new AppError(`Variant SKU ${v.sku} already exists`, 409);
        }
      }
    }

    return this.repository.create(data);
  }

  async updateProduct(id: string, data: any) {
    const existing = await this.repository.findById(id);
    if (!existing) throw new AppError('Product not found', 404);
    return this.repository.update(id, data);
  }

  async deleteProduct(id: string) {
    const existing = await this.repository.findById(id);
    if (!existing) throw new AppError('Product not found', 404);
    
    // Archive instead of delete
    await this.repository.update(id, { status: 'ARCHIVED' });
  }

  async bulkUpdateStatus(productIds: string[], status: string) {
    if (!productIds || productIds.length === 0) throw new AppError('No product IDs provided', 400);
    await this.repository.bulkUpdateStatus(productIds, status);
  }

  async bulkUpdateCategory(productIds: string[], categoryId: string) {
    if (!productIds || productIds.length === 0) throw new AppError('No product IDs provided', 400);
    if (!categoryId) throw new AppError('Category ID is required', 400);
    await this.repository.bulkUpdateCategory(productIds, categoryId);
  }

  async getKPIs() {
    return this.repository.getKPIs();
  }
}
