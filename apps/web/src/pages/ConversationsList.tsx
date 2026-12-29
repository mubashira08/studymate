import { useState, useEffect } from 'react';
import { useAuth } from '../auth/AuthContext';
import { apiRequest } from '../services/api';

interface Conversation {
  id: string;
  status: string;
  connection_type: string;
  expires_at: string | null;
  session_id: string | null;
  other_user: {
    id: string;
    full_name: string;
    email: string;
  };
  last_message: {
    content: string;
    created_at: string;
    sender_id: string | null;
  } | null;
  unread_count: number;
}

export function ConversationsList() {
  const { user } = useAuth();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const interval = setInterval(() => {
      setRefreshKey((k) => k + 1);
    }, 5000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiRequest('/conversations');
        if (!cancelled && res.ok) {
          const data = await res.json();
          setConversations(data.conversations || []);
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const unreadTotal = conversations.reduce((sum, c) => sum + c.unread_count, 0);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <button
            onClick={() => {
              window.location.href = '/';
            }}
            className="text-sm text-slate-500 hover:text-red-600"
          >
            ← Back to pool
          </button>
          <span className="font-bold text-brand-600 tracking-tight">StudyMate</span>
          <div className="text-sm text-slate-500">My conversations</div>
        </div>
      </header>

      <main className="flex-1 px-4 py-8 max-w-4xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <div>
            <h2 className="text-2xl font-bold text-slate-900 mb-1">Conversations</h2>
            {unreadTotal > 0 && (
              <span className="ml-3 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 text-xs font-bold">
                {unreadTotal} unread
              </span>
            )}
          </div>
          <button
            onClick={() => setRefreshKey((k) => k + 1)}
            className="px-4 py-2 rounded-lg bg-slate-200 text-slate-700 font-medium hover:bg-slate-300 transition"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="text-center py-20 text-slate-400">Loading conversations…</div>
        ) : conversations.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
              <span className="text-2xl">💬</span>
            </div>
            <h3 className="text-lg font-bold text-slate-900 mb-2">No conversations yet</h3>
            <p className="text-slate-500 mb-6">
              Match with a study partner and start chatting from your session screen.
            </p>
            <button
              onClick={() => {
                window.location.href = '/';
              }}
              className="bg-brand-600 text-white px-6 py-2 rounded-lg font-medium hover:bg-brand-700 transition"
            >
                            Back to pool
                          </button>
          </div>
        ) : (
          <div className="space-y-3">
            {conversations.map((c) => (
              <div
                key={c.id}
                onClick={() => {
                  if (c.session_id) {
                    window.location.href = `/session/${c.session_id}`;
                  }
                }}
                className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm cursor-pointer hover:bg-slate-50 transition group"
              >
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      {c.other_user.full_name}
                    </h3>
                    <p className="text-sm text-slate-500">
                      {c.other_user.email}
                    </p>
                  </div>
                  <div className="text-right">
                    {c.unread_count > 0 && (
                      <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-red-100 text-red-700 text-xs font-bold mb-2">
                        {c.unread_count} new
                      </span>
                    )}
                    <span className="text-xs text-slate-400">
                      {c.last_message ? new Date(c.last_message.created_at).toLocaleString() : 'No messages'}
                    </span>
                  </div>
                </div>
                {c.last_message && (
                  <p className="text-sm text-slate-600 truncate">
                    {c.last_message.sender_id === user?.id ? 'You: ' : ''}
                    {c.last_message.content}
                  </p>
                )}
                {!c.last_message && (
                  <p className="text-sm text-slate-400 italic">No messages yet</p>
                )}
                <div className="mt-4 flex items-center gap-2 text-xs text-slate-500">
                  <span>{c.connection_type === 'permanent' ? 'Permanent' : 'Temporary'}</span>
                  <span>•</span>
                  <span>{c.status}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
