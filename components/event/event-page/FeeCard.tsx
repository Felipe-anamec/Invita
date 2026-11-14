"use client";

import { useState } from "react";
import { Coins, Plus, ShieldAlert, X } from "lucide-react";
import { FEE_TIER_PRESETS, formatClp, type FeeTier } from "@/lib/fees";

export function FeeCard({
  tiers,
  isHost,
  recordedTotal = 0,
  onSave,
}: {
  tiers: FeeTier[];
  isHost: boolean;
  recordedTotal?: number;
  onSave: (tiers: FeeTier[]) => void;
}) {
  const [draftLabel, setDraftLabel] = useState("");
  const [draftAmount, setDraftAmount] = useState("");

  if (tiers.length === 0 && !isHost) return null;

  function commit(next: FeeTier[]) {
    onSave(next);
  }

  function addTier(label: string, amountRaw: string) {
    const labelClean = label.trim();
    const amount = Number(amountRaw.replace(/\D/g, ""));
    if (!labelClean || !Number.isInteger(amount) || amount < 0) return;
    commit([...tiers, { label: labelClean.slice(0, 40), amount }]);
    setDraftLabel("");
    setDraftAmount("");
  }

  return (
    <div className="card-sheet p-5 mb-6 border-l-4 border-l-[#C45C3E]">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-7 h-7 bg-[var(--signal)]/10 text-[var(--signal)] rounded-lg flex items-center justify-center border border-[var(--signal)]/20">
          <Coins size={15} />
        </div>
        <h3 className="font-sans text-xs font-bold text-[var(--ink)]">Valores en pesos chilenos</h3>
      </div>

      {isHost && recordedTotal > 0 && (
        <p className="mb-3 text-sm font-semibold text-[var(--ink)]">
          Registrado en confirmaciones: {formatClp(recordedTotal)}
        </p>
      )}

      {tiers.length > 0 && (
        <ul className="flex flex-col gap-2">
          {tiers.map((tier, index) => (
            <li key={`${tier.label}-${index}`} className="flex items-center justify-between gap-3">
              <span className="text-sm text-[var(--ink)]">{tier.label}</span>
              <span className="flex items-center gap-2 text-sm font-semibold text-[var(--ink)]">
                {formatClp(tier.amount)}
                {isHost && (
                  <button
                    type="button"
                    onClick={() => commit(tiers.filter((_, item) => item !== index))}
                    className="text-[var(--muted)] hover:text-[var(--ink)]"
                    aria-label={`Quitar ${tier.label}`}
                  >
                    <X size={14} />
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}

      {isHost && (
        <div className="mt-3 flex flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {FEE_TIER_PRESETS.filter(
              (preset) => !tiers.some((tier) => tier.label.toLowerCase() === preset.toLowerCase())
            ).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setDraftLabel(preset)}
                className="btn-invita text-xs py-1 px-3"
              >
                {preset}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              value={draftLabel}
              onChange={(event) => setDraftLabel(event.target.value)}
              placeholder="Nombre del valor"
              className="min-w-0 flex-1 bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-sm text-[#F0EDE8]"
            />
            <input
              value={draftAmount}
              onChange={(event) => setDraftAmount(event.target.value)}
              inputMode="numeric"
              placeholder="CLP"
              className="w-28 bg-white/5 border border-white/15 rounded-lg px-3 py-2 text-sm text-[#F0EDE8]"
            />
            <button
              type="button"
              onClick={() => addTier(draftLabel, draftAmount)}
              className="btn-invita btn-signal px-3"
              aria-label="Añadir valor"
            >
              <Plus size={16} />
            </button>
          </div>
        </div>
      )}

      <p className="mt-3 pt-2 border-t border-[var(--line)] text-[11px] text-[var(--muted)] font-sans flex items-center gap-1.5">
        <ShieldAlert size={12} className="text-[var(--muted)] flex-shrink-0" />
        <span>
          Todos los montos son en CLP. Invita no cobra; el pago se coordina con el anfitrión.
        </span>
      </p>
    </div>
  );
}
