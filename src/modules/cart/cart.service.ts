import { Request, Response } from 'express';
import { CartRepository } from './cart.repository';
import { AppError } from '../../utils/AppError';
import { prisma } from '../../config/database';
import { getOrCreateGuestToken, calculateCartTotals, mapCartItem, mapWishlistItem, clearGuestToken, generateGuestToken, hashGuestToken } from './cart.utils';

const repo = new CartRepository();

// Helper: get cart or create — always returns a cart with items
async function resolveCart(req: Request, res: Response) {
  if (req.user?.id) {
    const cart = await repo.findCartByUserId(req.user.id);
    if (cart) return cart;
    return repo.createCart({ userId: req.user.id });
  }
  const { hash } = getOrCreateGuestToken(req, res);
  const cart = await repo.findCartByGuestToken(hash);
  if (cart) return cart;
  
  try {
    return await repo.createCart({ guestTokenHash: hash });
  } catch (err: any) {
    if (err.code === 'P2002') {
      const newToken = generateGuestToken();
      const newHash = hashGuestToken(newToken);
      const isProduction = process.env.NODE_ENV === 'production';
      res.cookie('guest_cart_token', newToken, {
        httpOnly: true,
        secure: isProduction,
        sameSite: isProduction ? 'strict' : 'lax',
        maxAge: 30 * 24 * 60 * 60 * 1000,
        path: '/',
      });
      return await repo.createCart({ guestTokenHash: newHash });
    }
    throw err;
  }
}

export class CartService {
  async getCart(req: Request, res: Response) {
    const cart = await resolveCart(req, res);
    const items = cart.items.map(mapCartItem);
    return { items, ...calculateCartTotals(cart.items) };
  }

  async addItem(req: Request, res: Response, productId: string, variantId: string | null, quantity: number) {
    // Validate product exists and is active
    const product = await prisma.product.findFirst({ where: { id: productId, status: 'ACTIVE' } });
    if (!product) throw new AppError('Product not found or unavailable', 404, 'PRODUCT_UNAVAILABLE');

    // Validate variant if provided
    if (variantId) {
      const variant = await prisma.productVariant.findFirst({ where: { id: variantId, productId, isActive: true } });
      if (!variant) throw new AppError('Variant not found or unavailable', 404, 'VARIANT_UNAVAILABLE');
    }

    const stock = await repo.getAvailableStock(productId, variantId);
    if (stock === 0) throw new AppError('This product is out of stock', 400, 'OUT_OF_STOCK');

    const cart = await resolveCart(req, res);
    const existing = await repo.findCartItem(cart.id, productId, variantId);

    if (existing) {
      const newQty = existing.quantity + quantity;
      if (newQty > stock) throw new AppError(`Only ${stock} unit${stock !== 1 ? 's' : ''} available`, 400, 'INSUFFICIENT_STOCK');
      await repo.updateCartItemQuantity(existing.id, newQty);
    } else {
      if (quantity > stock) throw new AppError(`Only ${stock} unit${stock !== 1 ? 's' : ''} available`, 400, 'INSUFFICIENT_STOCK');
      await repo.createCartItem(cart.id, productId, variantId, quantity);
    }

    const updated = await repo.getCartWithItems(cart.id);
    return { items: (updated?.items ?? []).map(mapCartItem), ...calculateCartTotals(updated?.items ?? []) };
  }

  async updateItem(req: Request, res: Response, itemId: string, quantity: number) {
    const cart = await resolveCart(req, res);
    const item = await repo.findCartItemById(itemId, cart.id);
    if (!item) throw new AppError('Cart item not found', 404, 'CART_ITEM_NOT_FOUND');

    const stock = await repo.getAvailableStock(item.productId, item.variantId);
    if (quantity > stock) throw new AppError(`Only ${stock} unit${stock !== 1 ? 's' : ''} available`, 400, 'INSUFFICIENT_STOCK');

    await repo.updateCartItemQuantity(itemId, quantity);
    const updated = await repo.getCartWithItems(cart.id);
    return { items: (updated?.items ?? []).map(mapCartItem), ...calculateCartTotals(updated?.items ?? []) };
  }

  async removeItem(req: Request, res: Response, itemId: string) {
    const cart = await resolveCart(req, res);
    const item = await repo.findCartItemById(itemId, cart.id);
    if (!item) throw new AppError('Cart item not found', 404, 'CART_ITEM_NOT_FOUND');
    await repo.deleteCartItem(itemId);
    const updated = await repo.getCartWithItems(cart.id);
    return { items: (updated?.items ?? []).map(mapCartItem), ...calculateCartTotals(updated?.items ?? []) };
  }

