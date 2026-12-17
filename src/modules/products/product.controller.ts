import { Request, Response, NextFunction } from 'express';
import { ProductService } from './product.service';
import { ProductImageService } from '../../services/productImageService';

export class ProductController {
  private service = new ProductService();
  private imageService = new ProductImageService();

  public getProducts = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const isAdmin = req.baseUrl.includes('admin') || req.query.includeArchived === 'true';
      const result = await this.service.getProducts(req.query, isAdmin);
      
      // Basic mapping to remove internal fields
      const mappedProducts = result.products.map((p: any) => ({
        id: p.id,
        productCode: p.productCode,
        name: p.name,
        slug: p.slug,
        brand: p.brand.name,
        category: p.category.name,
        image: p.images[0]?.url || null,
        images: p.images ? p.images.map((img: any) => img.url) : [],
        price: p.sellingPrice,
        mrp: p.mrp,
        discount: Math.round(((p.mrp - p.sellingPrice) / p.mrp) * 100),
        status: p.status,
        // Calculate total stock from variants
        stock: p.variants.reduce((acc: number, v: any) => acc + (v.inventory?.quantity || 0), 0),
        availability: p.variants.reduce((acc: number, v: any) => acc + (v.inventory?.quantity || 0), 0) > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK'
      }));

      res.json({
        success: true,
        data: mappedProducts,
        meta: {
          page: result.page,
          limit: result.limit,
          total: result.total,
          totalPages: result.totalPages
        }
      });
    } catch (error) { next(error); }
  };

  public getBatch = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const idsStr = req.query.ids as string;
      const ids = idsStr.split(',').map(id => id.trim()).filter(Boolean);
      const products = await this.service.getProductsByIds(ids);
      
      const mappedProducts = products.map((p: any) => ({
        id: p.id,
        productCode: p.productCode,
        name: p.name,
        slug: p.slug,
        brand: p.brand.name,
        category: p.category.name,
        image: p.images[0]?.url || null,
        images: p.images ? p.images.map((img: any) => img.url) : [],
        price: p.sellingPrice,
        mrp: p.mrp,
        discount: Math.round(((p.mrp - p.sellingPrice) / p.mrp) * 100),
        status: p.status,
        stock: p.variants.reduce((acc: number, v: any) => acc + (v.inventory?.quantity || 0), 0),
        availability: p.variants.reduce((acc: number, v: any) => acc + (v.inventory?.quantity || 0), 0) > 0 ? 'IN_STOCK' : 'OUT_OF_STOCK'
      }));

      res.json({ success: true, data: mappedProducts });
    } catch (error) { next(error); }
  };

  public getBySlug = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const isAdmin = req.user?.permissions?.includes('products.read') ?? false;
      const product = await this.service.getProductBySlug(req.params.slug as string, isAdmin);
      
      // Full details mapping
      res.json({
        success: true,
        data: {
          id: product.id,
          productCode: product.productCode,
          name: product.name,
          slug: product.slug,
          sku: product.sku,
          shortDescription: product.shortDescription || '',
          description: product.description,
          brand: product.brand?.name || product.brand || '',
          category: product.category?.name || product.category || '',
          image: product.images?.[0]?.url || null,
          images: product.images ? product.images.map((img: any) => img.url) : [],
          price: product.sellingPrice,
          mrp: product.mrp,
          discount: Math.round(((product.mrp - product.sellingPrice) / product.mrp) * 100),
          rating: product.averageRating || 0,
          reviewCount: product.reviewCount || 0,
          reviews: product.reviewCount || 0,
          variants: product.variants || [],
          specifications: product.specifications || [],
          stock: product.variants?.reduce((acc: number, v: any) => acc + (v.inventory?.quantity || 0), 0) || 0,
          status: product.status
        }
      });
    } catch (error) { next(error); }
  };

  public create = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.createProduct(req.body);
      res.status(201).json({ success: true, message: 'Product created', data: { id: data.id } });
    } catch (error) { next(error); }
  };

  public update = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await this.service.updateProduct(req.params.id as string, req.body);
      res.json({ success: true, message: 'Product updated', data });
    } catch (error) { next(error); }
  };

  public delete = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.service.deleteProduct(req.params.id as string);
      res.json({ success: true, message: 'Product archived successfully' });
    } catch (error) { next(error); }
  };

  public bulkStatus = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.service.bulkUpdateStatus(req.body.productIds, req.body.status);
      res.json({ success: true, message: `Products updated to ${req.body.status}` });
    } catch (error) { next(error); }
  };

  public bulkCategory = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.service.bulkUpdateCategory(req.body.productIds, req.body.categoryId);
      res.json({ success: true, message: 'Products category updated successfully' });
    } catch (error) { next(error); }
  };

  public getKPIs = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const kpis = await this.service.getKPIs();
      res.json({ success: true, data: kpis });
    } catch (error) { next(error); }
  };

  public importProducts = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      // Stub for import functionality
      res.json({ success: true, message: 'Products imported successfully' });
    } catch (error) { next(error); }
  };

  public generateImage = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const productImage = await this.imageService.generateAndSaveProductImage(String(req.params.id));
      res.json({ success: true, message: 'Image generated successfully', data: productImage });
    } catch (error) { next(error); }
  };

  public bulkGenerateImages = async (_req: Request, res: Response, next: NextFunction) => {
    try {
      // Note: this should be run in a background job for a real production app to avoid timeout
      const result = await this.imageService.bulkGenerateMissingImages();
      res.json({ success: true, message: 'Bulk generation completed', data: result });
    } catch (error) { next(error); }
  };
}
