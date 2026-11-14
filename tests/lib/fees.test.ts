import { describe, expect, it } from "vitest";
import { partyFeeRecord, resolveFeeChoice } from "@/lib/fees";

const tiers = [
  { label: "Adultos", amount: 8000 },
  { label: "Niños", amount: 4000 },
];

describe("party fee record", () => {
  it("snapshots the selected tariff and totals a mixed party", () => {
    expect(resolveFeeChoice(tiers, "Niños")).toEqual({ label: "Niños", amount: 4000 });
    expect(resolveFeeChoice(tiers, "Preventa")).toBeNull();
    const record = partyFeeRecord([
      { label: "Adultos", amount: 8000 },
      { label: "Adultos", amount: 8000 },
      { label: "Niños", amount: 4000 },
      { label: "Niños", amount: 4000 },
    ]);
    expect(record?.total).toBe(24000);
    expect(record?.summary).toContain("Adultos ×2");
    expect(record?.summary).toContain("Niños ×2");
    expect(record?.summary).toContain("24.000");
  });
});
