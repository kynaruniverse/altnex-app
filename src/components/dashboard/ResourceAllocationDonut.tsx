"use client";
import { PieChart, Pie, Cell, ResponsiveContainer } from "recharts";
import { ChartPieSlice } from "@phosphor-icons/react";
import type { TeamMember } from "@/lib/workspace";

interface Props {
  teams: TeamMember[];
}

const COLORS = ["#D4A24E", "#60A5FA", "#A78BFA", "#34D399", "#FB923C", "#F472B6"];

export default function ResourceAllocationDonut({ teams }: Props) {
  const groups = teams.reduce<Record<string, number>>((acc, t) => {
    const role = t.role || "Other";
    acc[role] = (acc[role] ?? 0) + 1;
    return acc;
  }, {});
  const data = Object.entries(groups)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
  const total = teams.length;

  return (
    <div className="bg-app-card border border-app-border rounded-lg p-4">
      <div className="flex justify-between items-start mb-3">
        <div>
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <ChartPieSlice size={14} weight="regular" className="text-gold" />
            Resource Allocation
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">Teams by function</p>
        </div>
      </div>

      {total === 0 ? (
        <div className="h-[220px] bg-app-bg border border-app-border rounded-lg flex items-center justify-center text-xs text-neutral-500">
          Add team roster in Settings to populate allocation
        </div>
      ) : (
        <div className="flex items-center gap-4">
          <div className="relative w-[180px] h-[180px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data}
                  innerRadius={55}
                  outerRadius={80}
                  paddingAngle={2}
                  dataKey="value"
                  stroke="none"
                  isAnimationActive={true}
                  animationDuration={800}
                >
                  {data.map((_, i) => (
                    <Cell key={i} fill={COLORS[i % COLORS.length]} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <div className="text-2xl font-bold text-neutral-100">{total}</div>
              <div className="text-[10px] uppercase tracking-wider text-neutral-500 mt-0.5">Teams</div>
            </div>
          </div>

          <div className="flex-1 space-y-2 min-w-0">
            {data.map((d, i) => {
              const pct = total > 0 ? Math.round((d.value / total) * 100) : 0;
              return (
                <div key={d.name} className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="inline-block w-2 h-2 rounded-full shrink-0"
                      style={{ background: COLORS[i % COLORS.length] }}
                    />
                    <span className="text-neutral-300 truncate">{d.name}</span>
                  </div>
                  <div className="text-right shrink-0 ml-2">
                    <span className="text-neutral-100 font-medium">{d.value}</span>
                    <span className="text-neutral-500 ml-1">{pct}%</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}