import { Router } from 'express';
import { CartController, WishlistController } from './cart.controller';
import { requireAuth, optionalAuth } from '../../middleware/authMiddleware';
import { validate } from '../../middleware/validate';
import { addCartItemSchema, updateCartItemSchema, addWishlistItemSchema, mergeWishlistSchema } from './cart.validator';

// ─── Cart Router (optionalAuth — guest + authenticated) ──────────────────
export const cartRouter = Router();
const cartCtrl = new CartController();

cartRouter.use(optionalAuth);
cartRouter.get('/', cartCtrl.getCart);
cartRouter.post('/items', validate(addCartItemSchema), cartCtrl.addItem);
cartRouter.patch('/items/:id', validate(updateCartItemSchema), cartCtrl.updateItem);
cartRouter.delete('/items/:id', cartCtrl.removeItem);
cartRouter.delete('/', cartCtrl.clearCart);
cartRouter.post('/merge', requireAuth, cartCtrl.mergeCart);

// ─── Wishlist Router (auth required) ─────────────────────────────────────
export const wishlistRouter = Router();
const wishlistCtrl = new WishlistController();

wishlistRouter.use(requireAuth);
wishlistRouter.get('/', wishlistCtrl.getWishlist);
wishlistRouter.post('/items', validate(addWishlistItemSchema), wishlistCtrl.addItem);
wishlistRouter.delete('/items/:productId', wishlistCtrl.removeItem);
wishlistRouter.post('/items/:productId/move-to-cart', wishlistCtrl.moveToCart);
wishlistRouter.post('/merge', validate(mergeWishlistSchema), wishlistCtrl.mergeWishlist);
