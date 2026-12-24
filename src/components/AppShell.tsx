"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { loadWorkspaceConfig, WorkspaceConfig, DEFAULT_WORKSPACE_CONFIG } from "@/lib/workspace";

type NavItem = { href: string; label: string; icon: string };

const DELIVERY: NavItem[] = [
  { href: "/", label: "Dashboard", icon: "🏠" },
  { href: "/thp", label: "THP Progress", icon: "📊" },
  { href: "/permit-sentinel", label: "Permit Sentinel", icon: "🚧" },
  { href: "/otdr-auditor", label: "OTDR Audit", icon: "🔍" },
  { href: "/jobs", label: "Work Packages", icon: "📋" },
  { href: "/field", label: "Field View", icon: "📱" },
  { href: "/build-plan", label: "Build Plan", icon: "🗺️" },
];

const OPERATIONS: NavItem[] = [
  { href: "/projects", label: "Projects", icon: "📁" },
  { href: "/field-teams", label: "Field Teams", icon: "👷" },
  { href: "/contractors", label: "Contractors", icon: "🤝" },
];

const INTELLIGENCE: NavItem[] = [
  { href: "/ai-assistant", label: "AI Assistant", icon: "✨" },
  { href: "/reports", label: "Reports", icon: "📈" },
];

function NavLink({ item, active, onClick }: { item: NavItem; active: boolean; onClick?: () => void }) {
  return (
    <Link
      href={item.href}
      onClick={onClick}
      className={`flex items-center gap-3 px-3 py-2 rounded text-sm transition ${
        active
          ? "bg-neutral-800 text-gold font-medium"
          : "text-neutral-400 hover:text-neutral-100 hover:bg-neutral-800/60"
      }`}
    >
      <span className="text-base leading-none">{item.icon}</span>
      <span>{item.label}</span>
    </Link>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [wsCfg, setWsCfg] = useState<WorkspaceConfig>(DEFAULT_WORKSPACE_CONFIG);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    setWsCfg(loadWorkspaceConfig());
    const onStorage = () => setWsCfg(loadWorkspaceConfig());
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  function isActive(href: string) {
    if (href === "/") return pathname === "/" || pathname === "/command-center";
    return pathname === href || pathname.startsWith(href + "/");
  }

  const sidebar = (
    <div className="flex flex-col h-full">
      <Link href="/" className="flex items-center gap-3 px-4 py-4 border-b border-neutral-800">
        <div className="w-9 h-9 rounded-md bg-gradient-to-br from-gold to-amber-600 flex items-center justify-center font-bold text-neutral-950">
          A
        </div>
        <div>
          <div className="font-bold tracking-tight leading-none text-neutral-100">ALTNEX</div>
          <div className="text-[10px] text-neutral-500 mt-0.5 uppercase tracking-wide">FTTP Operations</div>
        </div>
      </Link>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
        <div>
          <div className="px-3 text-[10px] uppercase tracking-wider text-neutral-500 mb-2">Delivery</div>
          <div className="space-y-1">
            {DELIVERY.map((item) => (
              <NavLink key={item.href} item={item} active={isActive(item.href)} onClick={() => setOpen(false)} />
            ))}
          </div>
        </div>
        <div>
          <div className="px-3 text-[10px] uppercase tracking-wider text-neutral-500 mb-2">Operations</div>
          <div className="space-y-1">
            {OPERATIONS.map((item) => (
              <NavLink key={item.href} item={item} active={isActive(item.href)} onClick={() => setOpen(false)} />
            ))}
          </div>
        </div>
        <div>
          <div className="px-3 text-[10px] uppercase tracking-wider text-neutral-500 mb-2">Intelligence</div>
          <div className="space-y-1">
            {INTELLIGENCE.map((item) => (
              <NavLink key={item.href} item={item} active={isActive(item.href)} onClick={() => setOpen(false)} />
            ))}
          </div>
        </div>
      </nav>

      <div className="px-3 py-3 border-t border-neutral-800">
        <NavLink
          item={{ href: "/settings", label: "Settings", icon: "⚙️" }}
          active={isActive("/settings")}
          onClick={() => setOpen(false)}
        />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100">
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:w-56 lg:flex lg:flex-col border-r border-neutral-800 bg-neutral-900/50">
        {sidebar}
      </aside>

      {open && (
        <div className="lg:hidden fixed inset-0 z-[1000] flex">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="relative z-[1001] w-64 max-w-[80%] bg-neutral-900 border-r border-neutral-800 flex flex-col">
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-56 flex flex-col min-h-screen">
        <header className="sticky top-0 z-30 border-b border-neutral-800 bg-neutral-950/90 backdrop-blur">
          <div className="px-4 py-3 flex items-center gap-3">
            <button
              onClick={() => setOpen(true)}
              className="lg:hidden text-neutral-300 hover:text-neutral-100 p-1.5 -ml-1.5 rounded hover:bg-neutral-800"
              aria-label="Open menu"
            >
              ☰
            </button>

            <div className="lg:hidden font-bold tracking-tight">ALTNEX</div>

            <div className="hidden md:flex items-center gap-2 ml-2">
              <label className="text-xs text-neutral-500" htmlFor="project-area">
                Project area
              </label>
              <select
                id="project-area"
                className="bg-neutral-900 border border-neutral-700 rounded px-2 py-1.5 text-sm text-neutral-200"
                defaultValue="current"
              >
                <option value="current">
                  {wsCfg.projectName} · {wsCfg.areaName}
                </option>
              </select>
            </div>

            <div className="flex-1" />

            <div className="hidden md:flex items-center relative">
              <span className="absolute left-2.5 text-neutral-500 text-sm">🔍</span>
              <input
                type="text"
                placeholder="Search projects, sites, tasks..."
                className="bg-neutral-900 border border-neutral-800 rounded pl-8 pr-3 py-1.5 text-sm text-neutral-200 w-64 focus:outline-none focus:border-neutral-600"
              />
            </div>

            <Link
              href="/settings"
              className="text-neutral-400 hover:text-neutral-100 px-2 py-1.5 rounded hover:bg-neutral-800 text-sm"
              aria-label="Help and settings"
            >
              ?
            </Link>

            <div className="w-8 h-8 rounded-full bg-neutral-800 border border-neutral-700 flex items-center justify-center text-xs font-medium text-neutral-200">
              N
            </div>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-6">{children}</main>
      </div>
    </div>
  );
}