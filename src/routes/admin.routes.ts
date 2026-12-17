import { Router } from 'express';
import { AdminDashboardController } from '../controllers/adminDashboard.controller';
import { requireAuth, requireRoles } from '../middleware/authMiddleware';

const router = Router();
const dashboardController = new AdminDashboardController();

// Only ADMIN roles can access the dashboard API
router.get('/', requireAuth, requireRoles('SUPER_ADMIN', 'ADMIN', 'STAFF', 'MANAGER'), dashboardController.getDashboardStats);
router.get('/data-health', dashboardController.getDataHealth);

export default router;
