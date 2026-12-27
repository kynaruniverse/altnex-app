"use client";
import { useRef, useState } from "react";
import { parseFile, samplePremises } from "@/lib/geojsonParser";
import { PremiseFeature } from "@/types";

interface Props {
  fileName: string;
  featureCount: number;
  onParsed: (fileName: string, features: PremiseFeature[]) => void;
  onClear: () => void;
}

export default function QgisUploader({ fileName, featureCount, onParsed, onClear }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string>("");

  async function handleFile(file: File) {
    setError("");
    try {
      const text = await file.text();
      const features = parseFile(file.name, text);
      onParsed(file.name, features);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="bg-app-card border border-app-border rounded-lg p-4 space-y-3">
      <h2 className="text-lg font-semibold">QGIS Layer Upload</h2>
      <p className="text-xs text-neutral-400">
        Upload exported QGIS layer (.geojson, .json, .csv, or .txt) containing completed premise feature points.
      </p>

      {!fileName ? (
        <div
          className="border-2 border-dashed border-app-border rounded-lg p-8 text-center cursor-pointer hover:border-gold/50 transition"
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files[0];
            if (f) handleFile(f);
          }}
        >
          <div className="text-4xl mb-2">📁</div>
          <div className="text-sm">Click or drag file here</div>
          <div className="text-xs text-neutral-500 mt-1">.geojson · .json · .csv · .txt</div>
        </div>
      ) : (
        <div className="bg-app-bg border border-app-border rounded-md p-3 flex justify-between items-center">
          <div>
            <div className="text-sm font-medium break-all">{fileName}</div>
            <div className="text-xs text-neutral-400">{featureCount} feature{featureCount === 1 ? "" : "s"} parsed</div>
          </div>
          <button
            onClick={() => { onClear(); if (inputRef.current) inputRef.current.value = ""; }}
            className="text-xs text-red-400 hover:text-red-300"
          >
            Remove
          </button>
        </div>
      )}

      {!fileName && (
        <>
          <div className="text-xs text-neutral-500 text-center">or</div>
          <button
            onClick={() => onParsed("example.geojson", samplePremises())}
            className="w-full bg-app-bg hover:bg-neutral-900 border border-app-border rounded-md py-2 text-sm transition-colors"
          >
            Try with example (3 premises)
          </button>
        </>
      )}

      {error && (
        <div className="text-xs text-red-400 bg-red-950/40 border border-red-900 rounded px-2 py-1.5">
          {error}
        </div>
      )}

      <input
        ref={inputRef}
        type="file"
        accept=".geojson,.json,.csv,.txt,application/json,text/csv,text/plain"
        className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }}
      />
    </div>
  );
}