import React, { useId, useMemo, useRef, useState } from 'react';
import { Camera, Columns2, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { useModalDialog } from '@/components/useModalDialog';
import { compressImageToJpegBase64 } from '@/core/ai/macroVisionService';
import type {
  DailyCheckinLog,
  ProgressPhotoAngle,
  ProgressPhotoRecord,
} from '@/core/types/logs';

interface BodyPhotoCarouselProps {
  todayIso: string;
  photos: readonly ProgressPhotoRecord[];
  checkins: readonly DailyCheckinLog[];
  initialWeight: number | null;
  onAddPhoto: (input: {
    date: string;
    imageBase64: string;
    mimeType: string;
    angle: ProgressPhotoAngle;
    note?: string | null;
  }) => Promise<ProgressPhotoRecord>;
  onDeletePhoto: (id: string) => Promise<void>;
}

const ANGLE_LABELS: Record<ProgressPhotoAngle, string> = {
  frente: 'Frente',
  lado: 'Lado',
  costas: 'Costas',
  outro: 'Outro',
};

const dateShort = new Intl.DateTimeFormat('pt-BR', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
});

const kgFormat = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

function photoSrc(photo: ProgressPhotoRecord): string {
  if (photo.image_base64.startsWith('data:')) return photo.image_base64;
  return `data:${photo.mime_type || 'image/jpeg'};base64,${photo.image_base64}`;
}

