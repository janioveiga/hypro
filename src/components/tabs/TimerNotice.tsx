import { useState } from 'react';
import { useBayGymStore } from '@/state/useBayGymStore';

// A previous day's timer can survive a cold launch, but its historic runner
// cannot be opened from today's list. Never discard it without an explicit tap.
export function TimerNotice({
  message,
  clear,
}: {
  message: string;
  clear: () => void;
}) {
  const timer = useBayGymStore((s) => s.activeTimer);
  const unreachable = useBayGymStore((s) => {
    if (!timer || timer.kind === 'cardio') return false;
    const owner = s.exerciseExecutions.find((row) =>
      timer.ref_id.startsWith(row.id + ':'),
    );
    if (!owner || owner.encerramento || owner.concluido_direto) return true;
    return !s.workoutSessions.some(
      (session) =>
        session.id === owner.session_id &&
        session.date.slice(0, 10) === s.todayIso &&
        session.plan_version === s.activePlan?.versao &&
        session.status === 'in_progress',
    );
  });
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  async function dismiss() {
    const current = useBayGymStore.getState();
    if (current.activeTimer !== timer || busy) return;
    setBusy(true);
    try {
      await current.clearActiveTimer();
      clear();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  if (!unreachable)
    return (
      <p role="alert" className="text-sm">
        {message}
      </p>
    );
  return (
    <div className="space-y-2">
      <p role="alert" className="text-sm">
        {failed
          ? 'Não foi possível encerrar o cronômetro. Tente novamente.'
          : 'O cronômetro anterior não tem um exercício em andamento hoje. As séries salvas serão mantidas.'}
      </p>
      <button
        type="button"
        className="bay-btn bay-btn-soft w-full"
        disabled={busy}
        onClick={dismiss}
      >
        Encerrar cronômetro anterior
      </button>
    </div>
  );
}
