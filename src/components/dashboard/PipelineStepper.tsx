"use client";
import type { WorkspaceConfig } from "@/lib/workspace";
import type { ThpSnapshot } from "@/lib/store";

interface Props {
  wsCfg: WorkspaceConfig;
  thp: ThpSnapshot | null;
}

const STAGES = [
  { key: "plan" as const, label: "Plan" },
  { key: "design" as const, label: "Design" },
  { key: "build" as const, label: "Build" },
  { key: "test" as const, label: "Test" },
  { key: "activate" as const, label: "Activate" },
];

function estimateCompletion(thp: ThpSnapshot | null): string | null {
  if (!thp) return null;
  const remaining = thp.target_thp - thp.completed_thp;
  if (remaining <= 0) return "Complete";
  if (thp.pace_actual <= 0) return null;
  const daysNeeded = Math.ceil(remaining / thp.pace_actual);
  if (!Number.isFinite(daysNeeded) || daysNeeded > 3650) return null;
  const date = new Date();
  date.setDate(date.getDate() + daysNeeded);
  return date.toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
}

export default function PipelineStepper({ wsCfg, thp }: Props) {
  const pct = thp?.percent_complete ?? 0;
  const activeIdx = 2;
  const est = estimateCompletion(thp);

  return (
    <div className="bg-app-card border border-app-border rounded-lg p-4">
      <div className="mb-4">
        <h2 className="font-semibold text-sm">Rollout Pipeline</h2>
        <p className="text-xs text-neutral-500 mt-0.5">End-to-end FTTP delivery lifecycle</p>
      </div>

      <div className="flex items-start justify-between gap-2 mb-4">
        {STAGES.map((stage, idx) => {
          const dateVal = wsCfg.stages[stage.key];
          const active = idx === activeIdx;
          const passed = idx < activeIdx;
          return (
            <div key={stage.key} className="flex-1 text-center">
              <div className={`w-8 h-8 mx-auto rounded-full flex items-center justify-center border-2 ${
                active
                  ? "border-gold bg-gold/15 text-gold"
                  : passed
                  ? "border-gold/60 bg-gold/10 text-gold"
                  : "border-neutral-800 bg-neutral-900 text-neutral-500"
              }`}>
                <span className="text-[10px] font-semibold">{idx + 1}</span>
              </div>
              <div className={`text-xs mt-1.5 font-medium ${active ? "text-gold" : passed ? "text-neutral-300" : "text-neutral-500"}`}>
                {stage.label}
              </div>
              <div className="text-[10px] text-neutral-500 mt-0.5">
                {dateVal ? dateVal.slice(5) : active ? "In progress" : "Scheduled"}
              </div>
            </div>
          );
        })}
      </div>

      <div>
        <div className="flex justify-between text-xs text-neutral-400 mb-1.5">
          <span>
            Build phase – <span className="text-neutral-100 font-medium">{pct.toFixed(0)}% complete</span>
          </span>
          {est && <span className="text-neutral-500">Est. completion: {est}</span>}
        </div>
        <div className="h-1.5 rounded-full bg-neutral-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-gold to-gold-hl rounded-full transition-all"
            style={{ width: `${Math.min(100, Math.max(0, pct))}%` }}
          />
        </div>
      </div>
    </div>
  );
}