import { Router } from 'express';
import { ProductController } from './product.controller';
import { validate } from '../../middleware/validate';
import { requireAuth, requirePermission } from '../../middleware/authMiddleware';
import { getProductsSchema, getBatchProductsSchema, createProductSchema, updateProductSchema, bulkStatusSchema } from './product.validator';

const router = Router();
const controller = new ProductController();

// Public Routes
router.get('/', validate(getProductsSchema), controller.getProducts);
router.get('/batch', validate(getBatchProductsSchema), controller.getBatch);
router.get('/:slug', controller.getBySlug);

// Admin Routes (Note: mounted at /api/v1/admin/products in index.ts)
export const adminProductRouter = Router();
adminProductRouter.get('/kpis', requireAuth, requirePermission('products.read'), controller.getKPIs);
adminProductRouter.get('/', requireAuth, requirePermission('products.read'), validate(getProductsSchema), controller.getProducts);
adminProductRouter.post('/', requireAuth, requirePermission('products.create'), validate(createProductSchema), controller.create);
adminProductRouter.patch('/bulk-status', requireAuth, requirePermission('products.update'), validate(bulkStatusSchema), controller.bulkStatus);
adminProductRouter.patch('/bulk-category', requireAuth, requirePermission('products.update'), controller.bulkCategory);
adminProductRouter.post('/import', requireAuth, requirePermission('products.create'), controller.importProducts);
adminProductRouter.post('/images/bulk-generate', requireAuth, requirePermission('products.update'), controller.bulkGenerateImages);
adminProductRouter.post('/:id/images/generate', requireAuth, requirePermission('products.update'), controller.generateImage);
adminProductRouter.patch('/:id', requireAuth, requirePermission('products.update'), validate(updateProductSchema), controller.update);
adminProductRouter.delete('/:id', requireAuth, requirePermission('products.delete'), controller.delete);

export default router;
