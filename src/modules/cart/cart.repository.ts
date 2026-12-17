import { prisma } from '../../config/database';
import type { Prisma } from '@prisma/client';

// ─── Shared include shapes ────────────────────────────────────────────────────
const CART_ITEM_INCLUDE = {
  product: {
    include: {
      images: { where: { isPrimary: true }, take: 1 },
      brand: { select: { name: true } },
      hsnSacCode: true,
      variants: {
        include: {
          optionValues: {
            include: { optionValue: { include: { option: true } } }
          },
          inventory: { select: { quantity: true, reservedQuantity: true } }
        }
      }
    }
  },
  variant: {
    include: {
      optionValues: {
        include: { optionValue: { include: { option: true } } }
      },
      inventory: { select: { quantity: true, reservedQuantity: true } }
    }
  }
} as const;

const CART_INCLUDE = { items: { include: CART_ITEM_INCLUDE } } as const;

const WISHLIST_ITEM_INCLUDE = {
  product: {
    include: {
      images: { where: { isPrimary: true }, take: 1 },
      brand: { select: { name: true } },
      variants: {
        include: { inventory: { select: { quantity: true, reservedQuantity: true } } }
      }
    }
  }
} as const;

export class CartRepository {
  // ─── Cart resolution ──────────────────────────────────────────────────────

  async findCartByUserId(userId: string) {
    return prisma.cart.findFirst({
      where: { userId, status: 'ACTIVE' },
      include: CART_INCLUDE
    });
  }

  async findCartByGuestToken(guestTokenHash: string) {
    return prisma.cart.findFirst({
      where: { guestTokenHash, status: 'ACTIVE' },
      include: CART_INCLUDE
    });
  }

  async createCart(data: { userId?: string; guestTokenHash?: string }) {
    return prisma.cart.create({
      data: { ...data, status: 'ACTIVE' },
      include: CART_INCLUDE
    });
  }

  // ─── Cart items ──────────────────────────────────────────────────────────

  async findCartItem(cartId: string, productId: string, variantId?: string | null) {
    return prisma.cartItem.findFirst({
      where: { cartId, productId, variantId: variantId ?? null }
    });
  }

  async findCartItemById(id: string, cartId: string) {
    return prisma.cartItem.findFirst({ where: { id, cartId } });
  }

  async createCartItem(cartId: string, productId: string, variantId: string | null, quantity: number) {
    return prisma.cartItem.create({ data: { cartId, productId, variantId, quantity } });
  }

  async updateCartItemQuantity(id: string, quantity: number) {
    return prisma.cartItem.update({ where: { id }, data: { quantity } });
  }

  async deleteCartItem(id: string) {
    return prisma.cartItem.delete({ where: { id } });
  }

  async clearCartItems(cartId: string) {
    return prisma.cartItem.deleteMany({ where: { cartId } });
  }

  async getCartWithItems(cartId: string) {
    return prisma.cart.findUnique({ where: { id: cartId }, include: CART_INCLUDE });
  }

  // ─── Merge transaction ────────────────────────────────────────────────────

  async mergeGuestIntoCustomer(guestCartId: string, guestItems: Array<{ productId: string; variantId: string | null; quantity: number }>, customerCartId: string) {
    return prisma.$transaction(async (tx) => {
      for (const guestItem of guestItems) {
        const existing = await tx.cartItem.findFirst({
          where: { cartId: customerCartId, productId: guestItem.productId, variantId: guestItem.variantId }
        });

        const stock = await this.getAvailableStockTx(tx, guestItem.productId, guestItem.variantId);

        if (existing) {
          const newQty = Math.min(existing.quantity + guestItem.quantity, stock);
          if (newQty > 0) {
            await tx.cartItem.update({ where: { id: existing.id }, data: { quantity: newQty } });
          }
        } else {
          const qty = Math.min(guestItem.quantity, stock);
          if (qty > 0) {
            await tx.cartItem.create({
              data: { cartId: customerCartId, productId: guestItem.productId, variantId: guestItem.variantId, quantity: qty }
            });
          }
        }
      }

      // Mark guest cart as merged
      await tx.cart.update({ where: { id: guestCartId }, data: { status: 'MERGED' } });

      return tx.cart.findUnique({ where: { id: customerCartId }, include: CART_INCLUDE });
    });
  }

  // ─── Stock helpers ────────────────────────────────────────────────────────

  async getAvailableStock(productId: string, variantId?: string | null): Promise<number> {
    if (variantId) {
      const inv = await prisma.inventory.findUnique({ where: { variantId } });
      return inv ? Math.max(0, inv.quantity - inv.reservedQuantity) : 0;
    }
    const variants = await prisma.productVariant.findMany({
      where: { productId },
      include: { inventory: true }
    });
    return variants.reduce((sum: number, v) => sum + (v.inventory ? Math.max(0, v.inventory.quantity - v.inventory.reservedQuantity) : 0), 0);
  }

  private async getAvailableStockTx(tx: Prisma.TransactionClient, productId: string, variantId?: string | null): Promise<number> {
    if (variantId) {
      const inv = await tx.inventory.findUnique({ where: { variantId } });
      return inv ? Math.max(0, inv.quantity - inv.reservedQuantity) : 0;
    }
    const variants = await tx.productVariant.findMany({
      where: { productId },
      include: { inventory: true }
    });
    return variants.reduce((sum: number, v: any) => sum + (v.inventory ? Math.max(0, v.inventory.quantity - v.inventory.reservedQuantity) : 0), 0);
  }

  // ─── Wishlist ─────────────────────────────────────────────────────────────

  async findOrCreateWishlist(userId: string) {
    let wishlist = await prisma.wishlist.findUnique({ where: { userId } });
    if (!wishlist) {
      wishlist = await prisma.wishlist.create({ data: { userId } });
    }
    return wishlist;
  }

  async getWishlistWithItems(userId: string) {
    return prisma.wishlist.findUnique({
      where: { userId },
      include: {
        items: {
          include: WISHLIST_ITEM_INCLUDE,
          orderBy: { createdAt: 'desc' }
        }
      }
    });
  }

  async findWishlistItem(wishlistId: string, productId: string) {
    return prisma.wishlistItem.findFirst({ where: { wishlistId, productId } });
  }

  async addWishlistItem(wishlistId: string, productId: string) {
    return prisma.wishlistItem.create({ data: { wishlistId, productId } });
  }

  async removeWishlistItem(wishlistId: string, productId: string) {
    return prisma.wishlistItem.deleteMany({ where: { wishlistId, productId } });
  }
}