  async clearCart(req: Request, res: Response) {
    const cart = await resolveCart(req, res);
    await repo.clearCartItems(cart.id);
    return { items: [], subtotal: 0, discount: 0, shipping: 0, tax: 0, grandTotal: 0, itemCount: 0 };
  }

  async mergeGuestCart(req: Request, res: Response) {
    if (!req.user?.id) throw new AppError('Authentication required', 401);

    const { hash } = getOrCreateGuestToken(req, res);
    const guestCart = await repo.findCartByGuestToken(hash);

    let customerCart = await repo.findCartByUserId(req.user.id);
    if (!customerCart) customerCart = await repo.createCart({ userId: req.user.id });

    if (!guestCart || guestCart.items.length === 0) {
      return { items: customerCart.items.map(mapCartItem), ...calculateCartTotals(customerCart.items) };
    }

    const guestItems = guestCart.items.map(i => ({
      productId: i.productId,
      variantId: i.variantId,
      quantity: i.quantity,
    }));

    const merged = await repo.mergeGuestIntoCustomer(guestCart.id, guestItems, customerCart.id);
    clearGuestToken(res);

    return {
      items: (merged?.items ?? []).map(mapCartItem),
      ...calculateCartTotals(merged?.items ?? [])
    };
  }
}

export class WishlistService {
  async getWishlist(userId: string) {
    await repo.findOrCreateWishlist(userId);
    const wishlist = await repo.getWishlistWithItems(userId);
    return (wishlist?.items ?? []).map(mapWishlistItem);
  }

  async addItem(userId: string, productId: string) {
    const product = await prisma.product.findFirst({ where: { id: productId, status: 'ACTIVE' } });
    if (!product) throw new AppError('Product not found or unavailable', 404, 'PRODUCT_UNAVAILABLE');

    const wishlist = await repo.findOrCreateWishlist(userId);
    const existing = await repo.findWishlistItem(wishlist.id, productId);
    if (existing) throw new AppError('Product already in wishlist', 409, 'ALREADY_IN_WISHLIST');

    await repo.addWishlistItem(wishlist.id, productId);
    return this.getWishlist(userId);
  }

  async removeItem(userId: string, productId: string) {
    const wishlist = await repo.findOrCreateWishlist(userId);
    await repo.removeWishlistItem(wishlist.id, productId);
    return this.getWishlist(userId);
  }

  async moveToCart(userId: string, productId: string, req: Request, res: Response) {
    const product = await prisma.product.findFirst({
      where: { id: productId, status: 'ACTIVE' },
      include: { variants: { where: { isActive: true }, take: 1 } }
    });
    if (!product) throw new AppError('Product not found', 404);

    const variantId = product.variants?.[0]?.id ?? null;
    const stock = await repo.getAvailableStock(productId, variantId);
    if (stock === 0) throw new AppError('Product is out of stock', 400, 'OUT_OF_STOCK');

    const cartService = new CartService();
    await cartService.addItem(req, res, productId, variantId, 1);
    // Note: Kept original behavior of removing item from wishlist after moving to cart.
    await this.removeItem(userId, productId);
    return this.getWishlist(userId);
  }

  async mergeWishlist(userId: string, productIds: string[]) {
    const wishlist = await repo.findOrCreateWishlist(userId);
    
    // We only want to add products that are ACTIVE and exist
    const products = await prisma.product.findMany({
      where: {
        id: { in: productIds },
        status: 'ACTIVE'
      },
      select: { id: true }
    });

    const activeProductIds = products.map(p => p.id);
    if (activeProductIds.length === 0) return this.getWishlist(userId);

    // Filter out ones already in wishlist
    const existingItems = await prisma.wishlistItem.findMany({
      where: {
        wishlistId: wishlist.id,
        productId: { in: activeProductIds }
      },
      select: { productId: true }
    });
    
    const existingProductIds = existingItems.map(i => i.productId);
    const newProductIds = activeProductIds.filter(id => !existingProductIds.includes(id));

    if (newProductIds.length > 0) {
      await prisma.wishlistItem.createMany({
        data: newProductIds.map(productId => ({
          wishlistId: wishlist.id,
          productId
        })),
        skipDuplicates: true
      });
    }

    return this.getWishlist(userId);
  }
}
