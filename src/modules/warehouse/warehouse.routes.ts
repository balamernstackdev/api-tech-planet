import { Router } from 'express';
import { requireAuth, requireRoles } from '../../middleware/authMiddleware';
import { warehouseService } from './warehouse.service';
import { warehouseInventoryService } from './warehouse-inventory.service';
import { fulfillmentService } from './fulfillment.service';
import { transferService } from './transfer.service';
import { receivingService } from './receiving.service';

const router = Router();
const adminAuth = [requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN', 'STAFF')];

// ==========================================
// WAREHOUSE
// ==========================================

router.get('/warehouses', ...adminAuth, async (_req, res, next) => {
  try {
    const data = await warehouseService.getWarehouses();
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.post('/warehouses', ...adminAuth, async (req, res, next) => {
  try {
    const data = await warehouseService.createWarehouse(req.body);
    res.status(201).json({ success: true, data });
  } catch (e) { next(e); }
});

router.get('/warehouses/:id', ...adminAuth, async (req, res, next) => {
  try {
    const data = await warehouseService.getWarehouseById(req.params.id as string);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.patch('/warehouses/:id', ...adminAuth, async (req, res, next) => {
  try {
    const data = await warehouseService.updateWarehouse(req.params.id as string, req.body);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

// ==========================================
// WAREHOUSE INVENTORY
// ==========================================

router.get('/warehouses/:id/inventory', ...adminAuth, async (req, res, next) => {
  try {
    const data = await warehouseInventoryService.getWarehouseInventory(req.params.id as string, req.query);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.post('/inventory/adjustments', ...adminAuth, async (req, res, next) => {
  try {
    const { warehouseId, productId, variantId, quantityDelta, reason } = req.body;
    const data = await warehouseInventoryService.adjustStock(
      warehouseId, productId, variantId, quantityDelta, 'ADJUSTMENT', reason, req.user!.id
    );
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

// ==========================================
// FULFILLMENT
// ==========================================

router.post('/fulfillment/allocate', ...adminAuth, async (req, res, next) => {
  try {
    const { orderId, warehouseId, items } = req.body;
    const data = await fulfillmentService.allocateOrder(orderId, warehouseId, items);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.post('/fulfillment/:id/pick', ...adminAuth, async (req, res, next) => {
  try {
    const { orderItemId, pickedQuantity } = req.body;
    const data = await fulfillmentService.pickItem(req.params.id as string, orderItemId, pickedQuantity);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.post('/fulfillment/:id/pack', ...adminAuth, async (req, res, next) => {
  try {
    const { items, dimensions } = req.body;
    const data = await fulfillmentService.packItems(req.params.id as string, items, dimensions);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.post('/fulfillment/:id/ship', ...adminAuth, async (req, res, next) => {
  try {
    const { carrierId, trackingNumber } = req.body;
    const data = await fulfillmentService.createShipmentHandoff(req.params.id as string, carrierId, trackingNumber);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

// ==========================================
// TRANSFERS
// ==========================================

router.post('/inventory/transfers', ...adminAuth, async (req, res, next) => {
  try {
    const data = await transferService.createTransfer({ ...req.body, createdBy: req.user!.id });
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.patch('/inventory/transfers/:id/approve', ...adminAuth, async (req, res, next) => {
  try {
    const data = await transferService.approveTransfer(req.params.id as string, req.user!.id);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.patch('/inventory/transfers/:id/receive', ...adminAuth, async (req, res, next) => {
  try {
    const data = await transferService.receiveTransfer(req.params.id as string, req.user!.id);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

// ==========================================
// RECEIVING
// ==========================================

router.post('/inventory/receiving', ...adminAuth, async (req, res, next) => {
  try {
    const data = await receivingService.createReceiving({ ...req.body, createdBy: req.user!.id });
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.post('/inventory/receiving/:id/receive', ...adminAuth, async (req, res, next) => {
  try {
    const { itemsToReceive } = req.body;
    const data = await receivingService.receiveItems(req.params.id as string, req.user!.id, itemsToReceive);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

export const warehouseRouter = router;
