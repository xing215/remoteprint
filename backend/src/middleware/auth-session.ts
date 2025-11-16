import { Request, Response, NextFunction } from 'express';
import { sessions } from '@/routes/auth-simple';
import { db } from '@/db/database';

export interface AuthRequest extends Request {
  user?: {
    _id: string;
    email: string;
    name: string;
    role: string;
    roomId?: string;
  };
}

/**
 * Middleware to protect routes - requires authentication
 */
export const protect = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    // Get token from Authorization header
    const token = req.headers.authorization?.replace('Bearer ', '');

    if (!token) {
      res.status(401).json({ message: 'Not authorized, no token' });
      return;
    }

    // Get session
    const session = sessions.get(token);

    if (!session || session.expiresAt < Date.now()) {
      if (session) sessions.delete(token);
      res.status(401).json({ message: 'Not authorized, session expired' });
      return;
    }

    // Get full user data from database
    const users = db.getUsers();
    const user = users.find((u: any) => u._id === session.userId);

    if (!user) {
      sessions.delete(token);
      res.status(401).json({ message: 'User not found' });
      return;
    }

    // Attach user to request
    req.user = {
      _id: user._id,
      email: user.email,
      name: user.name,
      role: user.role,
      roomId: user.roomId,
    };

    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(401).json({ message: 'Not authorized, token failed' });
  }
};

/**
 * Middleware to authorize specific roles
 */
export const authorize = (...roles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ message: 'Not authorized' });
      return;
    }

    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        message: `User role '${req.user.role}' is not authorized to access this route`,
      });
      return;
    }

    next();
  };
};

/**
 * Legacy function names for backward compatibility
 */
export const requireRole = authorize;
export const authenticateToken = protect;
