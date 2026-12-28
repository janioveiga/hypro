export function CardioDistance({ value }: { value?: number | null }) {
  return (
    <label className="text-xs font-bold block">
      Distância em quilômetros (opcional)
      <input
        className="bay-input text-sm font-mono-num"
        name="distance"
        type="text"
        inputMode="decimal"
        placeholder="Exemplo: 4,5"
        defaultValue={value?.toString().replace(".", ",") ?? ""}
      />
    </label>
  );
}

export function readDistance(form: FormData) {
  const raw = String(form.get("distance") ?? "").trim();
  if (!raw) return null;
  const km = Number(raw.replace(",", "."));
  if (!/^\d+(?:[.,]\d+)?$/.test(raw) || !Number.isFinite(km) || km <= 0) {
    throw new Error(
      "Informe uma distância positiva ou deixe o campo em branco.",
    );
  }
  return km;
}

export function formatDistance(km: number) {
  return (
    km.toLocaleString("pt-BR", { maximumFractionDigits: 12 }) +
    (km === 1 ? " quilômetro" : " quilômetros")
  );
}
