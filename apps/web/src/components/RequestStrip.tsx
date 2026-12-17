import { useState, useEffect, useRef } from 'react';
import { apiRequest } from '../services/api';

interface PendingRequest {
  id: string;
  sender_id?: string;
  receiver_id?: string;
  full_name: string;
  department: string;
  graduation_year: number;
  message: string | null;
  status: string;
  session_id: string | null;
  expires_at: Date;
  created_at: Date;
}

interface RequestStripProps {
  outgoing: PendingRequest[];
  incoming: PendingRequest[];
  onRefresh: () => void;
}

export function RequestStrip({
  outgoing,
  incoming,
  onRefresh,
}: RequestStripProps) {
  const [acceptingRequest, setAcceptingRequest] = useState<string | null>(null);

  // Countdown timers per outgoing request
  const [timers, setTimers] = useState<Record<string, number>>({});

  // Track accepted requests already redirected (avoid redirect loops)
  const redirectedRef = useRef<Set<string>>(new Set());

  // Check if an accepted request's session is still active before redirecting
  useEffect(() => {
    const checkAndRedirect = async () => {
      for (const req of outgoing) {
        if (req.status !== 'accepted' || !req.session_id) continue;
        if (redirectedRef.current.has(req.id)) continue;

        try {
          const res = await apiRequest(`/sessions/${req.session_id}`);
          const data = await res.json();
          if (data.session?.status === 'completed') {
            // Session already ended — don't redirect, mark as handled
            redirectedRef.current.add(req.id);
            continue;
          }
          // Session is active — redirect to it
          redirectedRef.current.add(req.id);
          window.location.href = `/session/${req.session_id}`;
          return;
        } catch {
          // ignore — will retry on next render
        }
      }
    };

    checkAndRedirect();
  }, [outgoing]);

  useEffect(() => {
    const interval = setInterval(() => {
      setTimers((prev) => {
        const next: Record<string, number> = { ...prev };
        let changed = false;
        for (const req of outgoing) {
          const remaining =
            new Date(req.expires_at).getTime() - Date.now();
          if (remaining !== (prev[req.id] ?? 0)) {
            next[req.id] = Math.max(0, remaining);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [outgoing]);

  const formatTime = (ms: number): string => {
    const totalSeconds = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes}:${seconds.toString().padStart(2, '0')}`;
  };

  const handleAccept = async (req: PendingRequest) => {
    setAcceptingRequest(req.id);
    try {
      const res = await apiRequest(`/match-requests/${req.id}/accept`, {
        method: 'POST',
      });
      if (!res.ok) {
        const data = await res.json();
        alert(data.error || 'Failed to accept');
        return;
      }
      const data = await res.json();
      if (data.sessionId) {
        window.location.href = `/session/${data.sessionId}`;
        return;
      }
      onRefresh();
    } catch {
      alert('Something went wrong. Please try again.');
    } finally {
      setAcceptingRequest(null);
    }
  };

  const handleDecline = async (req: PendingRequest) => {
    try {
      const res = await apiRequest(`/match-requests/${req.id}/decline`, {
        method: 'POST',
      });
      if (!res.ok) {
        const data = await res.json();
        alert(data.error || 'Failed to decline');
        return;
      }
      onRefresh();
    } catch {
      alert('Something went wrong. Please try again.');
    }
  };

  const hasAnyExpired = outgoing.some(
    (req) => (timers[req.id] ?? 0) <= 0
  );

  return (
    <div className="bg-white rounded-2xl p-5 shadow-sm mb-6 border border-slate-200">
      <h3 className="text-lg font-bold mb-4">Pending requests</h3>

      {/* Outgoing requests with countdown */}
      {outgoing.length > 0 && (
        <div className="mb-5">
          <h4 className="text-sm font-semibold text-slate-700 mb-2">
            Outgoing ({outgoing.length})
          </h4>
          <div className="space-y-3">
            {outgoing.map((req) => {
              const remaining = timers[req.id] ?? 0;
              const expired = remaining <= 0;
              const ringProgress = expired
                ? 0
                : Math.max(0, remaining / 120000); // 120s window

              return (
                <div
                  key={req.id}
                  className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-100"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-xs font-medium text-slate-600">
                      {req.full_name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <span className="text-sm font-medium">{req.full_name}</span>
                      <br />
                      <span className="text-xs text-slate-500">
                        {req.department} • Class of {req.graduation_year}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-14 h-14 relative">
                      <svg
                        className="w-14 h-14 transform -rotate-90"
                        viewBox="0 0 44 44"
                      >
                        <circle
                          cx="22"
                          cy="22"
                          r="18"
                          stroke="e5e7eb"
                          strokeWidth="4"
                          fill="none"
                        />
                        <circle
                          cx="22"
                          cy="22"
                          r="18"
                          stroke={expired ? '#ef4444' : '#3b82f6'}
                          strokeWidth="4"
                          strokeDasharray={
                            ringProgress > 0
                              ? `${ringProgress * 113} 113`
                              : '0 113'
                          }
                          strokeDashoffset="0"
                          fill="none"
                          className="transition-all duration-500"
                        />
                      </svg>
                      <span className="absolute text-[10px] font-bold text-center leading-none">
                        {formatTime(remaining)}
                      </span>
                    </div>
                    {expired ? (
                      <span className="text-xs text-red-600 font-medium">
                        Expired
                      </span>
                    ) : null}
                  </div>
                </div>
              );
            })}
            {hasAnyExpired && (
              <p className="text-sm text-red-600 mt-2">
                One or more requests expired. Want us to suggest similar people?
              </p>
            )}
          </div>
        </div>
      )}

      {/* Incoming requests */}
      {incoming.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-slate-700 mb-3">
            Incoming ({incoming.length})
          </h4>
          <div className="space-y-3">
            {incoming.map((req) => (
              <div
                key={req.id}
                className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-100 group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-xs font-medium text-slate-600">
                    {req.full_name.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <span className="text-sm font-medium">{req.full_name}</span>
                    <br />
                    <span className="text-xs text-slate-500">
                      {req.department} • Class of {req.graduation_year}
                    </span>
                    {req.message && (
                      <p className="text-[10px] text-slate-500 mt-1 italic">
                        "{req.message}"
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleAccept(req)}
                    disabled={acceptingRequest === req.id}
                    className="text-xs bg-green-600 text-white px-2.5 py-1.5 rounded hover:bg-green-700 disabled:opacity-50"
                  >
                    {acceptingRequest === req.id ? 'Accepting…' : 'Accept'}
                  </button>
                  <button
                    onClick={() => handleDecline(req)}
                    className="text-xs bg-red-600 text-white px-2.5 py-1.5 rounded hover:bg-red-700 disabled:opacity-50"
                  >
                    Decline
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {outgoing.length === 0 && incoming.length === 0 && (
        <p className="text-sm text-slate-400 text-center py-4">
          No pending requests.
        </p>
      )}
    </div>
  );
}
