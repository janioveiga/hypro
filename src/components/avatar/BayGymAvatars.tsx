import React from 'react';

export type BayGymAvatarId = 'care' | 'armor2' | 'tech' | 'speed' | 'laser' | 'chem' | 'kaiju';

export interface BayGymAvatarMeta {
  id: BayGymAvatarId;
  name: string;
  tagline: string;
  bg: string;
  accent: string;
  secondary: string;
}

export interface ArmorTierInfo {
  tier: 1 | 2 | 3 | 4;
  name: string;
  subtitle: string;
  minLevel: number;
  badgeColor: string;
  textColor: string;
}

export interface BayGymBadgeMeta {
  id: string;
  title: string;
  description: string;
  emoji: string;
  accent: string;
}

export const BAYMAX_AVATARS: readonly BayGymAvatarMeta[] = [
  {
    id: 'care',
    name: 'Modo Cuidado',
    tagline: 'Marshmallow branco + chip verde',
    bg: '#FFFFFF',
    accent: '#10B981',
    secondary: '#E2E8F0',
  },
  {
    id: 'armor2',
    name: 'Armadura 2.0',
    tagline: 'Vermelho clássico de San Fransokyo',
    bg: '#E63946',
    accent: '#FACC15',
    secondary: '#7F1D1D',
  },
  {
    id: 'tech',
    name: 'Engenheiro Tech',
    tagline: 'Visor roxo & microbots de precisão',
    bg: '#6366F1',
    accent: '#38BDF8',
    secondary: '#312E81',
  },
  {
    id: 'speed',
    name: 'Disco Veloz',
    tagline: 'Velocidade elétrica amarelo & preto',
    bg: '#FACC15',
    accent: '#111318',
    secondary: '#FEF08A',
  },
  {
    id: 'laser',
    name: 'Precisão Plasma',
    tagline: 'Disciplina cirúrgica verde-água',
    bg: '#0D9488',
    accent: '#5EEAD4',
    secondary: '#134E4A',
  },
  {
    id: 'chem',
    name: 'Química Lab',
    tagline: 'Fórmulas metabólicas rosa & coral',
    bg: '#EC4899',
    accent: '#FDE047',
    secondary: '#831843',
  },
  {
    id: 'kaiju',
    name: 'Modo Kaiju',
    tagline: 'Energia máxima azul & chamas',
    bg: '#2563EB',
    accent: '#FB923C',
    secondary: '#1E3A8A',
  },
] as const;

export const BAYGYM_BADGES: readonly BayGymBadgeMeta[] = [
  {
    id: 'balalala',
    title: 'Ba-la-la-la',
    description: 'Primeiro treino completo concluído no BayGym',
    emoji: '👊',
    accent: '#E63946',
  },
  {
    id: 'chip_verde',
    title: 'Chip Verde',
    description: '5+ séries válidas "Na Mosca" com ROM completa e RIR calibrado',
    emoji: '💚',
    accent: '#10B981',
  },
  {
    id: 'precisao_lab',
    title: 'Precisão de Laboratório',
    description: 'Série de calibração de RIR concluída com segurança',
    emoji: '🧪',
    accent: '#3B82F6',
  },
  {
    id: 'bateria_100',
    title: 'Bateria 100%',
    description: 'Sono e hidratação na meta no mesmo dia',
    emoji: '🔋',
    accent: '#0EA5E9',
  },
  {
    id: 'escudo_recarga',
    title: 'Escudo de Recarga',
    description: 'Sessão de deload respeitada sem exagerar na carga',
    emoji: '🛡️',
    accent: '#0284C7',
  },
  {
    id: 'calibracao_sensores',
    title: 'Calibração de Sensores',
    description: 'Sequência ativa de 7 dias de consistência',
    emoji: '📡',
    accent: '#FF6B00',
  },
] as const;

export function getArmorTierForLevel(level: number): ArmorTierInfo {
  if (level >= 7) {
    return {
      tier: 4,
      name: 'Overdrive San Fransokyo',
      subtitle: 'Armadura 2.0 + propulsores ciano',
      minLevel: 7,
      badgeColor: '#06B6D4',
      textColor: '#083344',
    };
  }
  if (level >= 5) {
    return {
      tier: 3,
      name: 'Armadura 2.0',
      subtitle: 'Chassi vermelho completo + asas',
      minLevel: 5,
      badgeColor: '#E63946',
      textColor: '#FFFFFF',
    };
  }
  if (level >= 3) {
    return {
      tier: 2,
      name: 'Protótipo Carbono',
      subtitle: 'Peitoral e ombreiras vermelhas',
      minLevel: 3,
      badgeColor: '#FF6B00',
      textColor: '#FFFFFF',
    };
  }
  return {
    tier: 1,
    name: 'Modo Cuidado',
    subtitle: 'Chassi marshmallow + chip verde',
    minLevel: 1,
    badgeColor: '#10B981',
    textColor: '#FFFFFF',
  };
}

export function getAvatarMeta(avatarId: BayGymAvatarId): BayGymAvatarMeta {
  return BAYMAX_AVATARS.find((a) => a.id === avatarId) ?? BAYMAX_AVATARS[0];
}

interface BayGymAvatarBadgeProps {
  avatarId: BayGymAvatarId;
  size?: number;
  className?: string;
}

