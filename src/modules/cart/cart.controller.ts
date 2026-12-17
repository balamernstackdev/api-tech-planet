import { Request, Response, NextFunction } from 'express';
import { CartService, WishlistService } from './cart.service';

const cartService = new CartService();
const wishlistService = new WishlistService();

export class CartController {
  getCart = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await cartService.getCart(req, res);
      res.json({ success: true, data });
    } catch (e) { next(e); }
  };

  addItem = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { productId, variantId, quantity } = req.body;
      const data = await cartService.addItem(req, res, productId as string, variantId as string ?? null, quantity as number);
      res.status(201).json({ success: true, message: 'Item added to cart', data });
    } catch (e) { next(e); }
  };

  updateItem = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await cartService.updateItem(req, res, req.params.id as string, req.body.quantity as number);
      res.json({ success: true, message: 'Cart updated', data });
    } catch (e) { next(e); }
  };

  removeItem = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await cartService.removeItem(req, res, req.params.id as string);
      res.json({ success: true, message: 'Item removed', data });
    } catch (e) { next(e); }
  };

  clearCart = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await cartService.clearCart(req, res);
      res.json({ success: true, message: 'Cart cleared', data });
    } catch (e) { next(e); }
  };

  mergeCart = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await cartService.mergeGuestCart(req, res);
      res.json({ success: true, message: 'Cart merged', data });
    } catch (e) { next(e); }
  };
}

export class WishlistController {
  getWishlist = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await wishlistService.getWishlist(req.user!.id);
      res.json({ success: true, data });
    } catch (e) { next(e); }
  };

  addItem = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await wishlistService.addItem(req.user!.id, req.body.productId as string);
      res.status(201).json({ success: true, message: 'Added to wishlist', data });
    } catch (e) { next(e); }
  };

  removeItem = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await wishlistService.removeItem(req.user!.id, req.params.productId as string);
      res.json({ success: true, message: 'Removed from wishlist', data });
    } catch (e) { next(e); }
  };

  moveToCart = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await wishlistService.moveToCart(req.user!.id, req.params.productId as string, req, res);
      res.json({ success: true, message: 'Moved to cart', data });
    } catch (e) { next(e); }
  };

  mergeWishlist = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = await wishlistService.mergeWishlist(req.user!.id, req.body.productIds as string[]);
      res.json({ success: true, message: 'Wishlist merged', data });
    } catch (e) { next(e); }
  };
}
