import { Router, Request, Response } from 'express';
import {
  checkDomainAllowed,
  checkRateLimit,
  generateOTP,
  makeOTPHash,
  storeOTP,
  getLatestOTP,
  incrementAttempts,
  markVerified,
  verifyOTPHash,
  MAX_ATTEMPTS,
  OTP_TTL_MS,
} from '../services/otp';
import { requireAuth, type AuthRequest } from '../middleware/requireAuth';
import { sendOTP } from '../services/resend';
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
  hashToken,
} from '../services/jwt';
import { env } from '../env';
import { query } from '../db';

const router = Router();

router.post(
  '/request-otp',
  async (req: Request, res: Response): Promise<void> => {
    const { email } = req.body as { email?: string };

    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Valid email required', success: false });
      return;
    }

    const domain = email.split('@')[1]!.toLowerCase();
    const ip = req.ip ?? 'unknown';

    // Rate limit check
    const rateLimit = await checkRateLimit(email, ip);
    if (!rateLimit.allowed) {
      res.status(429).json({
        error: 'Too many OTP requests. Please try again later.',
        success: false,
      });
      return;
    }

    // Domain allowlist check
    const allowed = await checkDomainAllowed(domain);
    if (!allowed) {
      res.status(403).json({
        error: 'domain_not_registered',
        message: 'Your college is not registered yet. Request access instead.',
        success: false,
      });
      return;
    }

    // Generate and store OTP
    const otp = generateOTP();
    const otpHash = makeOTPHash(otp);
    const expiresAt = new Date(Date.now() + OTP_TTL_MS);

    try {
      await storeOTP(email, otpHash, 'signup', expiresAt);
      await sendOTP({ to: email, otp, purpose: 'signup' });

      res.json({
        message: 'OTP sent. Check your inbox.',
        email,
        expiresInMinutes: 10,
        // Test mode only: no real email is sent, so surface the code for manual entry
        ...(env.NODE_ENV !== 'production' ? { devOtp: otp } : {}),
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[auth/request-otp]', message);
      res.status(500).json({
        error: 'Failed to send OTP',
        success: false,
      });
    }
  }
);

router.post(
  '/domain-request',
  async (req: Request, res: Response): Promise<void> => {
    const { email, domain, college_name } = req.body as {
      email?: string;
      domain?: string;
      college_name?: string;
    };

    if (!email || !domain) {
      res.status(400).json({
        error: 'Email and domain are required',
        success: false,
      });
      return;
    }

    try {
      await query(
        `INSERT INTO domain_requests (email, domain, college_name, status, created_at)
         VALUES ($1, $2, $3, 'pending', now())`,
        [email, domain.toLowerCase(), college_name ?? null]
      );

      res.json({
        message: 'Access request submitted. We will review and notify you.',
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[auth/domain-request]', message);
      res.status(500).json({
        error: 'Failed to submit domain request',
        success: false,
      });
    }
  }
);

router.post(
  '/verify-otp',
  async (req: Request, res: Response): Promise<void> => {
    const { email, otp } = req.body as { email?: string; otp?: string };

    if (!email || !otp) {
      res.status(400).json({
        error: 'Email and OTP are required',
        success: false,
      });
      return;
    }

    try {
      const record = await getLatestOTP(email, 'signup');

      if (!record) {
        res.status(400).json({
          error: 'No OTP found. Request a new one.',
          success: false,
        });
        return;
      }

      if (record.attempts >= MAX_ATTEMPTS) {
        res.status(400).json({
          error: 'Too many attempts. Request a new OTP.',
          success: false,
        });
        return;
      }

      if (new Date(record.expires_at) < new Date()) {
        res.status(400).json({
          error: 'OTP expired. Request a new one.',
          success: false,
        });
        return;
      }

      if (!verifyOTPHash(otp, record.otp_hash)) {
        await incrementAttempts(record.id);
        const remaining = MAX_ATTEMPTS - (record.attempts + 1);
        res.status(400).json({
          error: `Invalid OTP. ${remaining} attempt(s) remaining.`,
          success: false,
        });
        return;
      }

      await markVerified(record.id);

      // Find or create user
      const existingResult = await query(
        'SELECT id, email_verified_at FROM users WHERE email = $1',
        [email]
      );
      const existing = existingResult.rows as Array<{
        id: string;
        email_verified_at: Date | null;
      }>;

      let userId: string;
      let isNewUser = false;

      if (existing.length > 0) {
        userId = existing[0].id;
        if (!existing[0].email_verified_at) {
          await query(
            'UPDATE users SET email_verified_at = now() WHERE id = $1',
            [userId]
          );
        }
      } else {
        const insertedResult = await query(
          `INSERT INTO users (email, email_verified_at, full_name, department, graduation_year, is_active, account_status, created_at, updated_at)
           VALUES ($1, now(), $2, $3, $4, false, 'active', now(), now())
           RETURNING id`,
          [email, email.split('@')[0], 'General', new Date().getFullYear()]
        );
        const inserted = insertedResult.rows as Array<{ id: string }>;
        userId = inserted[0].id;
        isNewUser = true;
      }

      // Issue tokens
      const accessToken = signAccessToken({ userId, email });
      const refreshToken = signRefreshToken({ userId, email });
      const refreshTokenHash = hashToken(refreshToken);
      const refreshExpiresAt = new Date(Date.now() + env.JWT_REFRESH_TTL_MS);

      await query(
        `INSERT INTO user_sessions (user_id, token_hash, device_info, expires_at)
         VALUES ($1, $2, $3, $4)`,
        [userId, refreshTokenHash, JSON.stringify({}), refreshExpiresAt]
      );

      res.json({
        accessToken,
        refreshToken,
        isNewUser,
        success: true,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[auth/verify-otp]', message);
      res.status(500).json({
        error: 'Failed to verify OTP',
        success: false,
      });
    }
  }
);

router.post(
  '/refresh',
  async (req: Request, res: Response): Promise<void> => {
    const { refreshToken } = req.body as { refreshToken?: string };

    if (!refreshToken) {
      res.status(400).json({
        error: 'Refresh token required',
        success: false,
      });
      return;
    }

    const payload = verifyRefreshToken(refreshToken);
    if (!payload) {
      res.status(401).json({
        error: 'Invalid or expired refresh token',
        success: false,
      });
      return;
    }

    const tokenHash = hashToken(refreshToken);
    const sessionResult = await query(
      `SELECT id, user_id FROM user_sessions
       WHERE token_hash = $1 AND revoked_at IS NULL AND expires_at > now()`,
      [tokenHash]
    );
    const session = sessionResult.rows as Array<{ id: string; user_id: string }>;

    if (session.length === 0) {
      res.status(401).json({
        error: 'Refresh token not found or revoked',
        success: false,
      });
      return;
    }

    // Rotation: revoke old, issue new
    await query(
      'UPDATE user_sessions SET revoked_at = now() WHERE id = $1',
      [session[0].id]
    );

    const newAccessToken = signAccessToken({
      userId: session[0].user_id,
      email: payload.email,
    });
    const newRefreshToken = signRefreshToken({
      userId: session[0].user_id,
      email: payload.email,
    });
    const newRefreshTokenHash = hashToken(newRefreshToken);
    const newRefreshExpiresAt = new Date(
      Date.now() + env.JWT_REFRESH_TTL_MS
    );

    await query(
      `INSERT INTO user_sessions (user_id, token_hash, device_info, expires_at)
       VALUES ($1, $2, $3, $4)`,
      [
        session[0].user_id,
        newRefreshTokenHash,
        JSON.stringify({}),
        newRefreshExpiresAt,
      ]
    );

    res.json({
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      success: true,
    });
  }
);

router.get(
  '/me',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    try {
      const meResult = await query(
        `SELECT id, email, email_verified_at, full_name, department, graduation_year,
                gender, bio, is_active, account_status, onboarding_completed_at, created_at, updated_at
         FROM users WHERE id = $1`,
        [req.userId]
      );
      const rows = meResult.rows as Array<{
        id: string;
        email: string;
        email_verified_at: Date | null;
        full_name: string;
        department: string;
        graduation_year: number;
        gender: string | null;
        bio: string | null;
        is_active: boolean;
        account_status: string;
        onboarding_completed_at: Date | null;
        created_at: Date;
        updated_at: Date;
      }>;

      if (rows.length === 0) {
        res.status(404).json({ error: 'User not found', success: false });
        return;
      }

      res.json({ user: rows[0], success: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[auth/me]', message);
      res.status(500).json({ error: 'Failed to fetch profile', success: false });
    }
  }
);

router.patch(
  '/me',
  requireAuth,
  async (req: AuthRequest, res: Response): Promise<void> => {
    const { full_name, department, graduation_year, gender, bio } = req.body as {
      full_name?: string;
      department?: string;
      graduation_year?: number;
      gender?: string;
      bio?: string;
    };

    const updates: string[] = [];
    const values: unknown[] = [];
    let paramIndex = 1;

    if (full_name !== undefined) {
      updates.push(`full_name = $${paramIndex++}`);
      values.push(full_name);
    }
    if (department !== undefined) {
      updates.push(`department = $${paramIndex++}`);
      values.push(department);
    }
    if (graduation_year !== undefined) {
      updates.push(`graduation_year = $${paramIndex++}`);
      values.push(graduation_year);
    }
    if (gender !== undefined) {
      updates.push(`gender = $${paramIndex++}`);
      values.push(gender);
    }
    if (bio !== undefined) {
      updates.push(`bio = $${paramIndex++}`);
      values.push(bio);
    }

    if (updates.length === 0) {
      res.status(400).json({ error: 'No fields to update', success: false });
      return;
    }

    updates.push(`updated_at = now()`);
    values.push(req.userId);

    try {
      await query(
        `UPDATE users SET ${updates.join(', ')} WHERE id = $${paramIndex}`,
        values
      );

      const meResult2 = await query(
        `SELECT id, email, full_name, department, graduation_year, gender, bio,
                is_active, account_status, onboarding_completed_at, updated_at
         FROM users WHERE id = $1`,
        [req.userId]
      );
      const rows = meResult2.rows as Array<{
        id: string;
        email: string;
        full_name: string;
        department: string;
        graduation_year: number;
        gender: string | null;
        bio: string | null;
        is_active: boolean;
        account_status: string;
        onboarding_completed_at: Date | null;
        updated_at: Date;
      }>;

      res.json({ user: rows[0], success: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('[auth/me PATCH]', message);
      res.status(500).json({ error: 'Failed to update profile', success: false });
    }
  }
);

export default router;
