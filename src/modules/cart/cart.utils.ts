import crypto from 'crypto';
import { Request, Response } from 'express';

const GUEST_COOKIE_NAME = 'guest_cart_token';

// Generate a cryptographically secure guest token
export function generateGuestToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

// Hash the guest token before storing in DB
export function hashGuestToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// Read guest token from cookie, generate new if missing
export function getOrCreateGuestToken(req: Request, res: Response): { token: string; hash: string; isNew: boolean } {
  const existing = req.cookies?.[GUEST_COOKIE_NAME];
  if (existing && typeof existing === 'string' && existing.length === 64) {
    return { token: existing, hash: hashGuestToken(existing), isNew: false };
  }

  const token = generateGuestToken();
  const hash = hashGuestToken(token);

  const isProduction = process.env.NODE_ENV === 'production';
  res.cookie(GUEST_COOKIE_NAME, token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'strict' : 'lax',
    maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
    path: '/',
  });

  return { token, hash, isNew: true };
}

export function clearGuestToken(res: Response) {
  res.clearCookie(GUEST_COOKIE_NAME, { path: '/' });
}

// Build cart summary totals from items
export function calculateCartTotals(items: any[]) {
  let subtotal = 0;
  let itemCount = 0;

  for (const item of items) {
    const unitPrice = item.variant ? item.variant.price : item.product.sellingPrice;
    subtotal += unitPrice * item.quantity;
    itemCount += item.quantity;
  }

  return {
    subtotal,
    discount: 0,
    shipping: 0,
    tax: 0,
    grandTotal: subtotal,
    itemCount,
  };
}

// Map a raw cart item to a safe frontend-friendly shape
export function mapCartItem(item: any) {
  const product = item.product;
  const variant = item.variant;

  // Get primary image
  const image = product?.images?.[0]?.url || null;

  // Get available stock
  const inventory = variant?.inventory ?? null;
  const availableStock = inventory ? Math.max(0, inventory.quantity - inventory.reservedQuantity) : 0;

  // Build variant label from option values
  const variantLabel = variant?.optionValues
    ?.map((ov: any) => `${ov.optionValue.option.name}: ${ov.optionValue.value}`)
    .join(' / ') ?? null;

  const unitPrice = variant ? variant.price : product.sellingPrice;
  const mrp = variant ? variant.mrp : product.mrp;

  return {
    id: item.id,
    product: {
      id: product.id,
      productCode: product.productCode,
      name: product.name,
      slug: product.slug,
      image,
      brand: product.brand?.name ?? null,
      status: product.status,
      taxIncluded: product.taxIncluded,
      hsnSacCode: product.hsnSacCode ?? null,
    },
    variant: variant ? {
      id: variant.id,
      sku: variant.sku,
      label: variantLabel,
    } : null,
    quantity: item.quantity,
    unitPrice,
    mrp,
    lineTotal: unitPrice * item.quantity,
    availableStock,
    isAvailable: product.status === 'ACTIVE' && availableStock > 0,
  };
}

export function mapWishlistItem(item: any) {
  const product = item.product;
  const image = product?.images?.[0]?.url || null;
  const totalStock = product?.variants?.reduce((sum: number, v: any) => {
    const inv = v.inventory;
    return sum + (inv ? Math.max(0, inv.quantity - inv.reservedQuantity) : 0);
  }, 0) ?? 0;

  return {
    id: item.id,
    product: {
      id: product.id,
      name: product.name,
      slug: product.slug,
      image,
      sellingPrice: product.sellingPrice,
      mrp: product.mrp,
      status: product.status,
      inStock: totalStock > 0,
    },
    addedAt: item.createdAt,
  };
}
