import fs from 'fs';
import path from 'path';
import { prisma } from '../config/database';
import { AiImageService } from './aiImageService';
import { AppError } from '../utils/AppError';
import { env } from '../config/env';

export class BrandImageService {
  private aiService = new AiImageService();

  public async generateAndSaveBrandBanner(brandId: string): Promise<string> {
    const brand = await prisma.brand.findUnique({ where: { id: brandId } });
    if (!brand) throw new AppError('Brand not found', 404);

    const prompt = `Create a high-quality, ultra-wide photorealistic promotional banner for an e-commerce store featuring products related to the brand '${brand.name}'. Abstract and modern tech aesthetic, sleek lighting, no text, no logos, no watermarks. Perfect for a hero section.`;
    const imageUrl = await this.aiService.generateImage(prompt, brand.name + " Banner");
    const savedPath = await this.downloadAndSaveImage(imageUrl, brand.id, 'banner');

    const backendUrl = env.BACKEND_URL || 'http://localhost:5000';
    const finalUrl = `${backendUrl}${savedPath}`;

    await prisma.brand.update({
      where: { id: brand.id },
      data: { banner: finalUrl }
    });

    return finalUrl;
  }

  private async downloadAndSaveImage(url: string, brandId: string, type: string): Promise<string> {
    const uploadDir = path.join(__dirname, '../../public/uploads/brands', brandId);
    
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const filename = `${type}-${Date.now()}.png`;
    const filePath = path.join(uploadDir, filename);

    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to fetch image: ${response.statusText}`);

    const arrayBuffer = await response.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    fs.writeFileSync(filePath, buffer);

    return `/uploads/brands/${brandId}/${filename}`;
  }
}
