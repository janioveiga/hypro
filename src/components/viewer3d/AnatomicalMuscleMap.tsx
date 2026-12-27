import React from 'react';
import type { MuscleGroup } from '@/core/types/catalog';

interface AnatomicalMuscleMapProps {
  nome: string;
  grupoPrimario: MuscleGroup;
  gruposSinergistas: MuscleGroup[];
  cues?: string;
  compact?: boolean;
}

const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  peito: 'Peitoral',
  costas: 'Dorsal / Costas',
  quadriceps: 'Quadríceps',
  posterior_coxa: 'Posterior / Glúteos',
  deltoides: 'Deltoides',
  triceps: 'Tríceps',
  biceps: 'Bíceps',
  panturrilhas: 'Panturrilhas',
  core: 'Core / Abdômen',
};

const COLOR_PRIMARY = '#DC2626';
const COLOR_SYNERGIST = '#F59E0B';
const COLOR_NEUTRAL = '#CBD5E1';

/**
 * STRICTLY OBJECTIVE & TECHNICAL anatomical dual-view (Frente / Costas) muscle map fallback.
 * Used when `possui_modelo_3d === false` or WebGL is unavailable. Zero cartoon styling.
 */
export const AnatomicalMuscleMap: React.FC<AnatomicalMuscleMapProps> = ({
  nome,
  grupoPrimario,
  gruposSinergistas,
  cues,
  compact = false,
}) => {
  const synSet = new Set<MuscleGroup>(gruposSinergistas);

  const fillFor = (group: MuscleGroup): string => {
    if (grupoPrimario === group) return COLOR_PRIMARY;
    if (synSet.has(group)) return COLOR_SYNERGIST;
    return COLOR_NEUTRAL;
  };

  return (
    <div className="clinical-studio p-3" aria-label={`Mapa anatômico técnico de ${nome}`}>
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-300/80">
        <div className="min-w-0">
          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
            Mapa Anatômico Técnico
          </p>
          <p className="text-xs font-semibold text-slate-900 truncate">{nome}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0 text-[11px] font-medium text-slate-600">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] inline-block" />
            Primário
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#F59E0B] inline-block" />
            Sinergista
          </span>
        </div>
      </div>

      {/* Dual Front / Back Clinical Silhouettes */}
      <div className={`grid grid-cols-2 gap-3 items-center ${compact ? 'py-1' : 'py-2'}`}>
        {/* ANTERIOR (FRENTE) */}
        <div className="flex flex-col items-center bg-white border border-slate-200 rounded-2xl p-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-1">
            Vista Anterior
          </span>
          <svg
            viewBox="0 0 120 220"
            className={compact ? 'h-32 w-auto' : 'h-40 w-auto'}
            role="img"
            aria-label="Vista anterior do corpo humano"
          >
            {/* Head & Neck */}
            <circle cx="60" cy="20" r="11" fill="#E2E8F0" stroke="#64748B" strokeWidth="1.2" />
            <rect x="55" y="31" width="10" height="8" rx="3" fill="#E2E8F0" />

            {/* Torso base */}
            <path
              d="M38 42 L82 42 L77 110 L43 110 Z"
              fill="#E2E8F0"
              stroke="#94A3B8"
              strokeWidth="1"
            />

            {/* Deltoides (Anterior/Medial) */}
            <ellipse cx="33" cy="51" rx="8" ry="11" fill={fillFor('deltoides')} stroke="#475569" strokeWidth="0.8" />
            <ellipse cx="87" cy="51" rx="8" ry="11" fill={fillFor('deltoides')} stroke="#475569" strokeWidth="0.8" />

            {/* Peitoral */}
            <path
              d="M41 46 Q50 43 59 48 L59 68 Q48 70 40 62 Z"
              fill={fillFor('peito')}
              stroke="#475569"
              strokeWidth="0.8"
            />
            <path
              d="M79 46 Q70 43 61 48 L61 68 Q72 70 80 62 Z"
              fill={fillFor('peito')}
              stroke="#475569"
              strokeWidth="0.8"
            />

            {/* Core / Abdômen */}
            <rect
              x="47"
              y="71"
              width="26"
              height="35"
              rx="5"
              fill={fillFor('core')}
              stroke="#475569"
              strokeWidth="0.8"
            />
            <line x1="60" y1="73" x2="60" y2="104" stroke="#F8FAFC" strokeWidth="1" />
            <line x1="49" y1="82" x2="71" y2="82" stroke="#F8FAFC" strokeWidth="1" />
            <line x1="49" y1="93" x2="71" y2="93" stroke="#F8FAFC" strokeWidth="1" />

            {/* Bíceps */}
            <rect x="24" y="61" width="11" height="26" rx="5" fill={fillFor('biceps')} stroke="#475569" strokeWidth="0.8" />
            <rect x="85" y="61" width="11" height="26" rx="5" fill={fillFor('biceps')} stroke="#475569" strokeWidth="0.8" />

            {/* Forearms */}
            <rect x="21" y="89" width="9" height="26" rx="4" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="0.8" />
            <rect x="90" y="89" width="9" height="26" rx="4" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="0.8" />

            {/* Pelvis */}
            <path d="M43 110 L77 110 L74 123 L46 123 Z" fill="#CBD5E1" />

            {/* Quadríceps */}
            <path
              d="M44 123 L58 123 L56 168 L45 168 Z"
              fill={fillFor('quadriceps')}
              stroke="#475569"
              strokeWidth="0.8"
            />
            <path
              d="M62 123 L76 123 L75 168 L64 168 Z"
              fill={fillFor('quadriceps')}
              stroke="#475569"
              strokeWidth="0.8"
            />

            {/* Lower legs / Panturrilhas anterior hint */}
            <path d="M46 171 L56 171 L54 208 L47 208 Z" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="0.8" />
            <path d="M64 171 L74 171 L73 208 L66 208 Z" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="0.8" />
          </svg>
        </div>

        {/* POSTERIOR (COSTAS) */}
        <div className="flex flex-col items-center bg-white border border-slate-200 rounded-2xl p-2">
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-500 mb-1">
            Vista Posterior
          </span>
          <svg
            viewBox="0 0 120 220"
            className={compact ? 'h-32 w-auto' : 'h-40 w-auto'}
            role="img"
            aria-label="Vista posterior do corpo humano"
          >
            {/* Head & Neck */}
            <circle cx="60" cy="20" r="11" fill="#E2E8F0" stroke="#64748B" strokeWidth="1.2" />
            <rect x="55" y="31" width="10" height="8" rx="3" fill="#E2E8F0" />

            {/* Torso base */}
            <path
              d="M38 42 L82 42 L77 110 L43 110 Z"
              fill="#E2E8F0"
              stroke="#94A3B8"
              strokeWidth="1"
            />

            {/* Deltoides Posterior */}
            <ellipse cx="33" cy="51" rx="8" ry="11" fill={fillFor('deltoides')} stroke="#475569" strokeWidth="0.8" />
            <ellipse cx="87" cy="51" rx="8" ry="11" fill={fillFor('deltoides')} stroke="#475569" strokeWidth="0.8" />

            {/* Costas (Trapézio + Grande Dorsal) */}
            <path
              d="M48 39 L72 39 L80 56 L73 96 L60 102 L47 96 L40 56 Z"
              fill={fillFor('costas')}
              stroke="#475569"
              strokeWidth="0.8"
            />
            <line x1="60" y1="41" x2="60" y2="100" stroke="#F8FAFC" strokeWidth="1" />

            {/* Tríceps */}
            <rect x="24" y="61" width="11" height="26" rx="5" fill={fillFor('triceps')} stroke="#475569" strokeWidth="0.8" />
            <rect x="85" y="61" width="11" height="26" rx="5" fill={fillFor('triceps')} stroke="#475569" strokeWidth="0.8" />

            {/* Forearms */}
            <rect x="21" y="89" width="9" height="26" rx="4" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="0.8" />
            <rect x="90" y="89" width="9" height="26" rx="4" fill="#E2E8F0" stroke="#94A3B8" strokeWidth="0.8" />

            {/* Glúteos + Posterior de Coxa */}
            <ellipse cx="52" cy="116" rx="10" ry="11" fill={fillFor('posterior_coxa')} stroke="#475569" strokeWidth="0.8" />
            <ellipse cx="68" cy="116" rx="10" ry="11" fill={fillFor('posterior_coxa')} stroke="#475569" strokeWidth="0.8" />
            <path
              d="M44 126 L58 126 L56 168 L45 168 Z"
              fill={fillFor('posterior_coxa')}
              stroke="#475569"
              strokeWidth="0.8"
            />
            <path
              d="M62 126 L76 126 L75 168 L64 168 Z"
              fill={fillFor('posterior_coxa')}
              stroke="#475569"
              strokeWidth="0.8"
            />

            {/* Panturrilhas */}
            <path
              d="M45 171 Q42 186 47 208 L54 208 Q58 186 56 171 Z"
              fill={fillFor('panturrilhas')}
              stroke="#475569"
              strokeWidth="0.8"
            />
            <path
              d="M64 171 Q62 186 66 208 L73 208 Q78 186 75 171 Z"
              fill={fillFor('panturrilhas')}
              stroke="#475569"
              strokeWidth="0.8"
            />
          </svg>
        </div>
      </div>

      {/* Muscle Group Tags */}
      <div className="flex flex-wrap gap-1.5 mt-2">
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-50 border border-red-200 text-[11px] font-semibold text-red-700">
          Primário: {MUSCLE_LABELS[grupoPrimario]}
        </span>
        {gruposSinergistas.map((g) => (
          <span
            key={g}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-800"
          >
            Sinergista: {MUSCLE_LABELS[g]}
          </span>
        ))}
      </div>

      {cues && (
        <p className="mt-2 pt-2 border-t border-slate-200 text-xs text-slate-700 leading-relaxed">
          <span className="font-semibold text-slate-900">Biomecânica: </span>
          {cues}
        </p>
      )}
    </div>
  );
};
