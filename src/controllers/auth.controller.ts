import { Request, Response, NextFunction } from 'express';
import { prisma } from '../config/database';
import { hashPassword, comparePassword } from '../utils/password';
import { generateAccessToken, generateRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { AppError } from '../utils/AppError';
import crypto from 'crypto';

export class AuthController {
  
  public register = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { firstName, lastName, email, phone, password } = req.body;

      const existingUser = await prisma.user.findFirst({
        where: { OR: [{ email }, { phone }] }
      });
      if (existingUser) {
        throw new AppError('Email or phone already in use', 409);
      }

      // Get CUSTOMER role
      const role = await prisma.role.findUnique({ where: { name: 'CUSTOMER' }});
      if (!role) throw new AppError('Default role not found', 500);

      const hashedPassword = await hashPassword(password);
      
      const user = await prisma.user.create({
        data: {
          firstName,
          lastName,
          email,
          phone,
          passwordHash: hashedPassword,
          roleId: role.id
        }
      });

      res.status(201).json({
        success: true,
        message: 'Registration successful',
        data: {
          user: {
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName
          }
        }
      });
    } catch (error) {
      next(error);
    }
  };

  public login = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password } = req.body;

      const user = await prisma.user.findUnique({
        where: { email },
        include: { role: true }
      });

      if (!user || !user.isActive || !(await comparePassword(password, user.passwordHash))) {
        throw new AppError('Invalid credentials', 401);
      }

      await prisma.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() }
      });

      const accessToken = generateAccessToken({ userId: user.id, role: user.role.name });
      const refreshToken = generateRefreshToken({ userId: user.id, role: user.role.name });

      const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      
      const expiryDate = new Date();
      expiryDate.setDate(expiryDate.getDate() + 7);

      await prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash,
          expiresAt: expiryDate
        }
      });

      res.cookie('refreshToken', refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000 // 7 days
      });

      res.json({
        success: true,
        message: 'Login successful',
        data: {
          accessToken,
          user: {
            id: user.id,
            email: user.email,
            firstName: user.firstName,
            lastName: user.lastName,
            role: user.role.name
          }
        }
      });
    } catch (error) {
      next(error);
    }
  };

  public me = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await prisma.user.findUnique({
        where: { id: req.user!.id },
        select: {
          id: true, userCode: true, firstName: true, lastName: true, email: true, phone: true,
          role: { select: { name: true, permissions: { select: { permission: { select: { name: true } } } } } }
        }
      });

      res.json({
        success: true,
        data: {
          id: user!.id,
          userCode: user!.userCode,
          firstName: user!.firstName,
          lastName: user!.lastName,
          email: user!.email,
          phone: user!.phone,
          role: user!.role.name,
          permissions: user!.role.permissions.map((p: any) => p.permission.name)
        }
      });
    } catch (error) {
      next(error);
    }
  };

  public refresh = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const refreshToken = req.cookies?.refreshToken;
      if (!refreshToken) throw new AppError('Refresh token required', 401);

      verifyRefreshToken(refreshToken);
      const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

      const storedToken = await prisma.refreshToken.findUnique({
        where: { tokenHash },
        include: { user: { include: { role: true } } }
      });

      if (!storedToken || storedToken.revokedAt || storedToken.expiresAt < new Date()) {
        throw new AppError('Invalid or expired refresh token', 401);
      }

      if (!storedToken.user.isActive) {
        throw new AppError('User is inactive', 401);
      }

      // Rotate token
      await prisma.refreshToken.delete({ where: { tokenHash } });
      
      const newAccessToken = generateAccessToken({ userId: storedToken.user.id, role: storedToken.user.role.name });
      const newRefreshToken = generateRefreshToken({ userId: storedToken.user.id, role: storedToken.user.role.name });
      const newTokenHash = crypto.createHash('sha256').update(newRefreshToken).digest('hex');

      const expiryDate = new Date();
      expiryDate.setDate(expiryDate.getDate() + 7);

      await prisma.refreshToken.create({
        data: {
          userId: storedToken.user.id,
          tokenHash: newTokenHash,
          expiresAt: expiryDate
        }
      });

      res.cookie('refreshToken', newRefreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'strict',
        maxAge: 7 * 24 * 60 * 60 * 1000
      });

      res.json({
        success: true,
        data: { accessToken: newAccessToken }
      });
    } catch (error) {
      next(error);
    }
  };

  public logout = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const refreshToken = req.cookies?.refreshToken;
      if (refreshToken) {
        const tokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
        await prisma.refreshToken.updateMany({
          where: { tokenHash },
          data: { revokedAt: new Date() }
        });
      }
      res.clearCookie('refreshToken');
      res.json({ success: true, message: 'Logged out successfully' });
    } catch (error) {
      next(error);
    }
  };
}
