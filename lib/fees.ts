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

export type StoredFeeCount = { label: string; count: number; amount: number };

export function buildFeeCounts(
  tiers: FeeTier[],
  requested: { label: string; count: number }[]
):
  | {
      ok: true;
      counts: StoredFeeCount[];
      own: FeeTier;
      others: FeeTier[];
      plusOneCount: number;
      total: number;
      summary: string;
    }
  | { ok: false } {
  if (requested.length === 0) return { ok: false };
  const counts: StoredFeeCount[] = [];
  const people: FeeTier[] = [];
  const seen = new Set<string>();
  for (const row of requested) {
    if (seen.has(row.label)) return { ok: false };
    seen.add(row.label);
    const tier = tiers.find((item) => item.label === row.label);
    if (!tier || !Number.isInteger(row.count) || row.count < 0 || row.count > 20)
      return { ok: false };
    if (row.count > 0) counts.push({ label: tier.label, count: row.count, amount: tier.amount });
    for (let index = 0; index < row.count; index += 1) people.push(tier);
  }
  if (people.length === 0) return { ok: false };
  return {
    ok: true,
    counts,
    own: people[0],
    others: people.slice(1),
    plusOneCount: people.length - 1,
    total: people.reduce((sum, person) => sum + person.amount, 0),
    summary: counts.map((row) => `${row.count} ${row.label}`).join(", "),
  };
}

export function parseStoredFeeCounts(value: unknown): StoredFeeCount[] {
  if (!Array.isArray(value)) return [];
  const counts: StoredFeeCount[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const label = String((item as { label?: unknown }).label ?? "").trim();
    const count = Number((item as { count?: unknown }).count);
    const amount = Number((item as { amount?: unknown }).amount);
    if (
      !label ||
      !Number.isInteger(count) ||
      count < 1 ||
      !Number.isInteger(amount) ||
      amount < 0
    ) {
      continue;
    }
    counts.push({ label, count, amount });
  }
  return counts;
}

export function storedFeeSummary(counts: StoredFeeCount[]) {
  if (counts.length === 0) return null;
  const total = counts.reduce((sum, row) => sum + row.amount * row.count, 0);
  const summary = counts.map((row) => `${row.label} ×${row.count}`).join(", ");
  return { summary: `${summary} · ${formatClp(total)}`, total };
}

export function formatClp(amount: number) {
  return new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(amount);
}
