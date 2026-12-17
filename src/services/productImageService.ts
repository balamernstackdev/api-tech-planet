import fs from 'fs';
import path from 'path';
import { prisma } from '../config/database';
import { AiImageService } from './aiImageService';
import { AppError } from '../utils/AppError';
import { env } from '../config/env';

export class ProductImageService {
  private aiService = new AiImageService();

  /**
   * Generates, downloads, and saves an AI image for a specific product.
   */
  public async generateAndSaveProductImage(productId: string): Promise<any> {
    const product = await prisma.product.findUnique({
      where: { id: productId },
      include: { brand: true, category: true, images: true }
    });

    if (!product) throw new AppError('Product not found', 404);

    const prompt = this.aiService.generateProductImagePrompt({
      name: product.name,
      brand: product.brand.name,
      category: product.category.name,
      description: product.description || undefined
    });

    const fallbackText = `${product.brand.name} ${product.name}`;
    const imageUrl = await this.aiService.generateImage(prompt, fallbackText);

    // Download the image and save to local storage
    const savedPath = await this.downloadAndSaveImage(imageUrl, product.id);

    // The backend serves public folder via /uploads, so path should be accessible there
    const backendUrl = env.BACKEND_URL || 'http://localhost:5000';
    const finalUrl = `${backendUrl}${savedPath}`;

    // Calculate sort order
    const maxSortOrder = product.images.length > 0 
      ? Math.max(...product.images.map(i => i.sortOrder)) 
      : -1;

    const isPrimary = product.images.length === 0;

    // Create DB Record
    const productImage = await prisma.productImage.create({
      data: {
        productId: product.id,
        url: finalUrl,
        altText: fallbackText,
        sortOrder: maxSortOrder + 1,
        isPrimary: isPrimary
      }
    });

    return productImage;
  }

  /**
   * Bulk generation logic. 
   * Given an array of product IDs, loops and generates images.
   * Note: In a production app with high rate limits, this should use a proper job queue.
   */
  public async bulkGenerateMissingImages(): Promise<any> {
    // Find products with 0 images
    const products = await prisma.product.findMany({
      where: { images: { none: {} } },
      select: { id: true, name: true }
    });

    const results = { successful: 0, failed: 0, errors: [] as any[] };

    for (const p of products) {
      try {
        await this.generateAndSaveProductImage(p.id);
        results.successful++;
      } catch (error: any) {
        results.failed++;
        results.errors.push({ id: p.id, name: p.name, error: error.message });
      }
    }

    return results;
  }

  /**
   * Helper to download the AI generated image locally.
   */
  private async downloadAndSaveImage(url: string, productId: string): Promise<string> {
    // Determine the directory: public/uploads/products/{productId}
    const uploadDir = path.join(__dirname, '../../public/uploads/products', productId);
    
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const filename = `image-${Date.now()}.png`;
    const filePath = path.join(uploadDir, filename);

    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to fetch image: ${response.statusText}`);

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    fs.writeFileSync(filePath, buffer);

    // Return the relative URL path served by express static
    return `/uploads/products/${productId}/${filename}`;
  }
}
