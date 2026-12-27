import { useState } from "react";
import { Check, Monitor, Moon, Sun, Palette } from "lucide-react";
import { motion } from "framer-motion";
import { accountStorageName } from "@/core/storage/localAccounts";
const key = accountStorageName("gymbay.appearance.v1");
const colors = {
  Azul: ["#315bf0", "#91afff"],
  Verde: ["#087455", "#5cd9ae"],
  Roxo: ["#7440cf", "#c5a2ff"],
  Laranja: ["#b64300", "#ffab68"],
  Vermelho: ["#c72142", "#ff96aa"],
};
const modes = { Claro: Sun, Escuro: Moon, Sistema: Monitor };
type Pref = { color: keyof typeof colors; mode: keyof typeof modes };
let pref: Pref = { color: "Azul", mode: "Sistema" };
try {
  const p = JSON.parse(localStorage.getItem(key) ?? "null");
  if (p && Object.hasOwn(colors, p.color) && Object.hasOwn(modes, p.mode))
    pref = p;
} catch {
  /* defaults */
}
const media = globalThis.matchMedia?.("(prefers-color-scheme: dark)");
function apply() {
  const root = document.documentElement,
    dark =
      pref.mode === "Escuro" || (pref.mode === "Sistema" && media?.matches);
  root.dataset.scheme = dark ? "dark" : "light";
  root.style.setProperty("--brand", colors[pref.color][dark ? 1 : 0]);
  root.style.setProperty("--solid", colors[pref.color][0]);
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? "#101827" : colors[pref.color][0]);
}
media?.addEventListener?.("change", apply);
apply();
export function Appearance() {
  const [p, set] = useState(pref),
    [error, warn] = useState(false);
  function save(next: Pref) {
    pref = next;
    apply();
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      warn(false);
    } catch {
      warn(true);
    }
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
            aria-label={color}
            aria-pressed={color === p.color}
            onClick={() => save({ ...p, color })}
          >
            <i style={{ background: colors[color][0] }}>
              {color === p.color && (
                <motion.span layoutId="color-choice">
                  <Check size={20} />
                </motion.span>
              )}
            </i>
          </button>
        ))}
      </div>
      {error && (
        <p role="alert">Não foi possível guardar a aparência neste aparelho.</p>
      )}
    </section>
  );
}
