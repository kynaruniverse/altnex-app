"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import type { ComponentType } from "react";
import {
  House,
  ChartLineUp,
  TrafficCone,
  Waveform,
  ClipboardText,
  DeviceMobile,
  MapTrifold,
  Folder,
  UsersThree,
  Handshake,
  Sparkle,
  PresentationChart,
  GearSix,
  MagnifyingGlass,
  Question,
  List,
  MapPin,
  CaretDown,
} from "@phosphor-icons/react";
import { loadWorkspaceConfig, WorkspaceConfig, DEFAULT_WORKSPACE_CONFIG } from "@/lib/workspace";

type IconType = ComponentType<any>;

type NavItem = { href: string; label: string; icon: IconType };

const DELIVERY: NavItem[] = [
  { href: "/", label: "Dashboard", icon: House },
  { href: "/thp", label: "THP Progress", icon: ChartLineUp },
  { href: "/permit-sentinel", label: "Permit Sentinel", icon: TrafficCone },
  { href: "/otdr-auditor", label: "OTDR Audit", icon: Waveform },
  { href: "/jobs", label: "Work Packages", icon: ClipboardText },
  { href: "/field", label: "Field View", icon: DeviceMobile },
  { href: "/build-plan", label: "Build Plan", icon: MapTrifold },
];

const OPERATIONS: NavItem[] = [
  { href: "/projects", label: "Projects", icon: Folder },
  { href: "/field-teams", label: "Field Teams", icon: UsersThree },
  { href: "/contractors", label: "Contractors", icon: Handshake },
];

const INTELLIGENCE: NavItem[] = [
  { href: "/ai-assistant", label: "AI Assistant", icon: Sparkle },
  { href: "/reports", label: "Reports", icon: PresentationChart },
];

function NavLink({ item, active, onClick }: { item: NavItem; active: boolean; onClick?: () => void }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      onClick={onClick}
      className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors border ${
        active
          ? "bg-gold/15 text-gold font-medium border-gold/30"
          : "text-neutral-400 hover:text-neutral-100 hover:bg-white/[0.03] border-transparent"
      }`}
    >
      <Icon size={16} weight={active ? "regular" : "light"} />
      <span>{item.label}</span>
    </Link>
  );
}

function BrandMark() {
  return (
    <svg viewBox="0 0 40 40" className="w-9 h-9 shrink-0" fill="none" aria-hidden="true">
      <path d="M20 8L32 32" stroke="#D4A24E" strokeWidth="2" strokeLinecap="round" />
      <path d="M20 8L8 32" stroke="#D4A24E" strokeWidth="2" strokeLinecap="round" />
      <path d="M13 24H27" stroke="#D4A24E" strokeWidth="2" strokeLinecap="round" />
      <path d="M4 36L36 4" stroke="#F5C871" strokeWidth="2" strokeLinecap="round" />
    </svg>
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
      <Link href="/" className="flex items-center gap-3 px-4 py-5 border-b border-app-border">
        <BrandMark />
        <div>
          <div className="font-semibold tracking-tight leading-none text-neutral-100 text-[15px]">ALTNEX</div>
          <div className="text-[10px] text-neutral-500 mt-1 uppercase tracking-wider">FTTP Operations</div>
        </div>
      </Link>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        <div>
          <div className="px-3 text-[10px] uppercase tracking-wider text-neutral-500 font-medium mb-2">Delivery</div>
          <div className="space-y-0.5">
            {DELIVERY.map((item) => (
              <NavLink key={item.href} item={item} active={isActive(item.href)} onClick={() => setOpen(false)} />
            ))}
          </div>
        </div>
        <div>
          <div className="px-3 text-[10px] uppercase tracking-wider text-neutral-500 font-medium mb-2">Operations</div>
          <div className="space-y-0.5">
            {OPERATIONS.map((item) => (
              <NavLink key={item.href} item={item} active={isActive(item.href)} onClick={() => setOpen(false)} />
            ))}
          </div>
        </div>
        <div>
          <div className="px-3 text-[10px] uppercase tracking-wider text-neutral-500 font-medium mb-2">Intelligence</div>
          <div className="space-y-0.5">
            {INTELLIGENCE.map((item) => (
              <NavLink key={item.href} item={item} active={isActive(item.href)} onClick={() => setOpen(false)} />
            ))}
          </div>
        </div>
      </nav>

      <div className="px-3 py-3 border-t border-app-border">
        <NavLink
          item={{ href: "/settings", label: "Settings", icon: GearSix }}
          active={isActive("/settings")}
          onClick={() => setOpen(false)}
        />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-app-bg text-neutral-100">
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:w-60 lg:flex lg:flex-col border-r border-app-border bg-app-card">
        {sidebar}
      </aside>

      {open && (
        <div className="lg:hidden fixed inset-0 z-[1000] flex">
          <div className="absolute inset-0 bg-black/70" onClick={() => setOpen(false)} />
          <aside className="relative z-[1001] w-64 max-w-[80%] bg-app-card border-r border-app-border flex flex-col">
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-60 flex flex-col min-h-screen">
        <header className="sticky top-0 z-30 border-b border-app-border bg-app-bg/90 backdrop-blur-md">
          <div className="px-4 py-3 flex items-center gap-3">
            <button
              onClick={() => setOpen(true)}
              className="lg:hidden text-neutral-300 hover:text-neutral-100 p-1.5 -ml-1.5 rounded-md hover:bg-app-card transition-colors"
              aria-label="Open menu"
            >
              <List size={20} weight="regular" />
            </button>

            <div className="lg:hidden font-semibold tracking-tight">ALTNEX</div>

            <div className="hidden md:flex items-center gap-2 ml-2">
              <span className="text-xs text-neutral-500">Project area</span>
              <div className="flex items-center gap-1.5 bg-app-card border border-app-border rounded-md pl-2.5 pr-1.5 py-1.5">
                <MapPin size={14} weight="regular" className="text-gold shrink-0" />
                <select
                  id="project-area"
                  aria-label="Project area"
                  className="bg-transparent border-0 text-sm text-neutral-100 focus:outline-none pr-1 appearance-none cursor-pointer"
                  defaultValue="current"
                >
                  <option value="current" className="bg-app-card text-neutral-100">
                    {wsCfg.projectName} · {wsCfg.areaName}
                  </option>
                </select>
                <CaretDown size={12} weight="regular" className="text-neutral-500 pointer-events-none" />
              </div>
            </div>

            <div className="flex-1" />

            <div className="hidden md:block relative">
              <MagnifyingGlass
                size={14}
                weight="regular"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-500 pointer-events-none"
              />
              <input
                type="text"
                placeholder="Search projects, sites, tasks..."
                className="bg-app-card border border-app-border rounded-md pl-9 pr-14 py-2 text-sm text-neutral-200 w-72 focus:outline-none focus:border-gold/40 transition-colors"
              />
              <kbd className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-neutral-500 bg-neutral-900 border border-neutral-800 px-1.5 py-0.5 rounded font-mono pointer-events-none">
                ⌘K
              </kbd>
            </div>

            <Link
              href="/settings"
              className="text-neutral-400 hover:text-neutral-100 p-2 rounded-md hover:bg-app-card transition-colors"
              aria-label="Help and settings"
            >
              <Question size={16} weight="regular" />
            </Link>

            <button
              className="w-9 h-9 rounded-full bg-gold/15 border border-gold/40 flex items-center justify-center text-xs font-semibold text-gold hover:bg-gold/20 transition-colors"
              aria-label="Account"
            >
              N
            </button>
          </div>
        </header>

        <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-6">{children}</main>
      </div>
    </div>
  );
}