"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { loadMapData, EMPTY_MAP_DATA, MapData, summariseSurveyPlanning } from "@/lib/mapData";

export default function SurveyPlanningCard() {
  const [mapData, setMapData] = useState<MapData>(EMPTY_MAP_DATA);

  useEffect(() => {
    const reload = () => setMapData(loadMapData());
    reload();
    window.addEventListener("storage", reload);
    return () => window.removeEventListener("storage", reload);
  }, []);

  const summary = useMemo(() => summariseSurveyPlanning(mapData), [mapData]);

  if (!mapData.source) return null;

  if (!summary.hasData) {
    return (
      <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4">
        <h2 className="font-semibold">Survey &amp; Planning</h2>
        <p className="text-xs text-neutral-500 mt-1">
          No survey, wayleave or PIA layers in the imported GeoPackage. Open{" "}
          <Link href="/build-plan" className="text-gold underline">
            Build Plan
          </Link>
          , re-import and tick those layers.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-neutral-900 border border-neutral-800 rounded-xl p-4 space-y-3">
      <div className="flex justify-between items-center">
        <h2 className="font-semibold">Survey &amp; Planning</h2>
        <span className="text-[10px] text-neutral-500">from GeoPackage baseline</span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <Tile label="Survey items" value={summary.survey_total} />
        <Tile label="Wayleave items" value={summary.wayleave_total} />
        <Tile label="PIA items" value={summary.pia_total} />
        <Tile label="Utilities risks" value={summary.utility_risks} />
      </div>

      {summary.by_layer.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer text-neutral-400 hover:text-neutral-200">
            By layer ({summary.by_layer.length})
          </summary>
          <div className="mt-2 space-y-1">
            {summary.by_layer.slice(0, 12).map((l) => (
              <div
                key={`${l.layer}|${l.kind}`}
                className="flex justify-between bg-neutral-950 border border-neutral-800 rounded px-2 py-1"
              >
                <span className="text-neutral-300 truncate">{l.layer}</span>
                <span className="text-neutral-500 ml-2 shrink-0">{l.count}</span>
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="bg-neutral-950 border border-neutral-800 rounded p-2">
      <div className="text-[10px] uppercase tracking-wide text-neutral-500">{label}</div>
      <div className="text-lg font-bold mt-0.5">{value.toLocaleString()}</div>
    </div>
  );
}