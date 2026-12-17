import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../utils/jwt';
import { AppError } from '../utils/AppError';
import { prisma } from '../config/database';

declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        role: string;
        permissions?: string[];
      };
    }
  }
}

export const requireAuth = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new AppError('Unauthorized', 401);
    }

    const token = authHeader.split(' ')[1];
    const decoded = verifyAccessToken(token);

    // Get user and their permissions
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: {
        role: {
          include: {
            permissions: {
              include: { permission: true }
            }
          }
        }
      }
    });

    if (!user || !user.isActive) {
      throw new AppError('User not found or inactive', 401);
    }

    req.user = {
      id: user.id,
      role: user.role.name,
      permissions: user.role.permissions.map(p => p.permission.name)
    };

    next();
  } catch (error) {
    next(new AppError('Unauthorized', 401));
  }
};

export const requirePermission = (permissionName: string) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !req.user.permissions?.includes(permissionName)) {
      return next(new AppError('Forbidden', 403));
    }
    next();
  };
};

export const requireRoles = (...allowedRoles: string[]) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user || !req.user.role || !allowedRoles.map(r => r.toUpperCase()).includes(req.user.role.toUpperCase())) {
      return next(new AppError('Forbidden: Insufficient privileges', 403));
    }
    next();
  };
};

// Attach user if JWT is present but never block request — used for guest-compatible endpoints
export const optionalAuth = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) return next();

    const token = authHeader.split(' ')[1];
    const decoded = verifyAccessToken(token);

    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      include: {
        role: {
          include: { permissions: { include: { permission: true } } }
        }
      }
    });

    if (user && user.isActive) {
      req.user = {
        id: user.id,
        role: user.role.name,
        permissions: user.role.permissions.map(p => p.permission.name)
      };
    }
    next();
  } catch {
    next(); // Ignore bad tokens — treat as guest
  }
};
