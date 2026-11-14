export type FeeTier = { label: string; amount: number };

export const FEE_TIER_PRESETS = [
  "Preventa",
  "General",
  "Adultos",
  "Niños",
  "Tercera edad",
] as const;

export function parseFeeTiers(value: unknown): FeeTier[] {
  if (!Array.isArray(value)) return [];
  const tiers: FeeTier[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const label = String((item as { label?: unknown }).label ?? "").trim();
    const amount = Number((item as { amount?: unknown }).amount);
    if (!label || !Number.isInteger(amount) || amount < 0 || amount > 100_000_000) continue;
    tiers.push({ label: label.slice(0, 40), amount });
    if (tiers.length === 12) break;
  }
  return tiers;
}

export function resolveFeeChoice(tiers: FeeTier[], label: string): FeeTier | null {
  const match = tiers.find((tier) => tier.label === label.trim());
  return match ? { label: match.label, amount: match.amount } : null;
}

export function partyFeeRecord(
  choices: {
    label?: string | null;
    amount?: number | null;
    feeLabel?: string | null;
    feeAmount?: number | null;
  }[]
): { summary: string; total: number } | null {
  const valid = choices.flatMap((choice) => {
    const label = choice.label ?? choice.feeLabel;
    const amount = choice.amount ?? choice.feeAmount;
    if (
      typeof label !== "string" ||
      !label.trim() ||
      typeof amount !== "number" ||
      !Number.isInteger(amount)
    ) {
      return [];
    }
    return [{ label, amount }];
  });
  if (valid.length === 0) return null;
  const grouped = new Map<string, { count: number }>();
  for (const choice of valid) {
    const current = grouped.get(choice.label) ?? { count: 0 };
    current.count += 1;
    grouped.set(choice.label, current);
  }
  const summary = [...grouped.entries()].map(([label, row]) => `${label} ×${row.count}`).join(", ");
  const total = valid.reduce((sum, choice) => sum + choice.amount, 0);
  return { summary: `${summary} · ${formatClp(total)}`, total };
}

export function formatClp(amount: number) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(amount);
}
