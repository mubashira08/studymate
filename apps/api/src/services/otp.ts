import crypto from 'crypto';
import { query } from '../db';

const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ATTEMPTS = 5; // max verify attempts per OTP
const MAX_OTPS_PER_EMAIL_PER_10MIN = 3;
const MAX_OTPS_PER_IP_PER_HOUR = 5;

// In-memory IP rate tracking (MVP; resets on server restart)
const ipRequestCounts = new Map<string, { count: number; firstRequest: number }>();

export function generateOTP(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export function generateSalt(): string {
  return crypto.randomBytes(16).toString('hex');
}

export function hashOTP(otp: string, salt: string): string {
  return crypto.createHash('sha256').update(otp + salt).digest('hex');
}

export function makeOTPHash(otp: string): string {
  const salt = generateSalt();
  const hash = hashOTP(otp, salt);
  return `${salt}:${hash}`;
}

export function verifyOTPHash(otp: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hash] = parts;
  return hashOTP(otp, salt) === hash;
}

export async function checkDomainAllowed(domain: string): Promise<boolean> {
  const result = await query(
    'SELECT is_active FROM college_domains WHERE domain = $1',
    [domain]
  );
  const rows = result.rows as Array<{ is_active: boolean }>;
  return rows.length > 0 && rows[0].is_active === true;
}

export async function checkRateLimit(email: string, ip: string): Promise<{ allowed: boolean; reason?: string }> {
  const now = Date.now();
  const tenMinAgo = new Date(now - OTP_TTL_MS).toISOString();

  // Email-based: max 3 OTPs per 10 minutes
  const emailResult = await query(
    `SELECT COUNT(*)::int AS cnt
     FROM otp_verifications
     WHERE email = $1 AND created_at > $2`,
    [email, tenMinAgo]
  );
  const emailRows = emailResult.rows as Array<{ cnt: number }>;

  if (emailRows[0].cnt >= MAX_OTPS_PER_EMAIL_PER_10MIN) {
    return { allowed: false, reason: 'too_many_otps_email' };
  }

  // IP-based: max 5 per hour (in-memory for MVP)
  const hourAgo = now - 60 * 60 * 1000;
  const ipData = ipRequestCounts.get(ip);
  if (ipData) {
    if (ipData.firstRequest < hourAgo) {
      ipRequestCounts.set(ip, { count: 1, firstRequest: now });
    } else if (ipData.count >= MAX_OTPS_PER_IP_PER_HOUR) {
      return { allowed: false, reason: 'too_many_otps_ip' };
    } else {
      ipData.count += 1;
    }
  } else {
    ipRequestCounts.set(ip, { count: 1, firstRequest: now });
  }

  return { allowed: true };
}

export async function storeOTP(
  email: string,
  otpHash: string,
  purpose: string,
  expiresAt: Date
): Promise<void> {
  await query(
    `INSERT INTO otp_verifications (email, otp_hash, purpose, attempts, expires_at, created_at)
     VALUES ($1, $2, $3, 0, $4, now())`,
    [email, otpHash, purpose, expiresAt]
  );
}

export async function getLatestOTP(
  email: string,
  purpose: string
): Promise<{
  id: string;
  otp_hash: string;
  attempts: number;
  expires_at: Date;
  verified_at: Date | null;
} | null> {
  const result = await query(
    `SELECT id, otp_hash, attempts, expires_at, verified_at
     FROM otp_verifications
     WHERE email = $1 AND purpose = $2 AND verified_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [email, purpose]
  );
  const rows = result.rows as Array<{
    id: string;
    otp_hash: string;
    attempts: number;
    expires_at: Date;
    verified_at: Date | null;
  }>;

  return rows.length > 0 ? rows[0] : null;
}

export async function incrementAttempts(id: string): Promise<void> {
  await query(
    `UPDATE otp_verifications SET attempts = attempts + 1 WHERE id = $1`,
    [id]
  );
}

export async function markVerified(id: string): Promise<void> {
  await query(
    `UPDATE otp_verifications SET verified_at = now() WHERE id = $1`,
    [id]
  );
}

export { OTP_TTL_MS, MAX_ATTEMPTS };
