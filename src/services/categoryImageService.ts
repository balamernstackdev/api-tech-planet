import fs from 'fs';
import path from 'path';
import { prisma } from '../config/database';
import { AiImageService } from './aiImageService';
import { AppError } from '../utils/AppError';
import { env } from '../config/env';

export class CategoryImageService {
  private aiService = new AiImageService();

  public async generateAndSaveCategoryImage(categoryId: string): Promise<string> {
    const category = await prisma.category.findUnique({ where: { id: categoryId } });
    if (!category) throw new AppError('Category not found', 404);

    const prompt = this.aiService.generateCategoryImagePrompt(category.name);
    const imageUrl = await this.aiService.generateImage(prompt, category.name);
    const savedPath = await this.downloadAndSaveImage(imageUrl, category.id);

    const backendUrl = env.BACKEND_URL || 'http://localhost:5000';
    const finalUrl = `${backendUrl}${savedPath}`;

    await prisma.category.update({
      where: { id: category.id },
      data: { image: finalUrl }
    });

    return finalUrl;
  }

  private async downloadAndSaveImage(url: string, categoryId: string): Promise<string> {
    const uploadDir = path.join(__dirname, '../../public/uploads/categories', categoryId);
    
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

    return `/uploads/categories/${categoryId}/${filename}`;
  }
}
