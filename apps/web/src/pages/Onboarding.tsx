import { useState, FormEvent } from 'react';
import { apiRequest } from '../services/api';

type Step = 'profile' | 'academic' | 'availability' | 'confirm';

const departments = [
  'Computer Science',
  'Electrical Engineering',
  'Mechanical Engineering',
  'Civil Engineering',
  'Mathematics',
  'Physics',
  'Chemistry',
  'Biology',
  'Economics',
  'Psychology',
  'English',
  'History',
];

const subjects = [
  'Algorithms',
  'Calculus',
  'Linear Algebra',
  'Physics I',
  'Organic Chemistry',
  'Data Structures',
  'Operating Systems',
  'Database Systems',
  'Machine Learning',
  'Statistics',
];

const timeSlots = [
  'Morning (8am–12pm)',
  'Afternoon (12pm–4pm)',
  'Evening (4pm–8pm)',
  'Night (8pm–12am)',
];

const studyStyles = ['in_person', 'online', 'both'];
const groupSizes = [1, 2, 3, 4];

export function Onboarding() {
  const [step, setStep] = useState<Step>('profile');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Form state
  const [fullName, setFullName] = useState('');
  const [department, setDepartment] = useState('');
  const [graduationYear, setGraduationYear] = useState('');
  const [gender, setGender] = useState('');
  const [bio, setBio] = useState('');
  const [subjectsNeedHelp, setSubjectsNeedHelp] = useState<string[]>([]);
  const [subjectsCanTeach, setSubjectsCanTeach] = useState<string[]>([]);
  const [preferredDepartments, setPreferredDepartments] = useState<string[]>([]);
  const [studyStyle, setStudyStyle] = useState('');
  const [groupSize, setGroupSize] = useState<number | null>(null);
  const [timeSlotsSel, setTimeSlotsSel] = useState<string[]>([]);

  const nextStep = () => {
    const order: Step[] = ['profile', 'academic', 'availability', 'confirm'];
    const idx = order.indexOf(step);
    if (idx < order.length - 1) setStep(order[idx + 1]);
  };

  const prevStep = () => {
    const order: Step[] = ['profile', 'academic', 'availability', 'confirm'];
    const idx = order.indexOf(step);
    if (idx > 0) setStep(order[idx - 1]);
  };

  const toggleItem = (arr: string[], item: string) => {
    if (arr.includes(item)) return arr.filter((x) => x !== item);
    return [...arr, item];
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await apiRequest('/auth/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullName || undefined,
          department: department || undefined,
          graduation_year: graduationYear ? Number(graduationYear) : undefined,
          gender: gender || undefined,
          bio: bio || undefined,
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        setError(data.error || 'Failed to save profile');
        setLoading(false);
        return;
      }

      const prefsRes = await apiRequest('/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          preferred_departments: preferredDepartments,
          subjects_need_help: subjectsNeedHelp,
          subjects_can_teach: subjectsCanTeach,
          study_style_pref: studyStyle ? [studyStyle] : [],
          group_size_pref: groupSize ? [groupSize] : [],
          time_slots: timeSlotsSel,
          gender_pref: gender || null,
        }),
      });

      if (!prefsRes.ok) {
        const data = await prefsRes.json();
        setError(data.error || 'Failed to save preferences');
        setLoading(false);
        return;
      }

      window.location.href = '/';
    } catch {
      setError('Something went wrong. Please try again.');
      setLoading(false);
    } finally {
      setLoading(false);
    }
  };

  const progress = ((['profile', 'academic', 'availability', 'confirm'].indexOf(step) + 1) / 4) * 100;

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <span className="font-bold text-brand-600 tracking-tight">StudyMate</span>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-4 py-8">
        {/* Progress */}
        <div className="mb-8">
          <div className="w-full bg-slate-200 rounded-full h-2">
            <div className="bg-brand-600 h-2 rounded-full" style={{ width: `${progress}%` }} />
          </div>
          <p className="text-sm text-slate-500 mt-2 text-center">
            Step {['profile', 'academic', 'availability', 'confirm'].indexOf(step) + 1} of 4
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 bg-white p-8 rounded-2xl shadow-sm">
          {step === 'profile' && (
            <>
              <h2 className="text-xl font-bold text-slate-900">Tell us about yourself</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Full name</label>
                  <input
                    type="text"
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Alex Rivera"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Department</label>
                  <select
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    required
                  >
                    <option value="">Select department</option>
                    {departments.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Graduation year</label>
                  <input
                    type="number"
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(e.target.value)}
                    placeholder="2026"
                    min="2020"
                    max="2035"
                    required
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Gender (optional)</label>
                  <select
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                  >
                    <option value="">Prefer not to say</option>
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="non_binary">Non-binary</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-1">Bio (optional)</label>
                  <textarea
                    className="w-full px-4 py-2 border border-slate-300 rounded-lg focus:ring-2 focus:ring-brand-500 outline-none"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    rows={3}
                    placeholder="Tell us about your study habits..."
                  />
                </div>
              </div>
            </>
          )}

          {step === 'academic' && (
            <>
              <h2 className="text-xl font-bold text-slate-900">Academic interests</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-2">Subjects you need help with</label>
                  <div className="flex flex-wrap gap-2">
                    {subjects.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() =>
                          setSubjectsNeedHelp(toggleItem(subjectsNeedHelp, s))
                        }
                        className={`px-4 py-2 rounded-lg border text-sm ${
                          subjectsNeedHelp.includes(s)
                            ? 'bg-brand-600 text-white border-brand-600'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-2">Subjects you can teach</label>
                  <div className="flex flex-wrap gap-2">
                    {subjects.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setSubjectsCanTeach(toggleItem(subjectsCanTeach, s))}
                        className={`px-4 py-2 rounded-lg border text-sm ${
                          subjectsCanTeach.includes(s)
                            ? 'bg-brand-600 text-white border-brand-600'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Preferred departments</label>
                  <div className="flex flex-wrap gap-2">
                    {departments.map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() =>
                          setPreferredDepartments(toggleItem(preferredDepartments, d))
                        }
                        className={`px-4 py-2 rounded-lg border text-sm ${
                          preferredDepartments.includes(d)
                            ? 'bg-brand-600 text-white border-brand-600'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {d}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 'availability' && (
            <>
              <h2 className="text-xl font-bold text-slate-900">Availability &amp; style</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Study style</label>
                  <div className="flex gap-2">
                    {studyStyles.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setStudyStyle(s)}
                        className={`px-4 py-2 rounded-lg border text-sm font-medium ${
                          studyStyle === s
                            ? 'bg-brand-600 text-white border-brand-600'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {s.replace('_', ' ')}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-2">Group size preference</label>
                  <div className="flex gap-2">
                    {groupSizes.map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setGroupSize(n)}
                        className={`px-4 py-2 rounded-lg border text-sm font-medium ${
                          groupSize === n
                            ? 'bg-brand-600 text-white border-brand-600'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {n === 1 ? 'Solo' : n + ' people'}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-slate-700 mb-2">Preferred time slots</label>
                  <div className="flex flex-wrap gap-2">
                    {timeSlots.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setTimeSlotsSel(toggleItem(timeSlotsSel, t))}
                        className={`px-4 py-2 rounded-lg border text-sm ${
                          timeSlotsSel.includes(t)
                            ? 'bg-brand-600 text-white border-brand-600'
                            : 'bg-white text-slate-700 border-slate-300'
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}

          {step === 'confirm' && (
            <>
              <h2 className="text-xl font-bold text-slate-900">Review &amp; confirm</h2>
              <div className="space-y-3 text-sm text-slate-600">
                <p><span className="font-semibold">Name:</span> {fullName}</p>
                <p><span className="font-semibold">Department:</span> {department}</p>
                <p><span className="font-semibold">Graduation:</span> {graduationYear}</p>
                <p><span className="font-semibold">Study style:</span> {studyStyle}</p>
                <p><span className="font-semibold">Group size:</span> {groupSize || 'Not set'}</p>
                <p><span className="font-semibold">Need help:</span> {subjectsNeedHelp.join(', ') || 'None'}</p>
                <p><span className="font-semibold">Can teach:</span> {subjectsCanTeach.join(', ') || 'None'}</p>
              </div>
            </>
          )}

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex justify-between pt-6 border-t border-slate-200">
            {step !== 'profile' && (
              <button
                type="button"
                onClick={prevStep}
                className="px-6 py-2 text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Back
              </button>
            )}
            {step !== 'confirm' ? (
              <button
                type="button"
                onClick={nextStep}
                className="px-6 py-2 bg-brand-600 text-white font-semibold rounded-lg hover:bg-brand-700"
              >
                Next
              </button>
            ) : (
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-2 bg-brand-600 text-white font-semibold rounded-lg disabled:opacity-50"
              >
                {loading ? 'Saving…' : 'Finish onboarding'}
              </button>
            )}
          </div>
        </form>
      </main>
    </div>
  );
}
