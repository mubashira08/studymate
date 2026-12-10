import { env } from '../env';

const RESEND_API_URL = 'https://api.resend.com/emails';

export interface SendOTPParams {
  to: string;
  otp: string;
  purpose: 'signup' | 'login';
}

export async function sendOTP(params: SendOTPParams): Promise<void> {
  if (!env.RESEND_API_KEY || env.RESEND_API_KEY.startsWith('re_test_')) {
    // Dev/test mode: log OTP to console so developer can copy it
    console.log(
      `[resend:test] OTP for ${params.to} (${params.purpose}): ${params.otp}`
    );
    return;
  }

  const response = await fetch(RESEND_API_URL, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.RESEND_FROM,
      to: params.to,
      subject: `Your StudyMate verification code: ${params.otp}`,
      html: `
        <h2>StudyMate</h2>
        <p>Your verification code is <strong>${params.otp}</strong></p>
        <p>It expires in 10 minutes.</p>
        <p>If you didn't request this, please ignore this email.</p>
      `,
    }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Resend API error: ${response.status} ${body}`);
  }
}
