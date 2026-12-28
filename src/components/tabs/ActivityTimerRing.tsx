
export function ActivityTimerRing({ label, time, progress, caption }: { label: string; time: string; progress: number; caption: string }) {
  const value = Math.min(1, Math.max(0, progress));
  return <div className="flex flex-col items-center gap-2 py-3 text-center">
    <p className="text-sm font-semibold text-slate-700">{label}</p>
    <div className="activity-clock relative h-40 w-40">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r="52" fill="none" stroke="#e7edfa" strokeWidth="7" />
        <circle cx="60" cy="60" r="52" fill="none" stroke="var(--brand, #315df5)" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${value * 327} 327`} style={{ transition: 'stroke-dasharray var(--motion, 360ms) ease' }} />
      </svg>
      <span className="absolute inset-0 flex items-center justify-center font-mono-num text-3xl font-bold text-slate-900">{time}</span>
    </div>
    <p className="text-xs text-slate-600">{caption}</p>
  </div>;
}
