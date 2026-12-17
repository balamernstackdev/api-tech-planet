import { PrismaClient } from '@prisma/client';
import { ProductImageService } from '../src/services/productImageService';

const prisma = new PrismaClient();
const imageService = new ProductImageService();

async function main() {
  console.log('Starting Image Migration Script...');

  const result = await imageService.bulkGenerateMissingImages();

  console.log(`Migration complete. Successfully generated images for ${result.successful} products.`);
  if (result.failed > 0) {
    console.error(`Failed to generate images for ${result.failed} products.`);
    console.error(result.errors);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
