"use client";
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { ChartLine } from "@phosphor-icons/react";
import type { RolloutPoint } from "@/lib/deriveKpis";

interface Props {
  points: RolloutPoint[];
  currentThp?: number;
}

export default function RolloutProgressChart({ points, currentThp }: Props) {
  const data = points.map((p) => ({
    date: new Date(p.t).toLocaleDateString("en-GB", { day: "2-digit", month: "short" }),
    value: p.v,
  }));

  return (
    <div className="bg-app-card border border-app-border rounded-lg p-4">
      <div className="flex justify-between items-start mb-3">
        <div>
          <h2 className="font-semibold text-sm flex items-center gap-2">
            <ChartLine size={14} weight="regular" className="text-gold" />
            Rollout Progress
          </h2>
          <p className="text-xs text-neutral-500 mt-0.5">
            {data.length >= 2
              ? `${data.length} history points · latest ${points[points.length - 1].v} THP`
              : "History builds as THP snapshots are saved"}
          </p>
        </div>
        <span className="text-[10px] px-2 py-0.5 rounded bg-app-bg border border-app-border text-neutral-400">
          Homes Passed
        </span>
      </div>

      {data.length >= 2 ? (
        <ResponsiveContainer width="100%" height={220}>
          <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
            <defs>
              <linearGradient id="goldGradient" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#D4A24E" stopOpacity={0.35} />
                <stop offset="95%" stopColor="#D4A24E" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#1F1F1F" vertical={false} />
            <XAxis dataKey="date" stroke="#525252" fontSize={10} tickLine={false} axisLine={{ stroke: "#1F1F1F" }} />
            <YAxis stroke="#525252" fontSize={10} tickLine={false} axisLine={{ stroke: "#1F1F1F" }} />
            <Tooltip
              contentStyle={{
                backgroundColor: "#111111",
                border: "1px solid #1F1F1F",
                borderRadius: "8px",
                fontSize: 12,
                color: "#e5e5e5",
              }}
              labelStyle={{ color: "#a3a3a3" }}
              formatter={(v: any) => [`${v} THP`, "Homes Passed"]}
            />
            <Area
              type="monotone"
              dataKey="value"
              stroke="#D4A24E"
              strokeWidth={2}
              fill="url(#goldGradient)"
              isAnimationActive={true}
              animationDuration={800}
              activeDot={{ r: 4, fill: "#D4A24E", stroke: "#0A0A0A", strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      ) : (
        <div className="h-[220px] bg-app-bg border border-app-border rounded-lg flex items-center justify-center text-xs text-neutral-500 px-4 text-center">
          {currentThp !== undefined
            ? `Current: ${currentThp} THP. Chart appears with 2+ history points.`
            : "Upload THP data to start history"}
        </div>
      )}
    </div>
  );
}