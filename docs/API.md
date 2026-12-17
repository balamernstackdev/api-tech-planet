# API Contract v1

Base URL: `/api/v1`

## [IMPLEMENTED] Foundation Endpoints

### Health
- `GET /health` : Returns system health status.

### Authentication
- `POST /auth/register` : Creates a new customer account.
- `POST /auth/login` : Authenticates user and returns JWT (sets Refresh Token HTTP-only cookie).
- `GET /auth/me` : Returns the authenticated user's profile and permissions.
- `POST /auth/refresh` : Rotates refresh token and issues a new access token.
- `POST /auth/logout` : Revokes refresh token and clears cookie.

---

## [PLANNED] Future Endpoints

### Products
- `GET /products`
- `GET /products/:slug`
- `POST /products` (Admin)

### Categories & Brands
- `GET /categories`
- `GET /brands`

### Cart & Wishlist
- `GET /cart`
- `POST /cart/items`
- `GET /wishlist`

### Checkout & Orders
- `POST /checkout/validate-cart`
- `POST /orders`
- `GET /orders/me`

### User Account
- `GET /users/me/addresses`
- `POST /users/me/addresses`

## Standard Response Format

**Success:**
```json
{
  "success": true,
  "message": "Optional message",
  "data": { ... }
}
```

**Error:**
```json
{
  "success": false,
  "message": "Error description",
  "errors": [
    { "path": "email", "message": "Invalid email" }
  ]
}
```
