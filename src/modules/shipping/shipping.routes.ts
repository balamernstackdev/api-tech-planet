import { Router } from 'express';
import { requireAuth, requireRoles } from '../../middleware/authMiddleware';
import { PrismaClient } from '@prisma/client';
import { shipmentService } from './shipment.service';

const prisma = new PrismaClient();
const router = Router();

// ==========================================
// CUSTOMER ENDPOINTS
// ==========================================

router.get('/customer/shipments/:id', requireAuth, async (req, res, next) => {
  try {
    const shipment = await shipmentService.getShipment(req.params.id as string);
    if (!shipment) return res.status(404).json({ success: false, error: 'Shipment not found' });
    
    if (shipment.orderId !== req.user!.id) {
      return res.status(403).json({ success: false, error: 'Unauthorized' });
    }

    res.json({ success: true, data: shipment });
  } catch (error) {
    next(error);
  }
});

// ==========================================
// ADMIN ENDPOINTS
// ==========================================

const adminAuth = [requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN', 'STAFF')];

router.get('/admin/shipping-methods', ...adminAuth, async (_req, res, next) => {
  try {
    const methods = await prisma.shippingMethod.findMany();
    res.json({ success: true, data: methods });
  } catch (err) { next(err); }
});

router.post('/admin/methods', ...adminAuth, async (req, res, next) => {
  try {
    const method = await prisma.shippingMethod.create({ data: req.body });
    res.json({ success: true, data: method });
  } catch (err) { next(err); }
});

router.get('/admin/shipping-zones', ...adminAuth, async (_req, res, next) => {
  try {
    const zones = await prisma.shippingZone.findMany({ include: { regions: true } });
    res.json({ success: true, data: zones });
  } catch (err) { next(err); }
});

router.post('/admin/zones', ...adminAuth, async (req, res, next) => {
  try {
    const zone = await prisma.shippingZone.create({
      data: {
        name: req.body.name,
        isActive: req.body.isActive,
        regions: {
          create: req.body.regions || []
        }
      },
      include: { regions: true }
    });
    res.json({ success: true, data: zone });
  } catch (err) { next(err); }
});

router.get('/admin/rates', ...adminAuth, async (_req, res, next) => {
  try {
    const rates = await prisma.shippingRate.findMany({ include: { method: true, zone: true } });
    res.json({ success: true, data: rates });
  } catch (err) { next(err); }
});

router.post('/admin/rates', ...adminAuth, async (req, res, next) => {
  try {
    const rate = await prisma.shippingRate.create({ data: req.body, include: { method: true, zone: true } });
    res.json({ success: true, data: rate });
  } catch (err) { next(err); }
});

router.get('/admin/shipping-carriers', ...adminAuth, async (_req, res, next) => {
  try {
    const carriers = await prisma.shippingCarrier.findMany();
    res.json({ success: true, data: carriers });
  } catch (err) { next(err); }
});

router.post('/admin/carriers', ...adminAuth, async (req, res, next) => {
  try {
    const carrier = await prisma.shippingCarrier.create({ data: req.body });
    res.json({ success: true, data: carrier });
  } catch (err) { next(err); }
});

router.get('/admin/shipments', ...adminAuth, async (req, res, next) => {
  try {
    const shipments = await shipmentService.getShipments({ orderId: req.query.orderId as string });
    res.json({ success: true, data: shipments });
  } catch (err) { next(err); }
});

router.get('/admin/shipments/:id', ...adminAuth, async (req, res, next) => {
  try {
    const data = await shipmentService.getShipment(req.params.id as string);
    if (!data) return res.status(404).json({ success: false, error: 'Shipment not found' });
    // Add lightweight order object to match expected API response if needed by frontend
    const enrichedData = {
      ...data,
      order: {
        id: data.orderId,
      }
    };
    res.json({ success: true, data: enrichedData });
  } catch (err) { next(err); }
});

router.post('/admin/shipments', ...adminAuth, async (req, res, next) => {
  try {
    const { orderId, carrierId, trackingNumber, items, estimatedDeliveryFrom, estimatedDeliveryTo } = req.body;
    const shipment = await shipmentService.createShipment(
      orderId, 
      carrierId, 
      trackingNumber, 
      items, 
      estimatedDeliveryFrom ? new Date(estimatedDeliveryFrom) : undefined, 
      estimatedDeliveryTo ? new Date(estimatedDeliveryTo) : undefined
    );
    res.json({ success: true, data: shipment });
  } catch (err) { next(err); }
});

router.patch('/admin/shipments/:id/status', ...adminAuth, async (req, res, next) => {
  try {
    const { status, location, description } = req.body;
    const shipment = await shipmentService.updateShipmentStatus(req.params.id as string, status, location, description);
    res.json({ success: true, data: shipment });
  } catch (err) { next(err); }
});

export const shippingRouter = router;
