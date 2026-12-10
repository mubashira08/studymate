import { Router, Request, Response } from 'express';
import {
  checkDomainAllowed,
  checkRateLimit,
  generateOTP,
  makeOTPHash,
  storeOTP,
  OTP_TTL_MS,
} from '../services/otp';
import { sendOTP } from '../services/resend';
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

export default router;
