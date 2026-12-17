import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../auth/AuthContext';
import { apiRequest } from '../services/api';

const POMODORO_FOCUS_MIN = 25;
const POMODORO_BREAK_MIN = 5;

interface Message {
  id: string;
  sender_id: string;
  sender_name: string;
  message_type: string;
  content: string;
  created_at: string;
}


export function SessionScreen({ sessionId }: SessionScreenProps) {
  const { user } = useAuth();
  const [startedBlock, setStartedBlock] = useState<string | null>(null);
  const [exitConfirm, setExitConfirm] = useState(false);

  // Chat state
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [chatLoading, setChatLoading] = useState(true);

  // Score state

  // Score state
  const [myScore, setMyScore] = useState<{
    score: number;
    reliability: number;
    focus_ratio: number;
  } | null>(null);

  // Server-synced timer state
  const [timerSeconds, setTimerSeconds] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const [mode, setMode] = useState<'focus' | 'break'>('focus');
  const [pomodoroEnabled, setPomodoroEnabled] = useState(false);
  const [pomodoroTotalSets, setPomodoroTotalSets] = useState(4);
  const [pomodoroSetsCompleted, setPomodoroSetsCompleted] = useState(0);

  // UI popups
  const [breakPopup, setBreakPopup] = useState(false);
  const [focusCountdown, setFocusCountdown] = useState(0); // 0 = off, 3/2/1 = counting

  const timerRef = useRef<number | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const sessionPollRef = useRef<number | null>(null);
  const focusCountdownRef = useRef<number | null>(null);
  const breakTransitionRef = useRef<boolean>(false);

  // Fetch session (includes timer state + participants)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiRequest(`/sessions/${sessionId}`);
        const data = await res.json();
        if (!cancelled && data.session) {
          const s = data.session;
          setTimerSeconds(s.pomodoro_remaining_seconds ?? 0);
          setIsRunning(!!s.pomodoro_is_running);
          setMode(s.pomodoro_mode === 'break' ? 'break' : 'focus');
          setPomodoroEnabled(!!s.pomodoro_enabled);
          setPomodoroTotalSets(s.pomodoro_total_sets ?? 4);
          setPomodoroSetsCompleted(s.pomodoro_sets_completed ?? 0);
          setConversationId(
            (data.conversations as Array<{ id: string; session_id: string }> | undefined)
              ?.find((c) => c.session_id === sessionId)
              ?.id ?? null
          );
          await fetchMessages();
        }
      } catch {
        // ignore — session may not exist yet
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  // Join the session on mount
  useEffect(() => {
    apiRequest(`/sessions/${sessionId}/join`, { method: 'POST' }).catch(() => {
      // ignore
    });
  }, [sessionId]);

  // Poll session for timer state every 3s (syncs across both participants)
  useEffect(() => {
    sessionPollRef.current = window.setInterval(async () => {
      try {
        const res = await apiRequest(`/sessions/${sessionId}`);
        const data = await res.json();
        if (data.session) {
          const s = data.session;
          const running = !!s.pomodoro_is_running;
          const m = s.pomodoro_mode === 'break' ? 'break' : 'focus';
          const secs = s.pomodoro_remaining_seconds ?? 0;

          setIsRunning(running);
          setMode(m);
          setTimerSeconds(secs);
          setPomodoroEnabled(!!s.pomodoro_enabled);
          setPomodoroTotalSets(s.pomodoro_total_sets ?? 4);
          setPomodoroSetsCompleted(s.pomodoro_sets_completed ?? 0);
        }
      } catch {
        // ignore
      }
    }, 3000);
    return () => {
      if (sessionPollRef.current) clearInterval(sessionPollRef.current);
    };
  }, [sessionId]);

  // Local countdown tick (driven by server is_running state)
  useEffect(() => {
    if (!isRunning || timerSeconds <= 0) return;
    timerRef.current = window.setInterval(() => {
      setTimerSeconds((t) => {
        if (t <= 1) {
          setIsRunning(false);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isRunning, timerSeconds]);

  // Auto-transition: when timer hits 0, handle pomodoro cycle
  useEffect(() => {
    if (isRunning || timerSeconds !== 0) return;
    if (breakTransitionRef.current) return; // already transitioning

    if (mode === 'focus' && pomodoroEnabled && pomodoroSetsCompleted < pomodoroTotalSets) {
      // Focus done → start break
      breakTransitionRef.current = true;
      setIsRunning(false);
      setBreakPopup(true);
      updateTimer({
        remaining_seconds: POMODORO_BREAK_MIN * 60,
        is_running: false,
        mode: 'break',
      });
      setMode('break');
      setTimerSeconds(POMODORO_BREAK_MIN * 60);
    } else if (mode === 'focus' && pomodoroEnabled && pomodoroSetsCompleted >= pomodoroTotalSets) {
      // All sets completed
      setIsRunning(false);
      setTimerSeconds(0);
      updateTimer({ is_running: false, remaining_seconds: 0 });
    } else if (mode === 'break' && pomodoroEnabled) {
      // Break done → increment sets, start focus countdown
      setPomodoroSetsCompleted((p) => p + 1);
      updateTimer({
        remaining_seconds: POMODORO_FOCUS_MIN * 60,
        is_running: false,
        mode: 'focus',
      });
      setMode('focus');
      setTimerSeconds(POMODORO_FOCUS_MIN * 60);
      setFocusCountdown(3);
      startFocusCountdown();
    } else if (!pomodoroEnabled) {
      // Pomodoro off — just stop at 0
      setIsRunning(false);
    }
  }, [timerSeconds, isRunning, mode, pomodoroEnabled, pomodoroSetsCompleted, pomodoroTotalSets]);

  const startFocusCountdown = () => {
    if (focusCountdownRef.current) clearInterval(focusCountdownRef.current);
    focusCountdownRef.current = window.setInterval(() => {
      setFocusCountdown((c) => {
        if (c <= 1) {
          clearInterval(focusCountdownRef.current!);
          focusCountdownRef.current = null;
          setFocusCountdown(0);
          setIsRunning(true);
          updateTimer({ is_running: true });
          return 0;
        }
        return c - 1;
      });
    }, 1000);
  };

  // Persist timer state to server whenever it changes locally
  useEffect(() => {
    const debounce = setTimeout(() => {
      apiRequest(`/sessions/${sessionId}/timer`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          remaining_seconds: timerSeconds,
          is_running: isRunning,
          mode,
          pomodoro_enabled: pomodoroEnabled,
          pomodoro_total_sets: pomodoroTotalSets,
          pomodoro_sets_completed: pomodoroSetsCompleted,
        }),
      }).catch(() => {
        // ignore
      });
    }, 800);
    return () => clearTimeout(debounce);
  }, [sessionId, timerSeconds, isRunning, mode, pomodoroEnabled, pomodoroTotalSets, pomodoroSetsCompleted]);

  // Find conversation for this session
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await apiRequest('/conversations');
        const data = await res.json();
        const conv = (data.conversations || []).find(
          (c: { session_id: string | null }) => c.session_id === sessionId
        );
        if (!cancelled && conv) {
          setConversationId(conv.id);
          await fetchMessages();
        }
      } catch {
        // ignore — conversation may not exist yet
      } finally {
        if (!cancelled) setChatLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  // Poll for new messages every 5s
  useEffect(() => {
    if (!conversationId) return;
    const interval = setInterval(() => {
      fetchMessages();
    }, 5000);
    return () => clearInterval(interval);
  }, [conversationId]);

  const fetchMessages = async () => {
    if (!conversationId) return;
    try {
      const res = await apiRequest(`/conversations/${conversationId}/messages`);
      const data = await res.json();
      setMessages((data.messages || []).slice().reverse());
      scrollToBottom();
    } catch {
      // ignore
    }
  };

  const sendMessage = async () => {
    const content = inputValue.trim();
    if (!content || !conversationId) return;
    setInputValue('');
    try {
      const res = await apiRequest(`/conversations/${conversationId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ content }),
      });
      if (!res.ok) {
        const data = await res.json();
        alert(data.error || 'Failed to send message');
        return;
      }
      await fetchMessages();
    } catch {
      alert('Something went wrong sending the message.');
    }
  };

  const scrollToBottom = () => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  };

  const updateTimer = (updates: {
    remaining_seconds?: number;
    is_running?: boolean;
    mode?: 'focus' | 'break';
    pomodoro_enabled?: boolean;
    pomodoro_total_sets?: number;
    pomodoro_sets_completed?: number;
  }) => {
    apiRequest(`/sessions/${sessionId}/timer`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(updates),
    }).catch(() => {
      // ignore
    });
  };

  const startFocusBlock = async (): Promise<boolean> => {
    if (startedBlock) return true; // already started
    try {
      const res = await apiRequest('/focus-timers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'focus',
          session_id: sessionId,
          duration_min: POMODORO_FOCUS_MIN,
          action: 'start',
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        alert(data.error || 'Failed to start focus block');
        return false;
      }
      const data = await res.json();
      setStartedBlock(data.focus_timer.id);
      return true;
    } catch {
      alert('Something went wrong starting focus block.');
      return false;
    }
  };

  const endFocusBlock = async () => {
    if (!startedBlock) return;
    try {
      const res = await apiRequest('/focus-timers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ focus_timer_id: startedBlock, action: 'end' }),
      });
      if (!res.ok) {
        const data = await res.json();
        alert(data.error || 'Failed to end focus block');
        return;
      }
      const data = await res.json();
      if (data.focus_timer.completed) {
        alert('Focus block completed! Great job.');
      } else {
        alert('Focus block ended early. It won’t count toward your score.');
      }
      setStartedBlock(null);
      updateTimer({ is_running: false });
      setIsRunning(false);
    } catch {
      alert('Something went wrong ending focus block.');
    }
  };

  const toggleTimer = async () => {
    if (!startedBlock) {
      const started = await startFocusBlock();
      if (!started) return;
    }
    const nextRunning = !isRunning;
    setIsRunning(nextRunning);
    updateTimer({ is_running: nextRunning });
  };

  const resetTimer = () => {
    setIsRunning(false);
    const secs = mode === 'focus' ? POMODORO_FOCUS_MIN * 60 : POMODORO_BREAK_MIN * 60;
    setTimerSeconds(secs);
    updateTimer({ is_running: false, remaining_seconds: secs });
  };

  const switchMode = (newMode: 'focus' | 'break') => {
    setIsRunning(false);
    setMode(newMode);
    const secs = newMode === 'focus' ? POMODORO_FOCUS_MIN * 60 : POMODORO_BREAK_MIN * 60;
    setTimerSeconds(secs);
    updateTimer({ is_running: false, mode: newMode, remaining_seconds: secs });
  };

  const handlePomodoroToggle = (checked: boolean) => {
    setPomodoroEnabled(checked);
    updateTimer({ pomodoro_enabled: checked });
    if (!checked) {
      setPomodoroSetsCompleted(0);
      updateTimer({ pomodoro_sets_completed: 0 });
    }
  };

  const handleTotalSetsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (Number.isNaN(val) || val < 1) return;
    setPomodoroTotalSets(val);
    updateTimer({ pomodoro_total_sets: val });
  };

  const handleManualMinutes = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    if (Number.isNaN(val) || val < 1) return;
    setIsRunning(false);
    setTimerSeconds(val * 60);
    updateTimer({ is_running: false, remaining_seconds: val * 60 });
  };

  const startBreak = () => {
    setBreakPopup(false);
    setIsRunning(true);
    updateTimer({ is_running: true });
    breakTransitionRef.current = false;
  };

  const dismissBreak = () => {
    setBreakPopup(false);
    breakTransitionRef.current = false;
  };

  const minutes = Math.floor(timerSeconds / 60);
  const seconds = timerSeconds % 60;
  const timeString = `${minutes}:${seconds.toString().padStart(2, '0')}`;
  const progress = mode === 'focus'
    ? ((POMODORO_FOCUS_MIN * 60 - timerSeconds) / (POMODORO_FOCUS_MIN * 60)) * 100
    : ((POMODORO_BREAK_MIN * 60 - timerSeconds) / (POMODORO_BREAK_MIN * 60)) * 100;
  const isOwn = (senderId: string) => senderId === user?.id;

  // Score card fetch (inline effect)
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const sres = await apiRequest('/score/me');
        if (!cancelled && sres.ok) {
          const sdata = await sres.json();
          setMyScore({
            score: sdata.score,
            reliability: sdata.reliability,
            focus_ratio: Number(sdata.focus_ratio),
          });
        }
      } catch {
        // ignore — score may not exist yet
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);


  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <button
            onClick={() => setExitConfirm(true)}
            className="text-sm text-slate-500 hover:text-red-600"
          >
            End session
          </button>
          <span className="font-bold text-brand-600 tracking-tight">StudyMate</span>
          <div className="text-sm text-slate-500">Session {sessionId.slice(0, 8)}</div>
        </div>
      </header>

      <main className="flex-1 px-4 py-4">
        {/* Score card */}
        {myScore && (
          <div className="max-w-md mx-auto mb-6">
            <div
              className={`bg-white rounded-2xl p-4 shadow-sm border border-slate-200 flex items-center justify-between ${
                myScore.score >= 80
                  ? 'bg-green-50 border-green-200'
                  : myScore.score >= 60
                    ? 'bg-amber-50 border-amber-200'
                    : 'bg-red-50 border-red-200'
              }`}
            >
              <div>
                <p className="text-xs text-slate-500 uppercase tracking-wider mb-1">
                  Your accountability score
                </p>
                <p className="text-2xl font-bold text-slate-900">
                  {myScore.score}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-slate-400 mb-1">
                  Reliability {myScore.reliability}
                </p>
                <p className="text-xs text-slate-400">
                  Focus {Math.round(myScore.focus_ratio * 100)}%
                </p>
              </div>
            </div>
          </div>
        )}
        {/* Timer card */}
        <div className="max-w-md mx-auto mb-6">
          <div className="bg-white rounded-3xl p-8 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-semibold text-slate-600 uppercase tracking-wider">
                {mode === 'focus' ? 'Focus time' : 'Break time'}
              </span>
              <button
                onClick={() => switchMode(mode === 'focus' ? 'break' : 'focus')}
                className="text-xs text-brand-600 hover:underline"
              >
                Switch to {mode === 'focus' ? 'break' : 'focus'}
              </button>
            </div>

            <div className="relative h-32 w-32 mx-auto mb-6">
              <svg className="w-full h-full transform -rotate-90">
                <circle
                  cx="70"
                  cy="70"
                  r="60"
                  stroke="e5e7eb"
                  strokeWidth="12"
                  fill="none"
                />
                <circle
                  cx="70"
                  cy="70"
                  r="60"
                  stroke={mode === 'focus' ? '#3b82f6' : '#10b981'}
                  strokeWidth="12"
                  strokeDasharray="377"
                  strokeDashoffset={`${377 * (1 - progress / 100)}`}
                  strokeLinecap="round"
                  fill="none"
                  className="transition-all duration-1000 ease-linear"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-5xl font-mono font-bold text-slate-800">
                  {timeString}
                </span>
                <span className="text-xs text-slate-500 mt-1 uppercase">
                  {isRunning ? 'Running' : 'Paused'}
                </span>
              </div>
            </div>

            {/* Pomodoro settings */}
            <div className="mb-6 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <div className="flex items-center justify-between mb-3">
                <span className="text-sm font-semibold text-slate-600">Pomodoro mode</span>
                <button
                  onClick={() => handlePomodoroToggle(!pomodoroEnabled)}
                  className={`px-3 py-1 rounded-full text-sm font-medium transition ${
                    pomodoroEnabled
                      ? 'bg-brand-600 text-white'
                      : 'bg-white text-slate-600 border border-slate-300'
                  }`}
                >
                  {pomodoroEnabled ? 'On' : 'Off'}
                </button>
              </div>
              {pomodoroEnabled && (
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500">Sets:</span>
                  <input
                    type="number"
                    value={pomodoroTotalSets}
                    onChange={handleTotalSetsChange}
                    min="1"
                    max="20"
                    className="w-16 px-2 py-1 text-center text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                  />
                  <span className="text-xs text-slate-500">
                    Completed: {pomodoroSetsCompleted}/{pomodoroTotalSets}
                  </span>
                </div>
              )}
            </div>

            {/* Manual timer input */}
            <div className="mb-6">
              <label className="block text-xs font-semibold text-slate-500 mb-2">
                Set timer (minutes)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  value={minutes}
                  onChange={handleManualMinutes}
                  min="1"
                  className="w-20 px-3 py-2 text-center text-sm font-mono border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                />
                <span className="text-xs text-slate-400">min</span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={toggleTimer}
                className={`flex-1 py-4 rounded-xl font-bold transition ${
                  isRunning
                    ? 'bg-red-600 text-white hover:bg-red-700'
                    : 'bg-brand-600 text-white hover:bg-brand-700'
                }`}
              >
                {isRunning ? 'Pause' : startedBlock ? 'Resume' : 'Start focus'}
              </button>
              <button
                onClick={resetTimer}
                className="px-4 py-4 rounded-xl text-slate-600 hover:bg-slate-100"
              >
                Reset
              </button>
            </div>

            <div className="mt-6 flex items-center justify-between">
              <div className="text-sm text-slate-500">
                {mode === 'focus' ? `${POMODORO_FOCUS_MIN} min` : `${POMODORO_BREAK_MIN} min`} Pomodoro
              </div>
              <span
                className={`text-xs font-bold px-2 py-1 rounded ${
                  startedBlock ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {startedBlock ? 'Block active' : 'No block started'}
              </span>
            </div>
          </div>
        </div>

        {/* Break popup */}
        {breakPopup && (
          <div className="fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl p-8 shadow-2xl max-w-md text-center border border-brand-200">
              <div className="w-16 h-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl">☕</span>
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">
                Break time! Great job 🎉
              </h3>
              <p className="text-slate-600 mb-6">
                You crushed your focus block. Take a well-deserved rest — stretch,
                hydrate, or just breathe. We’ll be here when you’re ready.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={startBreak}
                  className="flex-1 py-3 rounded-xl bg-brand-600 text-white font-semibold hover:bg-brand-700 transition"
                >
                  Start break
                </button>
                <button
                  onClick={dismissBreak}
                  className="flex-1 py-3 rounded-xl bg-slate-100 text-slate-600 font-semibold hover:bg-slate-200 transition"
                >
                  Not yet
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Focus countdown popup */}
        {focusCountdown > 0 && (
          <div className="fixed inset-0 bg-slate-900/70 z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl p-8 shadow-2xl max-w-md text-center border border-amber-200">
              <div className="w-16 h-16 rounded-full bg-amber-100 flex items-center justify-center mx-auto mb-4">
                <span className="text-2xl">⏳</span>
              </div>
              <h3 className="text-xl font-bold text-slate-900 mb-2">
                Session starting in{' '}
                <span className="text-brand-600 font-mono text-2xl">
                  {focusCountdown}
                </span>
              </h3>
              <p className="text-slate-600 mb-6">
                Get ready — your next focus block is about to begin.
              </p>
            </div>
          </div>
        )}

        {/* Chat */}
        <div className="max-w-3xl mx-auto">
          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden flex flex-col h-[300px]">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900">Chat</h3>
              {chatLoading ? (
                <span className="text-xs text-slate-400">Loading…</span>
              ) : null}
            </div>
            <div
              ref={chatScrollRef}
              className="flex-1 overflow-y-auto p-4 space-y-3"
            >
              {messages.length === 0 && !chatLoading && (
                <div className="text-center text-slate-400 text-sm py-4">
                  No messages yet. Start the conversation!
                </div>
              )}
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${isOwn(m.sender_id) ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[80%] px-4 py-2 rounded-2xl ${
                      isOwn(m.sender_id)
                        ? 'bg-brand-600 text-white rounded-tr-none'
                        : 'bg-slate-100 text-slate-900 rounded-tl-none'
                    }`}
                  >
                    {!isOwn(m.sender_id) && (
                      <span className="inline-block px-2 py-0.5 rounded-full bg-brand-100 text-brand-700 text-[10px] font-bold mb-1">
                        {m.sender_name}
                      </span>
                    )}
                    <p className="text-sm">{m.content}</p>
                    <span className="text-[10px] opacity-60 block mt-1 text-right">
                      {new Date(m.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <div className="px-4 py-2 border-t border-slate-200 bg-slate-50 flex gap-2">
              <input
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && sendMessage()}
                placeholder="Type a message…"
                className="flex-1 px-4 py-2 rounded-xl border border-slate-300 focus:ring-2 focus:ring-brand-500 outline-none text-sm"
                disabled={!conversationId}
              />
              <button
                onClick={sendMessage}
                disabled={!inputValue.trim() || !conversationId}
                className="px-4 py-2 rounded-xl bg-brand-600 text-white font-semibold hover:bg-brand-700 disabled:opacity-50"
              >
                Send
              </button>
            </div>
          </div>
        </div>
      </main>

      {/* Exit confirmation modal */}
      {exitConfirm && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl p-6 max-w-md shadow-xl">
            <h3 className="text-lg font-bold text-slate-900 mb-2">End session?</h3>
            <p className="text-slate-500 mb-6">
              Your focus block won’t count if you leave before it completes. Are you sure?
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setExitConfirm(false)}
                className="flex-1 py-2 rounded-lg text-slate-600 hover:bg-slate-100"
              >
                Keep going
              </button>
              <button
                onClick={async () => {
                  if (startedBlock) {
                    await endFocusBlock();
                  }
                  try {
                    await apiRequest(`/sessions/${sessionId}/complete`, {
                      method: 'POST',
                    });
                  } catch {
                    // ignore — session may already be completed
                  }
                  setExitConfirm(false);
                  window.location.href = '/';
                }}
                className="flex-1 py-2 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700"
              >
                End session
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface SessionScreenProps {
  sessionId: string;
}
