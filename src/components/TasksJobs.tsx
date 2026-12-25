"use client";
import { useEffect, useState } from "react";
import { TaskItem, TaskStatus, loadTasks, saveTasks, newTaskId, SAMPLE_TASKS } from "@/lib/tasks";
import { loadWorkspaceConfig } from "@/lib/workspace";

const STATUSES: TaskStatus[] = ["Planned", "On track", "In progress", "At risk", "Complete"];

function dedupeById<T extends { id: string }>(arr: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const x of arr) {
    if (seen.has(x.id)) continue;
    seen.add(x.id);
    out.push(x);
  }
  return out;
}

export default function TasksJobs() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [title, setTitle] = useState("");
  const [project, setProject] = useState("");
  const [area, setArea] = useState("");
  const [owner, setOwner] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [status, setStatus] = useState<TaskStatus>("Planned");
  const [workPackage, setWorkPackage] = useState("");

  useEffect(() => {
    const reload = () => {
      const cfg = loadWorkspaceConfig();
      setProject(cfg.projectName);
      setArea(cfg.areaName);
      setTasks(dedupeById(loadTasks()));
    };
    reload();
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);

  function persist(next: TaskItem[]) {
    setTasks(next);
    saveTasks(next);
  }

  function addTask() {
    if (!title.trim()) return;
    const task: TaskItem = {
      id: newTaskId(),
      title: title.trim(),
      project: project.trim() || "Project",
      area: area.trim() || "Area",
      owner: owner.trim() || "Unassigned",
      due_date: dueDate || new Date().toISOString().split("T")[0],
      status,
      work_package: workPackage.trim() || undefined,
      created_at: new Date().toISOString(),
    };
    persist([task, ...tasks]);
    setTitle("");
    setOwner("");
    setWorkPackage("");
  }

  function updateStatus(id: string, nextStatus: TaskStatus) {
    persist(tasks.map((t) => (t.id === id ? { ...t, status: nextStatus } : t)));
  }

  function removeTask(id: string) {
    persist(tasks.filter((t) => t.id !== id));
  }

  function loadSamples() {
    const existing = new Set(tasks.map((t) => t.id));
    const fresh = SAMPLE_TASKS.filter((t) => !existing.has(t.id));
    if (fresh.length === 0) return;
    persist([...fresh, ...tasks]);
  }

  const canLoadSamples = SAMPLE_TASKS.some((s) => !tasks.some((t) => t.id === s.id));

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-start flex-wrap gap-3">
        <div>
          <h2 className="text-lg font-semibold">Tasks</h2>
          <p className="text-sm text-neutral-400 mt-1">
            Light tasks linked to work packages. Full work packages and daily progress are in the other tabs.
          </p>
        </div>
        <button
          onClick={loadSamples}
          disabled={!canLoadSamples}
          className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 disabled:opacity-40 px-3 py-1.5 rounded text-sm"
        >
          {canLoadSamples ? "Load sample tasks" : "Samples loaded"}
        </button>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4 space-y-3">
        <h2 className="font-semibold">Add task / job</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Task title (e.g. Civils duct clearance)"
            className="sm:col-span-2 lg:col-span-3 bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
          />
          <input
            value={project}
            onChange={(e) => setProject(e.target.value)}
            placeholder="Project"
            className="bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
          />
          <input
            value={area}
            onChange={(e) => setArea(e.target.value)}
            placeholder="Area / sector"
            className="bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
          />
          <input
            value={owner}
            onChange={(e) => setOwner(e.target.value)}
            placeholder="Owner"
            className="bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
          />
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
          />
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as TaskStatus)}
            className="bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
          >
            {STATUSES.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <input
            value={workPackage}
            onChange={(e) => setWorkPackage(e.target.value)}
            placeholder="Work package ref (optional)"
            className="bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
          />
        </div>
        <button
          onClick={addTask}
          disabled={!title.trim()}
          className="bg-gold hover:bg-amber-400 text-neutral-950 disabled:opacity-40 px-4 py-2 rounded text-sm font-medium"
        >
          Add task
        </button>
      </div>

      <div className="bg-neutral-900 border border-neutral-800 rounded-lg p-4">
        <h2 className="font-semibold mb-3">Tasks ({tasks.length})</h2>
        {tasks.length === 0 ? (
          <div className="text-sm text-neutral-500 py-6 text-center">
            No tasks yet. Add one above or tap Load sample tasks.
          </div>
        ) : (
          <div className="space-y-2">
            {tasks.map((t) => (
              <div key={t.id} className="border border-neutral-800 rounded-lg p-3 space-y-2">
                <div className="flex justify-between items-start gap-2">
                  <div>
                    <div className="font-medium text-sm">{t.title}</div>
                    <div className="text-xs text-neutral-500 mt-0.5">
                      {t.project} · {t.area} · Owner {t.owner} · Due {t.due_date}
                      {t.work_package ? ` · ${t.work_package}` : ""}
                    </div>
                  </div>
                  <button
                    onClick={() => removeTask(t.id)}
                    className="text-xs text-red-400 hover:text-red-300"
                  >
                    Delete
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {STATUSES.map((s) => (
                    <button
                      key={s}
                      onClick={() => updateStatus(t.id, s)}
                      className={`px-2 py-0.5 rounded text-[11px] border ${
                        t.status === s
                          ? "bg-gold/15 border-gold/50 text-gold"
                          : "bg-neutral-950 border-neutral-800 text-neutral-400 hover:text-neutral-200"
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}