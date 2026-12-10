import { useState } from 'react';
import { apiRequest } from '../services/api';

interface PoolUser {
  id: string;
  email: string;
  full_name: string;
  department: string;
  graduation_year: number;
  gender: string | null;
  bio: string | null;
  accountability_score: number;
  preferred_departments: string[];
  subjects_need_help: string[];
  subjects_can_teach: string[];
  study_style_pref: string[];
  group_size_pref: number[];
  time_slots: string[];
}

interface PoolCardProps {
  user: PoolUser;
  onMatch: (receiverId: string) => void;
}

export function PoolCard({ user, onMatch }: PoolCardProps) {
  const [sending, setSending] = useState(false);

  const handleAsk = async () => {
    setSending(true);
    try {
      const res = await apiRequest('/match-requests', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ receiver_id: user.id, message: 'Want to study together?' }),
      });
      if (!res.ok) {
        const data = await res.json();
        alert(data.error || 'Failed to send request');
        return;
      }
      onMatch(user.id);
    } catch {
      alert('Something went wrong. Please try again.');
    } finally {
      setSending(false);
    }
  };

  const scoreColor = user.accountability_score >= 80 ? 'text-green-600' :
    user.accountability_score >= 60 ? 'text-amber-600' : 'text-red-600';

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
      <div className="flex items-start justify-between mb-3">
        <div>
          <h3 className="text-lg font-bold text-slate-900">{user.full_name}</h3>
          <p className="text-sm text-slate-500">
            {user.department} • Class of {user.graduation_year}
          </p>
        </div>
        <span className={`text-sm font-bold px-2 py-1 rounded ${scoreColor}`}>
          Score {user.accountability_score}
        </span>
      </div>

      {user.bio && (
        <p className="text-sm text-slate-600 mb-3">{user.bio}</p>
      )}

      <div className="flex flex-wrap gap-2 mb-4">
        {user.subjects_need_help.slice(0, 3).map((s) => (
          <span key={s} className="text-xs bg-brand-50 text-brand-700 px-2 py-1 rounded border border-brand-100">
            Need: {s}
          </span>
        ))}
        {user.subjects_can_teach.slice(0, 3).map((s) => (
          <span key={s} className="text-xs bg-green-50 text-green-700 px-2 py-1 rounded border border-green-100">
            Teach: {s}
          </span>
        ))}
      </div>

      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-500">
          {user.study_style_pref.join(', ') || 'Not set'}
        </span>
        <button
          onClick={() => handleAsk()}
          disabled={sending}
          className="bg-brand-600 text-white px-4 py-2 rounded-lg font-medium disabled:opacity-50 hover:bg-brand-700 transition"
        >
          {sending ? 'Asking…' : 'Ask to study'}
        </button>
      </div>
    </div>
  );
}
