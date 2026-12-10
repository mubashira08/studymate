import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '../services/jwt';

export interface AuthRequest extends Request {
  userId?: string;
  email?: string;
}

export function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authorization header required', success: false });
    return;
  }

  const token = authHeader.substring(7);
  const payload = verifyAccessToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired access token', success: false });
    return;
  }

  req.userId = payload.userId;
  req.email = payload.email;
  next();
}
