import { useState, FormEvent } from 'react';
import { apiRequest, setTokens } from '../services/api';

type Step = 'email' | 'otp' | 'domain-request';

export function Login() {
  const [email, setEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [step, setStep] = useState<Step>('email');
  const [resendTimer, setResendTimer] = useState(0);
  const [devOtp, setDevOtp] = useState<string | null>(null);

  const domain = email.split('@')[1] ?? '';

  const handleRequestOTP = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await apiRequest('/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      if (res.status === 403) {
        const data = await res.json();
        if (data.error === 'domain_not_registered') {
          setStep('domain-request');
          return;
        }
      }

      if (!res.ok) {
        const data = await res.json();
        setError(data.error || 'Failed to send OTP');
        setLoading(false);
        return;
      }

      const data = await res.json();
      setDevOtp(typeof data.devOtp === 'string' ? data.devOtp : null);
      setOtp('');
      setStep('otp');
      startResendTimer();
    } catch {
      setError('Something went wrong. Please try again.');
      setLoading(false);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await apiRequest('/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, otp }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error || 'Invalid OTP');
        setLoading(false);
        return;
      }

      const data = await res.json();
      setTokens(data.accessToken, data.refreshToken);
      window.location.href = '/onboarding';
    } catch {
      setError('Something went wrong. Please try again.');
      setLoading(false);
    } finally {
      setLoading(false);
    }
  };

  const handleDomainRequest = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await apiRequest('/auth/domain-request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, domain, college_name: domain }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error || 'Failed to submit request');
        setLoading(false);
        return;
      }

      setError('');
      setStep('email');
    } catch {
      setError('Something went wrong. Please try again.');
      setLoading(false);
    } finally {
      setLoading(false);
    }
  };

  const startResendTimer = () => {
    setResendTimer(60);
    const interval = setInterval(() => {
      setResendTimer((prev) => (prev <= 1 ? 0 : prev - 1));
      if (resendTimer <= 1) clearInterval(interval);
    }, 1000);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center">
      <div className="max-w-md w-full px-6 py-8 bg-white rounded-2xl shadow-sm">
        <h1 className="text-2xl font-bold text-slate-900 mb-2">StudyMate</h1>
        <p className="text-slate-500 mb-6">
          College study-partner matching PWA
        </p>

        {step === 'email' && (
          <form onSubmit={handleRequestOTP} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                College email
              </label>
              <input
                type="email"
                className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@college.edu"
                required
              />
            </div>
            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full bg-brand-600 text-white py-3 rounded-lg font-semibold disabled:opacity-50"
            >
              {loading ? 'Sending OTP…' : 'Send verification code'}
            </button>
            <p className="text-sm text-slate-500 mt-6">
              Not your college?{' '}
              <button
                type="button"
                onClick={() => setStep('domain-request')}
                className="text-brand-600 font-medium underline"
              >
                Request access
              </button>
            </p>
          </form>
        )}

        {step === 'otp' && (
          <div className="space-y-4">
            <p className="text-slate-500 mb-6">
              Enter the 6-digit code sent to{' '}
              <span className="font-medium">{email}</span>
            </p>
            <form onSubmit={handleVerifyOTP} className="space-y-4">
              <div className="flex gap-2 justify-center">
                {Array.from({ length: 6 }).map((_, i) => (
                  <input
                    key={i}
                    type="text"
                    maxLength={1}
                    className="w-10 h-12 text-center text-xl font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                    value={otp[i] ?? ''}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '');
                      setOtp((prev) => prev.substring(0, i) + val + prev.substring(i + 1));
                    }}
                    autoComplete="one-time-code"
                    inputMode="numeric"
                  />
                ))}
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              {devOtp && (
                <p className="text-sm text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 text-center">
                  Test mode — your code is <span className="font-mono font-bold">{devOtp}</span>
                </p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-brand-600 text-white py-3 rounded-lg font-semibold disabled:opacity-50"
              >
                {loading ? 'Verifying…' : 'Verify code'}
              </button>
            </form>
            <p className="text-sm text-slate-500 mt-4">
              Didn't receive it?{' '}
              {resendTimer > 0 ? (
                <span className="text-slate-400">Resend in {resendTimer}s</span>
              ) : (
                <button
                  type="button"
                  onClick={handleRequestOTP}
                  className="text-brand-600 font-medium underline disabled:opacity-50"
                  disabled={loading}
                >
                  Resend code
                </button>
              )}
            </p>
            <p className="text-sm text-slate-500 mt-4">
              <button
                type="button"
                onClick={() => setStep('email')}
                className="text-slate-500 underline hover:text-slate-700"
              >
                Change email
              </button>
            </p>
          </div>
        )}

        {step === 'domain-request' && (
          <div className="space-y-4">
            <p className="text-slate-500 mb-6">
              Your college <span className="font-medium">{domain}</span> isn't registered yet. We'll notify you when it's available.
            </p>
            <form onSubmit={handleDomainRequest} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                  value={email}
                  readOnly
                />
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-brand-600 text-white py-3 rounded-lg font-semibold disabled:opacity-50"
              >
                {loading ? 'Submitting…' : 'Request access'}
              </button>
            </form>
            <p className="text-sm text-slate-500 mt-6">
              <button
                type="button"
                onClick={() => setStep('email')}
                className="text-slate-500 underline hover:text-slate-700"
              >
                Back to email
              </button>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
