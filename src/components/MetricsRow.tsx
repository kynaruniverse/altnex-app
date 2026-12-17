import { SprintMetrics } from "@/types";

export default function MetricsRow({ metrics }: { metrics: SprintMetrics }) {
  const cards = [
    { label: "Completed THP", value: metrics.completed_thp.toString(), sub: `of ${metrics.target_thp} target` },
    { label: "Achievement", value: `${metrics.percent_complete.toFixed(1)}%`, sub: metrics.on_track ? "On Track ✅" : "At Risk ⚠️" },
    { label: "Days Remaining", value: metrics.days_remaining.toString(), sub: `Day ${metrics.days_elapsed} of ${metrics.sprint_days}` },
    { label: "Pace Required", value: `${metrics.pace_required.toFixed(1)}/day`, sub: `Actual: ${metrics.pace_actual.toFixed(1)}/day` },
  ];
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
      {cards.map((c) => (
        <div key={c.label} className="bg-neutral-900 border border-neutral-800 rounded-lg p-4">
          <div className="text-xs text-neutral-400 uppercase tracking-wide">{c.label}</div>
          <div className="text-2xl font-bold mt-1">{c.value}</div>
          <div className="text-xs text-neutral-500 mt-1">{c.sub}</div>
        </div>
      ))}
    </div>
  );
}