/**
 * Playful cartoon SVG avatar badge inspired by Operação Big Hero.
 */
export const BayGymAvatarBadge: React.FC<BayGymAvatarBadgeProps> = ({
  avatarId,
  size = 44,
  className = '',
}) => {
  const meta = getAvatarMeta(avatarId);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      aria-label={`Avatar ${meta.name}`}
      role="img"
    >
      <circle cx="32" cy="32" r="29" fill={meta.bg} stroke="#111318" strokeWidth="3" />

      {avatarId === 'care' && (
        <>
          {/* Glossy highlight */}
          <ellipse cx="22" cy="18" rx="9" ry="5" fill="#F1F5F9" transform="rotate(-20 22 18)" />
          {/* Baymax iconic ●───● eyes */}
          <line x1="21" y1="32" x2="43" y2="32" stroke="#111318" strokeWidth="2.8" strokeLinecap="round" />
          <circle cx="21" cy="32" r="4.2" fill="#111318" />
          <circle cx="43" cy="32" r="4.2" fill="#111318" />
          {/* Green care chip */}
          <circle cx="47" cy="46" r="5" fill="#10B981" stroke="#111318" strokeWidth="2" />
        </>
      )}

      {avatarId === 'armor2' && (
        <>
          {/* Helmet cheek vents */}
          <path d="M12 36 Q32 45 52 36" fill="none" stroke="#7F1D1D" strokeWidth="3" strokeLinecap="round" />
          {/* Visor band */}
          <rect x="14" y="24" width="36" height="13" rx="6.5" fill="#FFFFFF" stroke="#111318" strokeWidth="2.4" />
          <line x1="23" y1="30.5" x2="41" y2="30.5" stroke="#111318" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="23" cy="30.5" r="3.4" fill="#111318" />
          <circle cx="41" cy="30.5" r="3.4" fill="#111318" />
          {/* Forehead crest */}
          <polygon points="32,11 36,19 28,19" fill="#FACC15" stroke="#111318" strokeWidth="1.8" />
        </>
      )}

      {avatarId === 'tech' && (
        <>
          {/* Tech helmet visor */}
          <path d="M12 29 Q32 19 52 29 L49 38 Q32 34 15 38 Z" fill="#38BDF8" stroke="#111318" strokeWidth="2.4" />
          <circle cx="24" cy="31" r="2.6" fill="#111318" />
          <circle cx="40" cy="31" r="2.6" fill="#111318" />
          <path d="M22 44 Q32 50 42 44" fill="none" stroke="#FFFFFF" strokeWidth="2.8" strokeLinecap="round" />
        </>
      )}

      {avatarId === 'speed' && (
        <>
          {/* Speed aero goggles */}
          <rect x="12" y="23" width="40" height="14" rx="7" fill="#111318" />
          <path d="M17 30 L27 27 L27 33 Z" fill="#FACC15" />
          <path d="M47 30 L37 27 L37 33 Z" fill="#FACC15" />
          <path d="M22 45 L42 43" stroke="#111318" strokeWidth="3" strokeLinecap="round" />
        </>
      )}

      {avatarId === 'laser' && (
        <>
          {/* Precision visor & plasma lines */}
          <rect x="13" y="25" width="38" height="11" rx="5.5" fill="#134E4A" stroke="#111318" strokeWidth="2.2" />
          <line x1="18" y1="30.5" x2="46" y2="30.5" stroke="#5EEAD4" strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="32" cy="46" r="4" fill="#5EEAD4" stroke="#111318" strokeWidth="2" />
        </>
      )}

      {avatarId === 'chem' && (
        <>
          {/* Lab round goggles */}
          <circle cx="23" cy="31" r="8" fill="#FFFFFF" stroke="#111318" strokeWidth="2.4" />
          <circle cx="41" cy="31" r="8" fill="#FFFFFF" stroke="#111318" strokeWidth="2.4" />
          <line x1="31" y1="31" x2="33" y2="31" stroke="#111318" strokeWidth="2.4" />
          <circle cx="23" cy="31" r="3.2" fill="#111318" />
          <circle cx="41" cy="31" r="3.2" fill="#111318" />
          <path d="M24 44 Q32 51 40 44" fill="none" stroke="#FDE047" strokeWidth="3" strokeLinecap="round" />
        </>
      )}

      {avatarId === 'kaiju' && (
        <>
          {/* Kaiju spikes & expressive eyes */}
          <polygon points="20,12 25,20 15,20" fill="#FB923C" stroke="#111318" strokeWidth="1.8" />
          <polygon points="32,8 37,18 27,18" fill="#FB923C" stroke="#111318" strokeWidth="1.8" />
          <polygon points="44,12 49,20 39,20" fill="#FB923C" stroke="#111318" strokeWidth="1.8" />
          <circle cx="23" cy="32" r="5" fill="#FFFFFF" stroke="#111318" strokeWidth="2.2" />
          <circle cx="41" cy="32" r="5" fill="#FFFFFF" stroke="#111318" strokeWidth="2.2" />
          <circle cx="24" cy="32" r="2.2" fill="#111318" />
          <circle cx="40" cy="32" r="2.2" fill="#111318" />
          <path d="M22 45 L26 42 L30 46 L34 42 L38 46 L42 43" fill="none" stroke="#FFFFFF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
    </svg>
  );
};
