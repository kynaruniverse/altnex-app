"use client";
import { Bank } from "@phosphor-icons/react";
import type { StoreSchema } from "@/lib/store";

interface Props {
  store: StoreSchema;
  spendInput: string;
  onSpendInputChange: (v: string) => void;
  onSaveSpend: () => void;
}

export default function FinancialsCard({ store, spendInput, onSpendInputChange, onSaveSpend }: Props) {
  if (!store.thp) {
    return (
      <div className="bg-app-card border border-app-border rounded-lg p-4">
        <h2 className="font-semibold text-sm flex items-center gap-2">
          <Bank size={14} weight="regular" className="text-gold" />
          Financials & Velocity
        </h2>
        <div className="h-[100px] bg-app-bg border border-app-border rounded-lg flex items-center justify-center text-xs text-neutral-500 mt-3">
          Upload QGIS on THP Progress to enable financial metrics
        </div>
      </div>
    );
  }

  const t = store.thp;
  const cppp =
    t.total_spend_gbp !== undefined && t.completed_thp > 0
      ? `£${(t.total_spend_gbp / t.completed_thp).toLocaleString("en-GB", { maximumFractionDigits: 2 })}`
      : "—";
  const meterage =
    store.otdr?.total_length_m !== undefined && t.days_elapsed > 0
      ? `${(store.otdr.total_length_m / t.days_elapsed).toFixed(1)} m/day`
      : "—";
  const defectRate =
    store.otdr && store.otdr.files_audited > 0
      ? `${((store.otdr.files_failed / store.otdr.files_audited) * 100).toFixed(1)}%`
      : "—";

  return (
    <div className="bg-app-card border border-app-border rounded-lg p-4">
      <h2 className="font-semibold text-sm flex items-center gap-2 mb-3">
        <Bank size={14} weight="regular" className="text-gold" />
        Financials & Velocity
      </h2>

      <div className="space-y-3">
        <div>
          <div className="text-xs text-neutral-400 mb-1.5">Total Spend (£)</div>
          <div className="flex gap-2">
            <input
              type="number"
              value={spendInput}
              onChange={(e) => onSpendInputChange(e.target.value)}
              placeholder="e.g. 125000"
              className="flex-1 min-w-0 bg-app-bg border border-app-border rounded-md px-2.5 py-1.5 text-sm focus:outline-none focus:border-gold/40 transition-colors"
            />
            <button
              onClick={onSaveSpend}
              className="bg-gold hover:bg-gold-hl text-neutral-950 font-medium px-3 py-1.5 rounded-md text-sm whitespace-nowrap transition-colors"
            >
              Save
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="bg-app-bg rounded-md p-2.5 border border-app-border">
            <div className="text-[10px] uppercase text-neutral-500">CPPP</div>
            <div className="text-base font-semibold text-neutral-100 mt-0.5">{cppp}</div>
          </div>
          <div className="bg-app-bg rounded-md p-2.5 border border-app-border">
            <div className="text-[10px] uppercase text-neutral-500">Daily Meterage</div>
            <div className="text-base font-semibold text-neutral-100 mt-0.5">{meterage}</div>
          </div>
        </div>

        <div className="text-xs text-neutral-400 flex justify-between">
          <span>Gang defect rate</span>
          <span className="text-neutral-200 font-medium">{defectRate}</span>
        </div>
      </div>
    </div>
  );
}