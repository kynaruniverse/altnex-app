"use client";
import Link from "next/link";
import type { TaskItem } from "@/lib/tasks";

function statusColor(s: string): string {
  if (s === "At risk") return "border-red-800/60 bg-red-950/30 text-red-300";
  if (s === "Complete") return "border-green-800/60 bg-green-950/30 text-green-300";
  if (s === "On track") return "border-gold/50 bg-gold/10 text-gold";
  if (s === "In progress") return "border-blue-800/60 bg-blue-950/20 text-blue-300";
  return "border-neutral-700 bg-neutral-900 text-neutral-400";
}

export default function TasksPreview({ tasks }: { tasks: TaskItem[] }) {
  return (
    <div className="bg-app-card border border-app-border rounded-lg p-4">
      <div className="flex justify-between items-center mb-3">
        <h2 className="font-semibold text-sm">Tasks & Jobs</h2>
        <Link href="/jobs" className="text-xs text-gold hover:text-gold-hl transition-colors">
          View all →
        </Link>
      </div>
      {tasks.length === 0 ? (
        <div className="text-sm text-neutral-500 py-6 text-center">
          No tasks yet. Open <Link href="/jobs" className="text-gold underline">Work Packages</Link> to add tasks.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-neutral-500 border-b border-app-border">
              <tr>
                <th className="text-left py-2 font-normal">Project</th>
                <th className="text-left py-2 font-normal">Area</th>
                <th className="text-left py-2 font-normal">Owner</th>
                <th className="text-left py-2 font-normal">Due date</th>
                <th className="text-left py-2 font-normal">Status</th>
              </tr>
            </thead>
            <tbody>
              {tasks.slice(0, 5).map((t) => (
                <tr key={t.id} className="border-b border-app-border/40">
                  <td className="py-2 text-neutral-200">{t.project}</td>
                  <td className="py-2 text-neutral-300">{t.area}</td>
                  <td className="py-2 text-neutral-300">{t.owner}</td>
                  <td className="py-2 text-neutral-500">{t.due_date}</td>
                  <td className="py-2">
                    <span className={`inline-block text-[10px] px-1.5 py-0.5 rounded border ${statusColor(t.status)}`}>
                      {t.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}