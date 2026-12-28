import { useMotionLevel } from '@/components/movement';
import { motion } from 'framer-motion';

export function WorkoutMedal() {
  const level = useMotionLevel();
  const reduced = level === "Mínimo";
  return (
    <div className="medal" aria-hidden="true">
      {!reduced &&
        Array.from({ length: level === "Ultra" ? 30 : 10 }, (_, i) => (
          <motion.i
            key={i}
            initial={{ x: 0, y: 40, rotate: 0, opacity: 0 }}
            animate={{
              x: (i % 2 ? -1 : 1) * (55 + i * 7),
              y: [40, -15 - (i % 5) * 13, 100],
              rotate: 300 + i * 23,
              opacity: [0, 1, 1, 0],
            }}
            transition={{ duration: 1.9, delay: (i % 6) * 0.06, ease: 'easeOut' }}
            style={{ background: ['#fe575b', '#ffba2d', '#426afa', '#00bc99', '#895ce6'][i % 5] }}
          />
        ))}
      <svg viewBox="0 0 210 125" width="200" height="120">
        <defs>
          <linearGradient id="gold" x2=".3" y2="1">
            <stop stopColor="#fff298" />
            <stop offset=".48" stopColor="#ffce32" />
            <stop offset="1" stopColor="#f69605" />
          </linearGradient>
          <linearGradient id="cup" x2="1" y2=".15">
            <stop stopColor="#ffae07" />
            <stop offset=".32" stopColor="#ffef84" />
            <stop offset="1" stopColor="#ffb208" />
          </linearGradient>
        </defs>
        <ellipse cx="105" cy="114" rx="46" ry="6" fill="#a2cfdf" opacity=".46" />
        <g fill="none" stroke="url(#gold)" strokeWidth="8">
          <path d="M76 29H53Q52 62 83 61M134 29H157Q158 62 127 61" />
        </g>
        <path d="M97 66H113V84L124 95H86L97 84Z" fill="url(#gold)" />
        <path
          d="M69 19H141Q141 77 105 77Q69 77 69 19Z"
          fill="url(#cup)"
          stroke="#f4a21b"
          strokeWidth="2"
        />
        <rect x="65" y="13" width="80" height="11" rx="5" fill="url(#gold)" />
        <path
          d="M105 28L111 39L125 41L115 51L117 64L105 58L93 64L95 51L85 41L99 39Z"
          fill="#e5800c"
        />
        <rect x="77" y="92" width="56" height="21" rx="7" fill="#1f45b7" />
        <rect x="77" y="89" width="56" height="19" rx="6" fill="#446afa" />
        <rect x="93" y="94" width="24" height="9" rx="2" fill="url(#gold)" />
        <path
          fill="#ffb423"
          d="M35 42Q34 57 21 57Q34 58 35 72Q37 58 49 57Q36 56 35 42M172 7Q171 21 159 22Q171 23 172 36Q173 23 185 22Q174 21 172 7"
        />
        <path
          fill="#00b79e"
          d="M165 70l4 8 8 4-8 4-4 8-4-8-8-4 8-4zM51 4l3 6 6 3-6 3-3 6-3-6-6-3 6-3z"
        />
      </svg>
    </div>
  );
}
