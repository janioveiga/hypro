import React, { useEffect, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { CheckCircle2, Pause, Play, Timer, Trash2 } from 'lucide-react';
import { computeWorkoutElapsedMs, formatWorkoutClock } from '@/core/engine/metricsEngine';
import { useVisibleClock } from '@/components/useVisibleClock';
import { useReturnFocus } from '@/components/dialogFocus';
import { exitMenu } from '@/components/movement';
import { useBayGymStore } from '@/state/useBayGymStore';

export const WorkoutSessionBar: React.FC = () => {
  const {
    activeWorkoutSession,
    activePlan,
    toggleWorkoutPause,
    finishWorkoutSession,
    abandonWorkoutSession,
  } = useBayGymStore(
    useShallow((s) => ({
      activeWorkoutSession: s.activeWorkoutSession,
      activePlan: s.activePlan,
      toggleWorkoutPause: s.toggleWorkoutPause,
      finishWorkoutSession: s.finishWorkoutSession,
      abandonWorkoutSession: s.abandonWorkoutSession,
    }))
  );

  const isRunningSession = activeWorkoutSession?.status === 'in_progress';
  const isPaused = Boolean(isRunningSession && activeWorkoutSession?.paused_at);
  const originMs =
    isRunningSession && activeWorkoutSession
      ? Date.parse(activeWorkoutSession.started_at) + (activeWorkoutSession.accumulated_paused_ms ?? 0)
      : null;

  const nowMs = useVisibleClock(isRunningSession && !isPaused ? originMs : null, 1000);
  const [busyAction, setBusyAction] = useState<'pause' | 'finish' | 'abandon' | null>(null);
  const [barError, setBarError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const cancelBtnRef = useRef<HTMLButtonElement | null>(null);

  useReturnFocus(confirmOpen);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (confirmOpen) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          dialog.showModal();
        } else {
          dialog.setAttribute('open', 'true');
        }
      }
      cancelBtnRef.current?.focus({ preventScroll: true });
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [confirmOpen]);

  // Close confirmation dialog if session disappears externally
  useEffect(() => {
    if (!isRunningSession && confirmOpen) {
      setConfirmOpen(false);
    }
  }, [isRunningSession, confirmOpen]);

  if (!isRunningSession || !activeWorkoutSession) return null;

  const sessionMeta = activePlan?.mesociclo_ativo.metas_diarias_e_por_serie.sessoes_treino.find(
    (s) => s.sessao_id === activeWorkoutSession.sessao_id
  );
  const sessionTitle = sessionMeta?.nome.split('—').at(-1)?.trim() || 'Treino ativo';
  const elapsedMs = computeWorkoutElapsedMs(activeWorkoutSession, nowMs);
  const clockLabel = formatWorkoutClock(elapsedMs);

  const closeConfirm = () => {
    const dialog = dialogRef.current;
    if (!dialog?.animate) {
      setConfirmOpen(false);
      return;
    }
    const anim = exitMenu(dialog);
    anim.onfinish = () => setConfirmOpen(false);
  };

  const handleTogglePause = async () => {
    if (busyAction) return;
    setBusyAction('pause');
    setBarError(null);
    try {
      await toggleWorkoutPause();
    } catch {
      setBarError('Não foi possível alterar a pausa do treino.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleFinish = async () => {
    if (busyAction) return;
    setBusyAction('finish');
    setBarError(null);
    try {
      await finishWorkoutSession();
    } catch {
      setBarError('Não foi possível encerrar o treino.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleConfirmAbandon = async () => {
    if (busyAction) return;
    setBusyAction('abandon');
    setBarError(null);
    try {
      await abandonWorkoutSession();
      setConfirmOpen(false);
    } catch {
      setBarError('Não foi possível interromper o treino.');
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <>
      <section
        className="workout-session-bar bay-card-sm"
        aria-label="Cronômetro do treino"
        data-paused={isPaused ? 'true' : 'false'}
      >
        <div className="workout-session-bar-info">
          <span className="workout-session-bar-icon" aria-hidden="true">
            <Timer size={18} />
          </span>
          <div className="min-w-0">
            <span className="workout-session-bar-status">
              {isPaused ? 'Treino pausado' : 'Treino em andamento'} · {sessionTitle}
            </span>
            <strong className="workout-session-bar-clock font-mono-num" aria-live="off">
              {clockLabel}
            </strong>
          </div>
        </div>

        <div className="workout-session-bar-actions">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleTogglePause()}
            className={`bay-btn bay-btn-soft workout-bar-btn${isPaused ? ' workout-bar-btn-resume' : ''}`}
          >
            {isPaused ? (
              <>
                <Play size={14} fill="currentColor" aria-hidden="true" />
                Retomar
              </>
            ) : (
              <>
                <Pause size={14} aria-hidden="true" />
                Pausar
              </>
            )}
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleFinish()}
            className="bay-btn bay-btn-primary workout-bar-btn"
          >
            <CheckCircle2 size={14} aria-hidden="true" />
            Encerrar
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => {
              setBarError(null);
              setConfirmOpen(true);
            }}
            className="bay-btn bay-btn-soft workout-bar-btn workout-bar-btn-danger"
          >
            <Trash2 size={14} aria-hidden="true" />
            Interromper
          </button>
        </div>

        {barError && (
          <p role="alert" className="workout-session-bar-error text-xs">
            {barError}
          </p>
        )}
      </section>

      <dialog
        ref={dialogRef}
        aria-labelledby="interrupt-workout-title"
        onCancel={(e) => {
          e.preventDefault();
          closeConfirm();
        }}
        onClose={() => setConfirmOpen(false)}
        className="workout-confirm-dialog p-0"
      >
        {confirmOpen && (
          <div className="workout-confirm-body">
            <h2 id="interrupt-workout-title" className="workout-confirm-title">
              Interromper treino?
            </h2>
            <p className="workout-confirm-copy">
              Todos os dados registrados neste treino (exercícios, séries, tempos e alertas gerados
              apenas nesta sessão) serão perdidos permanentemente, e os pontos de experiência (XP)
              ganhos neste treino serão revertidos.
            </p>
            <p className="workout-confirm-note">
              Seus outros registros do dia (água, alimentação, sono e cardio) serão mantidos.
            </p>
            {barError && (
              <p role="alert" className="workout-session-bar-error text-xs">
                {barError}
              </p>
            )}
            <div className="workout-confirm-actions">
              <button
                ref={cancelBtnRef}
                type="button"
                disabled={busyAction === 'abandon'}
                onClick={closeConfirm}
                className="bay-btn bay-btn-soft w-full"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={busyAction === 'abandon'}
                onClick={() => void handleConfirmAbandon()}
                className="bay-btn workout-btn-danger w-full"
              >
                <Trash2 size={15} aria-hidden="true" />
                {busyAction === 'abandon' ? 'Interrompendo…' : 'Interromper e apagar'}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
};
