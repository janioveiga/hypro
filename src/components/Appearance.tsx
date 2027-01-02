import { CaloriePreference } from './CaloriePreference';
import { levelNames, systemReduced, levels, setMotionLevel, useMotionLevel, type Level } from "./movement";
import { useState, useEffect } from "react";
import { Check, Monitor, Moon, Sun, Palette } from "lucide-react";
import { motion } from "framer-motion";
import { accountStorageName } from "@/core/storage/localAccounts";
import { safeReadJson, safeSetItem } from "@/core/utils/safeStorage";
const key = accountStorageName("gymbay.appearance.v1");
const colors = {
  Lima: ["#3d6e00", "#b8ff38", "#a4f624"],
  Azul: ["#155cea", "#70b5ff", "#097aff"],
  Verde: ["#008236", "#72e65a", "#38c421"],
  Roxo: ["#7629ed", "#c699ff", "#9945ff"],
  Laranja: ["#c44500", "#ffad45", "#ff8300"],
  Vermelho: ["#dc0b3b", "#ff7887", "#ff3448"],
};
const modes = { Claro: Sun, Escuro: Moon, Sistema: Monitor };
type Pref = {
  color: keyof typeof colors;
  mode: keyof typeof modes;
  movement: Level;
};
const DEFAULT_PREF: Pref = { color: "Lima", mode: "Sistema", movement: "Máximo" };
function loadStoredPref(): Pref {
  const p = safeReadJson<Partial<Pref>>(key);
  if (p && p.color && Object.hasOwn(colors, p.color) && p.mode && Object.hasOwn(modes, p.mode)) {
    return {
      color: p.color,
      mode: p.mode,
      movement: p.movement && levels.includes(p.movement) ? p.movement : "Máximo",
    };
  }
  return { ...DEFAULT_PREF };
}
let pref: Pref = loadStoredPref();
const media = globalThis.matchMedia?.("(prefers-color-scheme: dark)");
function apply() {
  const root = document.documentElement,
    dark =
      pref.mode === "Escuro" || (pref.mode === "Sistema" && media?.matches);
  const isLima = pref.color === "Lima";
  setMotionLevel(pref.movement);
  root.style.setProperty("--accent", isLima && dark ? colors.Lima[1] : colors[pref.color][2]);
  root.dataset.scheme = dark ? "dark" : "light";
  root.dataset.accent = pref.color.toLowerCase();
  root.style.setProperty("--brand", colors[pref.color][dark ? 1 : 0]);
  root.style.setProperty(
    "--solid",
    isLima ? (dark ? colors.Lima[1] : colors.Lima[2]) : colors[pref.color][0],
  );
  root.style.setProperty("--on-solid", isLima ? "#11160b" : "#ffffff");
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? "#0b0d0a" : isLima ? "#f6f7f4" : colors[pref.color][0]);
}
media?.addEventListener?.("change", apply);
apply();
window.addEventListener('gymbay:restore-settings', () => {
  pref = loadStoredPref();
  apply();
});
export function Appearance() {
  const effective = useMotionLevel();
  const [p, set] = useState(pref),
    [error, warn] = useState(false);
  useEffect(() => {
    const refreshed = () => set(pref);
    window.addEventListener('gymbay:restore-settings',refreshed);
    return () => window.removeEventListener('gymbay:restore-settings',refreshed);
  },[]);
  function save(next: Pref) {
    pref = next;
    apply();
    set(next);
    warn(!safeSetItem(key, JSON.stringify(next)));
  }
  return (
    <section className="gb-appearance">
      <h2>
        <Palette size={19} /> Aparência
      </h2>
      <div className="gb-modes">
        {(Object.keys(modes) as (keyof typeof modes)[]).map((mode) => {
          const Icon = modes[mode];
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={mode === p.mode}
              onClick={() => save({ ...p, mode })}
            >
              {mode === p.mode && <motion.i layoutId="appearance-mode" />}
              <Icon size={17} />
              {mode}
            </button>
          );
        })}
      </div>
      <p>Cor principal · {p.color}</p>
      <div className="gb-colors">
        {(Object.keys(colors) as (keyof typeof colors)[]).map((color) => (
          <button
            key={color}
            type="button"
            data-color={color}
            aria-label={color}
            aria-pressed={color === p.color}
            onClick={() => save({ ...p, color })}
          >
            <i style={{ background: colors[color][2] }}>
              {color === p.color && (
                <motion.span layoutId="color-choice">
                  <Check size={20} />
                </motion.span>
              )}
            </i>
          </button>
        ))}
      </div>
      <p className="motion-label">Animações</p>
      <div className="gb-modes" role="group" aria-label="Animações">
        {levels.map((level) => (
          <button
            key={level}
            type="button"
            aria-pressed={p.movement === level}
            onClick={() => save({ ...p, movement: level })}
          >
            {p.movement === level && <motion.i layoutId="motion-level" />}
            {levelNames[level]}
          </button>
        ))}
      </div>
      <p className="motion-hint" aria-live="polite">
        {systemReduced()
          ? "O dispositivo pediu menos movimento. As animações estão desativadas."
          : effective === "Mínimo"
            ? "Transições rápidas, sem deslocamentos ou efeitos de escala."
            : effective === "Máximo"
              ? "Transições suaves entre telas e registros."
              : "Cartões em sequência, gráficos animados e comemorações completas."}
      </p>
      <CaloriePreference />
      {error && (
        <p role="alert">Não foi possível guardar a aparência neste aparelho.</p>
      )}
    </section>
  );
}
