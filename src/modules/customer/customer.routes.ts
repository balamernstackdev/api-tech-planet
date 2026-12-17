import { Router } from 'express';
import { CustomerController } from './customer.controller';
import { requireAuth } from '../../middleware/authMiddleware';
import { validate } from '../../middleware/validate';
import { updateProfileSchema, changePasswordSchema, createAddressSchema, updateAddressSchema } from './customer.validator';

const router = Router();
const ctrl = new CustomerController();

// All routes require authentication
router.use(requireAuth);

// Profile
router.get('/profile', ctrl.getProfile);
router.patch('/profile', validate(updateProfileSchema), ctrl.updateProfile);

// Password
router.patch('/password', validate(changePasswordSchema), ctrl.changePassword);

// Addresses
router.get('/addresses', ctrl.getAddresses);
router.post('/addresses', validate(createAddressSchema), ctrl.createAddress);
router.get('/addresses/:id', ctrl.getAddress);
router.patch('/addresses/:id', validate(updateAddressSchema), ctrl.updateAddress);
router.delete('/addresses/:id', ctrl.deleteAddress);

export default router;
