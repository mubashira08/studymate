import { useState, useEffect, useRef } from 'react';
import { apiRequest } from '../services/api';

const POMODORO_FOCUS_MIN = 25;
const POMODORO_BREAK_MIN = 5;

interface SessionScreenProps {
  sessionId: string;
}

export function SessionScreen({ sessionId }: SessionScreenProps) {
  const [timer, setTimer] = useState(0); // seconds remaining
  const [isRunning, setIsRunning] = useState(false);
  const [mode, setMode] = useState<'focus' | 'break'>('focus');
  const [focusMin, setFocusMin] = useState(POMODORO_FOCUS_MIN);
  const [breakMin, setBreakMin] = useState(POMODORO_BREAK_MIN);
  const [startedBlock, setStartedBlock] = useState<string | null>(null);
  const [exitConfirm, setExitConfirm] = useState(false);

  const timerRef = useRef<number | null>(null);

  // Initialize timer from mode
  useEffect(() => {
    setTimer(mode === 'focus' ? focusMin * 60 : breakMin * 60);
  }, [mode, focusMin, breakMin]);

  // Tick timer
  useEffect(() => {
    if (!isRunning || timer <= 0) return;
    timerRef.current = window.setInterval(() => {
      setTimer((t) => {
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
  }, [isRunning, timer]);

  const startFocusBlock = async () => {
    if (startedBlock) return; // already started
    try {
      const res = await apiRequest('/focus-timers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'focus',
          session_id: sessionId,
          duration_min: focusMin,
          action: 'start',
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        alert(data.error || 'Failed to start focus block');
        return;
      }
      const data = await res.json();
      setStartedBlock(data.focus_timer.id);
    } catch {
      alert('Something went wrong starting focus block.');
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
    } catch {
      alert('Something went wrong ending focus block.');
    }
  };

  const toggleTimer = () => {
    if (!startedBlock) {
      startFocusBlock();
    }
    setIsRunning(!isRunning);
  };

  const resetTimer = () => {
    setIsRunning(false);
    setTimer(mode === 'focus' ? focusMin * 60 : breakMin * 60);
  };

  const switchMode = (newMode: 'focus' | 'break') => {
    setIsRunning(false);
    setMode(newMode);
    setTimer(newMode === 'focus' ? focusMin * 60 : breakMin * 60);
  };

  const minutes = Math.floor(timer / 60);
  const seconds = timer % 60;
  const timeString = `${minutes}:${seconds.toString().padStart(2, '0')}`;
  const progress = mode === 'focus'
    ? ((focusMin * 60 - timer) / (focusMin * 60)) * 100
    : ((breakMin * 60 - timer) / (breakMin * 60)) * 100;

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

      <main className="flex-1 flex flex-col items-center justify-center p-4">
        {/* Timer card */}
        <div className="w-full max-w-md bg-white rounded-3xl p-8 shadow-xl border border-slate-200">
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

          <div className="flex gap-3">
            <button
              onClick={toggleTimer}
              disabled={!startedBlock}
              className={`flex-1 py-4 rounded-xl font-bold transition ${
                isRunning
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-brand-600 text-white hover:bg-brand-700 disabled:opacity-50'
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
              {mode === 'focus' ? `${focusMin} min` : `${breakMin} min`} Pomodoro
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

        {/* Mode settings */}
        <div className="mt-6 grid grid-cols-2 gap-4 w-full max-w-md">
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <label className="block text-xs font-semibold text-slate-500 mb-2">Focus (min)</label>
            <input
              type="number"
              className="w-full text-center text-sm border border-slate-300 rounded-lg px-2 py-1 focus:ring-2 focus:ring-brand-500 outline-none"
              value={focusMin}
              onChange={(e) => setFocusMin(Number(e.target.value) || 25)}
              min="1"
            />
          </div>
          <div className="bg-white p-4 rounded-xl border border-slate-200">
            <label className="block text-xs font-semibold text-slate-500 mb-2">Break (min)</label>
            <input
              type="number"
              className="w-full text-center text-sm border border-slate-300 rounded-lg px-2 py-1 focus:ring-2 focus:ring-brand-500 outline-none"
              value={breakMin}
              onChange={(e) => setBreakMin(Number(e.target.value) || 5)}
              min="1"
            />
          </div>
        </div>

        <p className="mt-4 text-xs text-slate-400 text-center max-w-md">
          Focus blocks only count toward your accountability score when completed in full.
          Exiting early counts as 0.
        </p>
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
                onClick={() => {
                  if (startedBlock) {
                    endFocusBlock();
                  }
                  setExitConfirm(false);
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
