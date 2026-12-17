# Laptop Store Database Architecture

## Prisma ORM Models

### Authentication & Users
- **User**: Core customer and admin table (email, passwordHash, roleId, phone).
- **Role**: `SUPER_ADMIN`, `ADMIN`, `MANAGER`, `STAFF`, `CUSTOMER`.
- **Permission**: Granular resource permissions (`products.read`, `orders.update`).
- **RolePermission**: Join table for RBAC.
- **RefreshToken**: Stores hashed refresh tokens and revocation status for secure stateless JWT rotation.
- **Address**: Stores multiple addresses for users (Shipping, Billing, Home, Work).

### Products & Catalog
- **Category**: Self-referencing hierarchical structure (e.g., `Laptops -> Gaming Laptops`).
- **Brand**: Manufacturer data.
- **Product**: Core product data (mrp, sellingPrice, SEO). Status (`DRAFT`, `ACTIVE`, `ARCHIVED`).
- **ProductImage**: Multiple images per product with `isPrimary` flag.
- **ProductVariant**: Specific purchasable SKU (e.g., `16GB RAM + 512GB SSD`).
- **ProductOption & ProductOptionValue**: EAV architecture to avoid hardcoding `RAM` or `Color` columns.
- **SpecificationGroup & Specification**: Grouped tech specs (e.g., `Performance -> Processor -> Intel i7`).

### Inventory
- **Inventory**: Tracks available and reserved stock for a specific `ProductVariant`.
- **InventoryMovement**: Ledger of stock changes (`PURCHASE`, `SALE`, `RETURN`, `DAMAGE`, `ADJUSTMENT`).

### Shopping State
- **Cart & CartItem**: Persists cart contents across devices.
- **Wishlist & WishlistItem**: Saved items.

### Orders & Checkout
- **Coupon & CouponUsage**: Discount engine.
- **Order**: Captures the state of an order including totals and snapshots.
- **OrderItem**: Snapshots of price and product name to prevent historical order corruption.
- **Payment**: Payment gateway abstraction (`PENDING`, `AUTHORIZED`, `PAID`, `FAILED`).

### Content & Engagement
- **Review & ReviewImage**: User-submitted ratings and photos (`PENDING` approval by default).
- **Banner**: CMS for the storefront.

## Business Rules

1. **Identifiers**: The system uses `cuid()` internally for PKs (`id`) but generates business-readable IDs (like `userCode`, `orderNumber`) for display.
2. **Order Integrity**: `OrderItem` stores the `productNameSnapshot` and `price`. `Order` stores `shippingAddressSnapshot`. This ensures order history never mutates if a user edits their address or a product changes its name.
3. **Deletion**: Uses Cascade deletion safely from parents (e.g. deleting a `User` cascades to `Cart`), but never cascades to `Order`. Orders are permanent ledgers.
