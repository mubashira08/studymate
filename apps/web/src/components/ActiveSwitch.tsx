import { useState } from 'react';
import { apiRequest } from '../services/api';

interface ActiveSwitchProps {
  isActive: boolean;
  onToggle: (active: boolean) => void;
}

export function ActiveSwitch({ isActive, onToggle }: ActiveSwitchProps) {
  const [toggling, setToggling] = useState(false);

  const handleToggle = async () => {
    setToggling(true);
    try {
      const res = await apiRequest('/users/me/active', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_active: !isActive }),
      });
      if (!res.ok) {
        const data = await res.json();
        alert(data.error || 'Failed to update availability');
        return;
      }
      onToggle(!isActive);
    } catch {
      alert('Something went wrong. Please try again.');
    } finally {
      setToggling(false);
    }
  };

  return (
    <div className="flex items-center gap-3">
      <span className="text-sm font-medium text-slate-700">
        Up for a study sesh
      </span>
      <button
        onClick={handleToggle}
        disabled={toggling}
        className={`relative inline-block w-12 h-7 rounded-full ${
          isActive ? 'bg-brand-600' : 'bg-slate-200'
        } transition-colors duration-200`}
      >
        <span
          className={`block w-5 h-5 rounded-full bg-white shadow-md transition-transform duration-200 ${
            isActive ? 'translate-x-5' : 'translate-x-1'
          }`}
        />
      </button>
      <span className="text-sm font-semibold">
        {isActive ? 'Available' : 'Idle'}
      </span>
    </div>
  );
}
