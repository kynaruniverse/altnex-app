export default function Navbar() {
  return (
    <nav className="border-b border-neutral-800 bg-neutral-900/70 backdrop-blur sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 bg-gradient-to-br from-blue-500 to-cyan-400 rounded-md flex items-center justify-center font-bold text-neutral-950">
            A
          </div>
          <div>
            <div className="font-bold tracking-tight leading-none">ALTNEX</div>
            <div className="text-[11px] text-neutral-400 mt-0.5">FTTP Project Intelligence</div>
          </div>
        </div>
        <div className="text-xs text-neutral-500">Phase 1 · QGIS THP Engine</div>
      </div>
    </nav>
  );
}