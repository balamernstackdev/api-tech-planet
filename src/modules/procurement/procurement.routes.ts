import { Router } from 'express';
import { requireAuth, requireRoles } from '../../middleware/authMiddleware';
import { supplierService } from './supplier.service';
import { purchaseOrderService } from './purchase-order.service';
import { receivingService } from '../warehouse/receiving.service';

const router = Router();
const adminAuth = [requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN', 'MANAGER')];

// ==========================================
// SUPPLIERS
// ==========================================

router.get('/admin/suppliers', ...adminAuth, async (req, res, next) => {
  try {
    const data = await supplierService.getSuppliers(req.query as any);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.post('/admin/suppliers', ...adminAuth, async (req, res, next) => {
  try {
    const data = await supplierService.createSupplier(req.body);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.get('/admin/suppliers/:id', ...adminAuth, async (req, res, next) => {
  try {
    const data = await supplierService.getSupplierById(req.params.id as string);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.patch('/admin/suppliers/:id', ...adminAuth, async (req, res, next) => {
  try {
    const data = await supplierService.updateSupplier(req.params.id as string, req.body);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.post('/admin/suppliers/:id/products', ...adminAuth, async (req, res, next) => {
  try {
    const data = await supplierService.addSupplierProduct(req.params.id as string, req.body);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.delete('/admin/suppliers/products/:productId', ...adminAuth, async (req, res, next) => {
  try {
    const data = await supplierService.removeSupplierProduct(req.params.productId as string);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

// ==========================================
// PURCHASE ORDERS
// ==========================================

router.get('/admin/purchase-orders', ...adminAuth, async (req, res, next) => {
  try {
    const data = await purchaseOrderService.getPurchaseOrders(req.query as any);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.post('/admin/purchase-orders', ...adminAuth, async (req, res, next) => {
  try {
    const data = await purchaseOrderService.createPurchaseOrder(req.body, req.user!.id);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.get('/admin/purchase-orders/:id', ...adminAuth, async (req, res, next) => {
  try {
    const data = await purchaseOrderService.getPurchaseOrderById(req.params.id as string);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.post('/admin/purchase-orders/:id/submit', ...adminAuth, async (req, res, next) => {
  try {
    const data = await purchaseOrderService.submitForApproval(req.params.id as string, req.user!.id);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.post('/admin/purchase-orders/:id/approve', ...adminAuth, async (req, res, next) => {
  try {
    const data = await purchaseOrderService.approvePurchaseOrder(req.params.id as string, req.user!.id);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.post('/admin/purchase-orders/:id/reject', ...adminAuth, async (req, res, next) => {
  try {
    const data = await purchaseOrderService.rejectPurchaseOrder(req.params.id as string, req.user!.id, req.body.reason);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.post('/admin/purchase-orders/:id/cancel', ...adminAuth, async (req, res, next) => {
  try {
    const data = await purchaseOrderService.cancelPurchaseOrder(req.params.id as string, req.user!.id, req.body.reason);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

// ==========================================
// PURCHASE ORDER RECEIVING (wraps standard receiving)
// ==========================================

router.post('/admin/purchase-orders/:id/receiving', ...adminAuth, async (req, res, next) => {
  try {
    const { receivingId, itemsToReceive } = req.body; // expecting the receiving record ID generated upon approval
    const data = await receivingService.receiveItems(receivingId, req.user!.id, itemsToReceive);
    
    // Check if fully received to update PO status
    if (data.status === 'RECEIVED' || data.status === 'PARTIALLY_RECEIVED') {
      // Actually we should have a generic status update or rely on a webhook.
      // For now we can just lazily do it here or let `ReceivingService` handle it
    }
    
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

export const procurementRoutes = router;
