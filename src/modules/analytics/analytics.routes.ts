import { Router } from 'express';
import { requireAuth, requireRoles } from '../../middleware/authMiddleware';
import { OverviewAnalyticsService } from './overviewAnalyticsService';
import { SalesAnalyticsService } from './salesAnalyticsService';
import { ProductAnalyticsService } from './productAnalyticsService';
import { CustomerAnalyticsService } from './customerAnalyticsService';
import { InventoryAnalyticsService } from './inventoryAnalyticsService';

const router = Router();

// Middleware to parse dates
const parseDates = (req: any, _res: any, next: any) => {
  const { startDate, endDate } = req.query;
  // Default to Last 30 Days if not provided
  const end = endDate ? new Date(endDate as string) : new Date();
  const start = startDate ? new Date(startDate as string) : new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);
  
  req.analyticsDates = { startDate: start, endDate: end };
  next();
};

router.use(requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN'));
router.use(parseDates);

router.get('/overview', async (req: any, res, next) => {
  try {
    const { startDate, endDate } = req.analyticsDates;
    const data = await OverviewAnalyticsService.getOverviewWithComparison(startDate, endDate);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.get('/sales', async (req: any, res, next) => {
  try {
    const { startDate, endDate } = req.analyticsDates;
    const interval = (req.query.interval as 'daily' | 'weekly' | 'monthly') || 'daily';
    const trend = await SalesAnalyticsService.getSalesTrend(startDate, endDate, interval);
    const category = await SalesAnalyticsService.getSalesByCategory(startDate, endDate);
    res.json({ success: true, data: { trend, category } });
  } catch (e) { next(e); }
});

router.get('/products', async (req: any, res, next) => {
  try {
    const { startDate, endDate } = req.analyticsDates;
    const data = await ProductAnalyticsService.getProductPerformance(startDate, endDate);
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

router.get('/customers', async (req: any, res, next) => {
  try {
    const { startDate, endDate } = req.analyticsDates;
    const metrics = await CustomerAnalyticsService.getCustomerMetrics(startDate, endDate);
    const cohort = await CustomerAnalyticsService.getCohortAnalysis();
    res.json({ success: true, data: { metrics, cohort } });
  } catch (e) { next(e); }
});

router.get('/inventory', async (_req: any, res, next) => {
  try {
    const data = await InventoryAnalyticsService.getInventoryMetrics();
    res.json({ success: true, data });
  } catch (e) { next(e); }
});

export default router;