export const BodyPhotoCarousel: React.FC<BodyPhotoCarouselProps> = ({
  todayIso,
  photos,
  checkins,
  initialWeight,
  onAddPhoto,
  onDeletePhoto,
}) => {
  const addDialogRef = useRef<HTMLDialogElement>(null);
  const viewDialogRef = useRef<HTMLDialogElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const addTitleId = useId();
  const viewTitleId = useId();

  // Group photos chronologically by date
  const groups = useMemo(() => {
    const map = new Map<string, ProgressPhotoRecord[]>();
    for (const p of photos) {
      const day = p.date.slice(0, 10);
      const list = map.get(day);
      if (list) list.push(p);
      else map.set(day, [p]);
    }
    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, items]) => ({ date, items }));
  }, [photos]);

  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const activeGroup = useMemo(() => {
    if (groups.length === 0) return null;
    if (selectedDate) {
      const match = groups.find((g) => g.date === selectedDate);
      if (match) return match;
    }
    return groups[groups.length - 1];
  }, [groups, selectedDate]);

  // Lookup weight on or before a date (strictly optional)
  const weightForDate = useMemo(() => {
    const sorted = [...checkins]
      .filter((c) => c.peso_jejum_kg !== null && c.peso_jejum_kg > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    return (targetDate: string): number | null => {
      let w = initialWeight;
      for (const row of sorted) {
        if (row.date.slice(0, 10) <= targetDate) w = row.peso_jejum_kg;
        else break;
      }
      return w && w > 0 ? w : null;
    };
  }, [checkins, initialWeight]);

  // Add photo modal state
  const [addOpen, setAddOpen] = useState(false);
  const [photoDate, setPhotoDate] = useState(todayIso);
  const [angle, setAngle] = useState<ProgressPhotoAngle>('frente');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Viewer & Before/After compare modal state
  const [viewerOpen, setViewerOpen] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [compareBeforeId, setCompareBeforeId] = useState<string>('');
  const [compareAfterId, setCompareAfterId] = useState<string>('');

  useModalDialog(addDialogRef, addOpen, { animated: true });
  useModalDialog(viewDialogRef, viewerOpen, { animated: true });

  async function handleFileSelected(file: File | null | undefined) {
    if (!file || busy) return;
    setError('');
    setBusy(true);
    try {
      const compressed = await compressImageToJpegBase64(file, 1080, 0.78);
      const saved = await onAddPhoto({
        date: photoDate || todayIso,
        imageBase64: compressed.base64,
        mimeType: compressed.mimeType,
        angle,
        note,
      });
      setSelectedDate(saved.date.slice(0, 10));
      setNote('');
      setAddOpen(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível processar a imagem localmente.'
      );
    } finally {
      setBusy(false);
      if (galleryInputRef.current) galleryInputRef.current.value = '';
      if (cameraInputRef.current) cameraInputRef.current.value = '';
    }
  }

  function openViewerForGroup(date: string) {
    setSelectedDate(date);
    setCompareMode(false);
    if (photos.length >= 2) {
      setCompareBeforeId(photos[0].id);
      setCompareAfterId(photos[photos.length - 1].id);
    }
    setViewerOpen(true);
  }

  const activeWeight = activeGroup ? weightForDate(activeGroup.date) : null;
  const beforePhoto = photos.find((p) => p.id === compareBeforeId) ?? photos[0] ?? null;
  const afterPhoto =
    photos.find((p) => p.id === compareAfterId) ?? photos[photos.length - 1] ?? null;

  return (
    <section
      className="bay-card p-4 space-y-3"
      aria-label="Fotos de progresso corporal"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-bold text-[var(--ink)]">
            Registro visual local
          </h3>
          <p className="text-[11px] text-[var(--muted-ink)]">
            100% offline no aparelho · nunca enviado para a nuvem
          </p>
        </div>
        {photos.length >= 2 && (
          <button
            type="button"
            className="inline-flex items-center gap-1 min-h-9 px-2.5 rounded-xl text-xs font-bold text-[var(--brand)] bg-[var(--brand)]/10 hover:bg-[var(--brand)]/15"
            onClick={() => {
              setCompareBeforeId(photos[0].id);
              setCompareAfterId(photos[photos.length - 1].id);
              setCompareMode(true);
              setViewerOpen(true);
            }}
          >
            <Columns2 className="size-3.5" aria-hidden="true" />
            Comparar
          </button>
        )}
      </div>

      {/* Horizontal Carousel Strip */}
      <div
        className="flex items-center gap-3 overflow-x-auto pb-1 snap-x snap-mandatory"
        role="region"
        aria-label="Carrossel de fotos por data"
      >
        {groups.map((group) => {
          const isActive = activeGroup?.date === group.date;
          const cover = group.items[group.items.length - 1];
          const extraCount = group.items.length - 1;
          return (
            <button
              key={group.date}
              type="button"
              aria-pressed={isActive}
              aria-label={`Fotos de ${dateShort.format(new Date(group.date))}${extraCount > 0 ? ` (${group.items.length} fotos)` : ''}`}
              onClick={() => {
                if (isActive) openViewerForGroup(group.date);
                else setSelectedDate(group.date);
              }}
              className={`relative shrink-0 snap-center overflow-hidden rounded-2xl border transition-all ${
                isActive
                  ? 'w-28 h-36 border-[var(--brand)] ring-2 ring-[var(--brand)]/35 shadow-md scale-100'
                  : 'w-24 h-32 border-[var(--line-soft)] opacity-80 hover:opacity-100'
              }`}
            >
              <img
                src={photoSrc(cover)}
                alt={`Foto corporal (${ANGLE_LABELS[cover.angle]}) em ${group.date}`}
                className="w-full h-full object-cover"
              />
              {extraCount > 0 && (
                <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-bold tabular-nums">
                  +{extraCount}
                </span>
              )}
              <span className="absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-semibold">
                {ANGLE_LABELS[cover.angle]}
              </span>
            </button>
          );
        })}

        {/* "+" Add Photo Card */}
        <button
          type="button"
          onClick={() => {
            setPhotoDate(todayIso);
            setError('');
            setAddOpen(true);
          }}
          className={`shrink-0 snap-center flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[var(--brand)]/45 bg-[var(--brand)]/5 hover:bg-[var(--brand)]/10 text-[var(--brand)] transition-colors ${
            groups.length === 0 ? 'w-full h-32' : 'w-24 h-32'
          }`}
          aria-label="Adicionar foto de progresso"
        >
          <span className="flex size-10 items-center justify-center rounded-full bg-[var(--brand)] text-white shadow-sm">
            <Plus className="size-5" aria-hidden="true" />
          </span>
          <span className="text-xs font-bold">
            {groups.length === 0 ? 'Adicionar primeira foto' : 'Nova foto'}
          </span>
        </button>
      </div>

      {/* Active Photo Caption (Weight + Date, matching Reference 1) */}
      {activeGroup && (
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--line-soft)]">
          <div>
            <p className="font-display text-base font-extrabold tabular-nums text-[var(--ink)]">
              {activeWeight !== null ? `${kgFormat.format(activeWeight)} kg` : 'Peso não registrado'}
            </p>
            <p className="text-xs text-[var(--muted-ink)]">
              {dateShort.format(new Date(activeGroup.date))} · {activeGroup.items.length}{' '}
              {activeGroup.items.length === 1 ? 'foto' : 'fotos'}
            </p>
          </div>
          <button
            type="button"
            className="text-xs font-bold text-[var(--brand)] px-2.5 py-1.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10"
            onClick={() => openViewerForGroup(activeGroup.date)}
          >
            Ver galeria
          </button>
        </div>
      )}

      {/* Hidden offline file inputs (separate Gallery and Camera) */}
      <input
        ref={galleryInputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        aria-label="Escolher foto da galeria"
        onChange={(e) => handleFileSelected(e.target.files?.[0])}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        aria-label="Tirar foto com a câmera"
        onChange={(e) => handleFileSelected(e.target.files?.[0])}
      />

      {/* Add Photo Native Dialog */}
      <dialog
        ref={addDialogRef}
        aria-labelledby={addTitleId}
        className="bay-dialog max-w-md w-[calc(100%-24px)] rounded-3xl p-0 bg-[var(--surface)] text-[var(--ink)] border border-[var(--line-soft)] shadow-2xl"
        onClose={() => setAddOpen(false)}
        onClick={(e) => {
          if (e.target === addDialogRef.current) setAddOpen(false);
        }}
      >
        <div className="p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 id={addTitleId} className="font-display text-lg font-bold">
              Adicionar foto de progresso
            </h3>
            <button
              type="button"
              aria-label="Fechar janela de foto"
              className="flex size-9 items-center justify-center rounded-xl hover:bg-black/5 dark:hover:bg-white/10"
              onClick={() => setAddOpen(false)}
            >
              <X className="size-5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-3">
            <label className="block space-y-1 text-xs font-semibold text-[var(--muted-ink)]">
              Data da foto
              <input
                type="date"
                className="bay-input w-full"
                value={photoDate}
                max={todayIso}
                onChange={(e) => setPhotoDate(e.target.value)}
              />
            </label>

            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--muted-ink)]">
                Ângulo
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {(['frente', 'lado', 'costas', 'outro'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={angle === item}
                    onClick={() => setAngle(item)}
                    className={`min-h-10 rounded-xl text-xs font-bold border transition-colors ${
                      angle === item
                        ? 'bg-[var(--brand)] text-white border-[var(--brand)]'
                        : 'border-[var(--line-soft)] text-[var(--ink)]'
                    }`}
                  >
                    {ANGLE_LABELS[item]}
                  </button>
                ))}
              </div>
            </div>

            <label className="block space-y-1 text-xs font-semibold text-[var(--muted-ink)]">
              Observação (opcional)
              <input
                type="text"
                className="bay-input w-full"
                placeholder="Ex.: jejum, mesma iluminação"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </label>
          </div>

          {error && (
            <p role="alert" className="text-xs font-semibold text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              className="bay-btn bay-btn-soft justify-center"
              onClick={() => galleryInputRef.current?.click()}
            >
              <ImagePlus className="size-4" aria-hidden="true" />
              {busy ? 'Salvando…' : 'Galeria'}
            </button>
            <button
              type="button"
              disabled={busy}
              className="bay-btn bay-btn-primary justify-center"
              onClick={() => cameraInputRef.current?.click()}
            >
              <Camera className="size-4" aria-hidden="true" />
              {busy ? 'Salvando…' : 'Câmera'}
            </button>
          </div>
        </div>
      </dialog>

      {/* Gallery & Before/After Compare Native Dialog */}
      <dialog
        ref={viewDialogRef}
        aria-labelledby={viewTitleId}
        className="bay-dialog max-w-lg w-[calc(100%-24px)] rounded-3xl p-0 bg-[var(--surface)] text-[var(--ink)] border border-[var(--line-soft)] shadow-2xl"
        onClose={() => setViewerOpen(false)}
        onClick={(e) => {
          if (e.target === viewDialogRef.current) setViewerOpen(false);
        }}
      >
        <div className="p-4 sm:p-5 max-h-[85vh] overflow-y-auto space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 id={viewTitleId} className="font-display text-lg font-bold">
                {compareMode
                  ? 'Comparar Antes × Depois'
                  : activeGroup
                    ? `Galeria · ${dateShort.format(new Date(activeGroup.date))}`
                    : 'Galeria de progresso'}
              </h3>
            </div>
            <div className="flex items-center gap-1.5">
              {photos.length >= 2 && (
                <button
                  type="button"
                  className="text-xs font-bold px-2.5 py-1.5 rounded-xl bg-[var(--brand)]/10 text-[var(--brand)]"
                  onClick={() => setCompareMode((v) => !v)}
                >
                  {compareMode ? 'Ver data' : 'Antes × Depois'}
                </button>
              )}
              <button
                type="button"
                aria-label="Fechar galeria"
                className="flex size-9 items-center justify-center rounded-xl hover:bg-black/5 dark:hover:bg-white/10"
                onClick={() => setViewerOpen(false)}
              >
                <X className="size-5" aria-hidden="true" />
              </button>
            </div>
          </div>

          {compareMode && beforePhoto && afterPhoto ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <select
                    aria-label="Foto Antes"
                    className="bay-input w-full text-xs"
                    value={beforePhoto.id}
                    onChange={(e) => setCompareBeforeId(e.target.value)}
                  >
                    {photos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {dateShort.format(new Date(p.date))} ({ANGLE_LABELS[p.angle]})
                      </option>
                    ))}
                  </select>
                  <img
                    src={photoSrc(beforePhoto)}
                    alt={`Antes: ${beforePhoto.date}`}
                    className="w-full h-56 object-cover rounded-2xl border border-[var(--line-soft)]"
                  />
                  <p className="text-xs text-center font-semibold text-[var(--muted-ink)]">
                    {weightForDate(beforePhoto.date) !== null
                      ? `${kgFormat.format(weightForDate(beforePhoto.date)!)} kg`
                      : 'Sem peso'}
                  </p>
                </div>

                <div className="space-y-1.5">
                  <select
                    aria-label="Foto Depois"
                    className="bay-input w-full text-xs"
                    value={afterPhoto.id}
                    onChange={(e) => setCompareAfterId(e.target.value)}
                  >
                    {photos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {dateShort.format(new Date(p.date))} ({ANGLE_LABELS[p.angle]})
                      </option>
                    ))}
                  </select>
                  <img
                    src={photoSrc(afterPhoto)}
                    alt={`Depois: ${afterPhoto.date}`}
                    className="w-full h-56 object-cover rounded-2xl border border-[var(--line-soft)]"
                  />
                  <p className="text-xs text-center font-semibold text-[var(--muted-ink)]">
                    {weightForDate(afterPhoto.date) !== null
                      ? `${kgFormat.format(weightForDate(afterPhoto.date)!)} kg`
                      : 'Sem peso'}
                  </p>
                </div>
              </div>
            </div>
          ) : activeGroup ? (
            <div className="space-y-3">
              {activeGroup.items.map((item) => (
                <figure
                  key={item.id}
                  className="rounded-2xl overflow-hidden border border-[var(--line-soft)] bg-[var(--surface-soft,rgba(148,163,184,0.08))]"
                >
                  <img
                    src={photoSrc(item)}
                    alt={`Foto ${ANGLE_LABELS[item.angle]} de ${item.date}`}
                    className="w-full max-h-72 object-cover"
                  />
                  <figcaption className="p-2.5 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <span className="font-bold text-[var(--ink)]">
                        {ANGLE_LABELS[item.angle]}
                      </span>
                      {item.note && (
                        <span className="text-[var(--muted-ink)]"> · {item.note}</span>
                      )}
                    </div>
                    <button
                      type="button"
                      aria-label={`Remover foto ${ANGLE_LABELS[item.angle]} de ${item.date}`}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 font-semibold"
                      onClick={async () => {
                        await onDeletePhoto(item.id);
                        if (activeGroup.items.length <= 1) setViewerOpen(false);
                      }}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                      Excluir
                    </button>
                  </figcaption>
                </figure>
              ))}
            </div>
          ) : null}
        </div>
      </dialog>
    </section>
  );
};
