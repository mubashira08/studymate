import { InstallBanner } from './components/InstallBanner';

export default function App() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <span className="font-bold text-brand-600 tracking-tight">StudyMate</span>
        </div>
      </header>
      <main className="max-w-6xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-semibold">StudyMate</h1>
        <p className="text-slate-500">College study-partner matching PWA</p>
      </main>
      <InstallBanner />
    </div>
  );
}
