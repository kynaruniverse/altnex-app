"use client";

import { useEffect, useState } from "react";
import {
  AltnexSettings,
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  clearSettings,
  buildSetupLink,
  parseSetupParams,
} from "@/lib/settings";
import { testSupabaseConnection } from "@/lib/supabaseSync";
import { syncStoreFromSupabase } from "@/lib/store";
import {
  WorkspaceConfig,
  loadWorkspaceConfig,
  saveWorkspaceConfig,
  DEFAULT_WORKSPACE_CONFIG,
  DEFAULT_OTDR_THRESHOLDS,
  TeamMember,
} from "@/lib/workspace";

export default function SettingsPanel() {
  const [settings, setSettings] = useState<AltnexSettings>(DEFAULT_SETTINGS);
  const [savedMsg, setSavedMsg] = useState("");
  const [supabaseTest, setSupabaseTest] = useState("");
  const [smTest, setSmTest] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [wsCfg, setWsCfg] = useState<WorkspaceConfig>(DEFAULT_WORKSPACE_CONFIG);
  const [newTeamName, setNewTeamName] = useState("");
  const [newTeamRole, setNewTeamRole] = useState("Build");
  const [newTeamCrew, setNewTeamCrew] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const saved = loadSettings();
    setSettings(saved);
    setWsCfg(loadWorkspaceConfig());
    const parsed = parseSetupParams(window.location.hash || window.location.search);
    if (parsed.workspaceId || parsed.supabaseUrl || parsed.supabaseAnonKey) {
      const merged: AltnexSettings = {
        ...saved,
        workspaceId: parsed.workspaceId ?? saved.workspaceId,
        supabaseUrl: parsed.supabaseUrl ?? saved.supabaseUrl,
        supabaseAnonKey: parsed.supabaseAnonKey ?? saved.supabaseAnonKey,
      };
      setSettings(merged);
      saveSettings(merged);
      setSavedMsg("Setup link loaded ✓. You're connected");
      window.history.replaceState({}, "", window.location.pathname);
    }
  }, []);

  function update<K extends keyof AltnexSettings>(key: K, value: AltnexSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setSavedMsg("");
  }

  function handleSave() {
    saveSettings(settings);
    saveWorkspaceConfig(wsCfg);
    setSavedMsg("Saved to this browser ✓");
  }

  function handleClear() {
    if (!confirm("Clear all API keys and cloud settings from this browser?")) return;
    clearSettings();
    setSettings(DEFAULT_SETTINGS);
    setSavedMsg("Keys cleared from this browser");
    setSupabaseTest("");
    setSmTest("");
  }

  async function handleTestSupabase() {
    saveSettings(settings);
    const res = await testSupabaseConnection();
    setSupabaseTest(res.message);
  }

  async function handlePullSupabase() {
    saveSettings(settings);
    setSyncing(true);
    const res = await syncStoreFromSupabase();
    setSupabaseTest(res.message);
    setSyncing(false);
  }

  async function handleCopySetupLink() {
    const url = buildSetupLink({
      workspaceId: settings.workspaceId,
      supabaseUrl: settings.supabaseUrl,
      supabaseAnonKey: settings.supabaseAnonKey,
    });
    await navigator.clipboard.writeText(url);
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2500);
  }

  async function handleTestStreetManager() {
    saveSettings(settings);
    setSmTest("Testing...");
    try {
      const res = await fetch("/api/street-manager", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "test",
          key: settings.streetManagerKey,
          secret: settings.streetManagerSecret,
          base_url: settings.streetManagerBaseUrl,
        }),
      });
      const data = await res.json();
      setSmTest(res.ok ? (data.message || "Credentials accepted ✓") : (data.error || "Test failed"));
    } catch (e) {
      setSmTest((e as Error).message);
    }
  }

  const canCopyLink = Boolean(
    settings.workspaceId.trim() && settings.supabaseUrl.trim() && settings.supabaseAnonKey.trim()
  );

  return (
    <div className="space-y-5 w-full max-w-5xl mx-auto px-0 sm:px-1">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Settings & Integrations</h1>
        <p className="text-sm text-neutral-400 mt-1">
          Keys are stored only in this browser and sent only to your own ALTNEX serverless functions over HTTPS.
        </p>
      </div>

      <section className="bg-app-card border border-app-border rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
        <h2 className="font-semibold">☁️ Cloud Sync</h2>
        <p className="text-xs text-neutral-400">
          Optional. Once configured, module uploads save to both this browser and cloud storage, so the Command Center can sync across devices.
          First-time setup: open the SQL Editor in your cloud project and run{" "}
          <code className="bg-neutral-800 px-1 rounded">supabase/schema.sql</code> from this repo. Idempotent, safe to re-run after future code updates.
        </p>

        <div className="grid grid-cols-1 gap-3">
          <div>
            <label className="text-xs text-neutral-400 block mb-1">
              Shared workspace key. Treat it like a password. Anyone with this key and the cloud details can read or write your team's data.
            </label>
            <div className="flex gap-2">
              <input
                value={settings.workspaceId}
                onChange={(e) => update("workspaceId", e.target.value)}
                placeholder="main"
                className="flex-1 min-w-0 min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm font-mono focus:border-amber-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => {
                  const id =
                    typeof crypto !== "undefined" && "randomUUID" in crypto
                      ? crypto.randomUUID().replace(/-/g, "")
                      : Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
                  update("workspaceId", id);
                }}
                className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-3 py-1.5 rounded text-sm whitespace-nowrap"
              >
                Generate
              </button>
            </div>
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Cloud URL</label>
            <input
              value={settings.supabaseUrl}
              onChange={(e) => update("supabaseUrl", e.target.value)}
              placeholder="https://xxxx.supabase.co"
              className="w-full min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Cloud access key</label>
            <input
              type="password"
              value={settings.supabaseAnonKey}
              onChange={(e) => update("supabaseAnonKey", e.target.value)}
              placeholder="eyJ..."
              className="w-full min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={handleSave} className="btn-gold-metallic min-h-11 px-4 py-2.5 rounded-lg text-sm">
            Save Settings
          </button>
          <button onClick={handleTestSupabase} className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-3 py-1.5 rounded text-sm">
            Test Connection
          </button>
          <button onClick={handlePullSupabase} disabled={syncing} className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-3 py-1.5 rounded text-sm disabled:opacity-40">
            {syncing ? "Syncing..." : "Sync Now (Pull/Push)"}
          </button>
          <button
            onClick={handleCopySetupLink}
            disabled={!canCopyLink}
            className="bg-emerald-700 hover:bg-emerald-600 disabled:opacity-40 px-3 py-1.5 rounded text-sm"
          >
            {linkCopied ? "✓ Link copied" : "🔗 Copy setup link for teammate"}
          </button>
        </div>
        {canCopyLink && (
          <p className="text-xs text-neutral-500">
            Setup link contains your workspace key (in the URL fragment, which is never sent to a server). Send over WhatsApp or a DM, not a public channel.
          </p>
        )}
        {supabaseTest && <div className="text-xs text-neutral-300 bg-neutral-800 rounded px-2 py-1.5">{supabaseTest}</div>}
      </section>

      <section className="bg-app-card border border-app-border rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
        <h2 className="font-semibold">🚧 Street Manager API (optional)</h2>
        <p className="text-xs text-neutral-400">
          Optional. CSV import remains fully functional without this. If you or a client has DfT Street Manager credentials, enter them here to let the backend call the live API on your behalf.
        </p>

        <div className="grid grid-cols-1 gap-3">
          <div>
            <label className="text-xs text-neutral-400 block mb-1">API Key / Token</label>
            <input
              type="password"
              value={settings.streetManagerKey}
              onChange={(e) => update("streetManagerKey", e.target.value)}
              className="w-full min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">API Secret / Password (if issued by DfT)</label>
            <input
              type="password"
              value={settings.streetManagerSecret}
              onChange={(e) => update("streetManagerSecret", e.target.value)}
              className="w-full min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Base URL (required for live fetch; DfT sandbox or production host)</label>
            <input
              value={settings.streetManagerBaseUrl}
              onChange={(e) => update("streetManagerBaseUrl", e.target.value)}
              placeholder="https://api.sandbox.manage-roadworks.service.gov.uk"
              className="w-full min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={handleTestStreetManager} className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-3 py-1.5 rounded text-sm">
            Test Street Manager Credentials
          </button>
        </div>
        {smTest && <div className="text-xs text-neutral-300 bg-neutral-800 rounded px-2 py-1.5">{smTest}</div>}
      </section>

      <section className="bg-app-card border border-app-border rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
        <h2 className="font-semibold">🤖 AI assistant (optional)</h2>
        <p className="text-xs text-neutral-400">
          Optional. Leave on "Rule-based" to use ALTNEX with zero keys. Choose Anthropic or OpenAI and paste your own key to enable free-form LLM answers; rule-based fallback still handles errors automatically.
        </p>

        <div className="grid grid-cols-1 gap-3">
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Provider</label>
            <select
              value={settings.llmProvider}
              onChange={(e) => update("llmProvider", e.target.value as AltnexSettings["llmProvider"])}
              className="w-full min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            >
              <option value="none">Rule-based (no key, default)</option>
              <option value="anthropic">Anthropic (Claude)</option>
              <option value="openai">OpenAI</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">API Key</label>
            <input
              type="password"
              value={settings.llmApiKey}
              onChange={(e) => update("llmApiKey", e.target.value)}
              disabled={settings.llmProvider === "none"}
              placeholder={settings.llmProvider === "none" ? "Disabled for rule-based mode" : "Paste your own API key"}
              className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm disabled:opacity-50"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Model (optional)</label>
            <input
              value={settings.llmModel}
              onChange={(e) => update("llmModel", e.target.value)}
              disabled={settings.llmProvider === "none"}
              placeholder={settings.llmProvider === "anthropic" ? "claude-sonnet-4-5" : "gpt-4o-mini"}
              className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm disabled:opacity-50"
            />
          </div>
        </div>
      </section>

      <section className="bg-app-card border border-app-border rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
        <h2 className="font-semibold">🎯 Workspace, Targets &amp; OTDR Thresholds</h2>
        <p className="text-xs text-neutral-400">
          Project and sector targets plus client OTDR testing thresholds. Defaults follow Liam's client spec section 3.10 (splice 0.30 dB, connector 0.50 dB, splitter 11.0 dB, cable 0.25 dB/km, budget 23.0 dB).
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Project name</label>
            <input
              value={wsCfg.projectName}
              onChange={(e) => setWsCfg({ ...wsCfg, projectName: e.target.value })}
              className="w-full min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Area / sector name</label>
            <input
              value={wsCfg.areaName}
              onChange={(e) => setWsCfg({ ...wsCfg, areaName: e.target.value })}
              className="w-full min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Project target THP (700)</label>
            <input
              type="number"
              value={wsCfg.projectTargetThp}
              onChange={(e) => setWsCfg({ ...wsCfg, projectTargetThp: Number(e.target.value) || 0 })}
              className="w-full min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Sector target THP (Eltisley 191)</label>
            <input
              type="number"
              value={wsCfg.sectorTargetThp}
              onChange={(e) => setWsCfg({ ...wsCfg, sectorTargetThp: Number(e.target.value) || 0 })}
              className="w-full min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          <div>
            <label className="text-xs text-neutral-500 block mb-1">Splice dB</label>
            <input
              type="number" step="0.01"
              value={wsCfg.otdrThresholds.splice_max_db}
              onChange={(e) => setWsCfg({ ...wsCfg, otdrThresholds: { ...wsCfg.otdrThresholds, splice_max_db: Number(e.target.value) || 0 } })}
              className="w-full min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-500 block mb-1">Connector dB</label>
            <input
              type="number" step="0.01"
              value={wsCfg.otdrThresholds.connector_max_db}
              onChange={(e) => setWsCfg({ ...wsCfg, otdrThresholds: { ...wsCfg.otdrThresholds, connector_max_db: Number(e.target.value) || 0 } })}
              className="w-full min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-500 block mb-1">Splitter dB</label>
            <input
              type="number" step="0.1"
              value={wsCfg.otdrThresholds.splitter_max_db}
              onChange={(e) => setWsCfg({ ...wsCfg, otdrThresholds: { ...wsCfg.otdrThresholds, splitter_max_db: Number(e.target.value) || 0 } })}
              className="w-full min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-500 block mb-1">Cable dB/km</label>
            <input
              type="number" step="0.01"
              value={wsCfg.otdrThresholds.cable_loss_max_db_km}
              onChange={(e) => setWsCfg({ ...wsCfg, otdrThresholds: { ...wsCfg.otdrThresholds, cable_loss_max_db_km: Number(e.target.value) || 0 } })}
              className="w-full min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-500 block mb-1">Budget dB</label>
            <input
              type="number" step="0.5"
              value={wsCfg.otdrThresholds.budget_max_db}
              onChange={(e) => setWsCfg({ ...wsCfg, otdrThresholds: { ...wsCfg.otdrThresholds, budget_max_db: Number(e.target.value) || 0 } })}
              className="w-full min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
            />
          </div>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setWsCfg({ ...wsCfg, otdrThresholds: { ...DEFAULT_OTDR_THRESHOLDS } })}
            className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-3 py-1.5 rounded text-xs"
          >
            Reset OTDR thresholds to client spec
          </button>
        </div>

        <div className="pt-2 border-t border-neutral-800 space-y-2">
          <div className="text-xs font-medium text-neutral-300">Stage dates (Plan / Design / Build / Test / Activate)</div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {(["plan", "design", "build", "test", "activate"] as const).map((k) => (
              <div key={k}>
                <label className="text-[10px] uppercase text-neutral-500 block mb-1">{k}</label>
                <input
                  type="date"
                  value={wsCfg.stages[k] ?? ""}
                  onChange={(e) => setWsCfg({ ...wsCfg, stages: { ...wsCfg.stages, [k]: e.target.value || undefined } })}
                  className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-xs"
                />
              </div>
            ))}
          </div>
        </div>
      </section>
      
      <section className="bg-app-card border border-app-border rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
        <h2 className="font-semibold">👷 Teams &amp; Crews</h2>
        <p className="text-xs text-neutral-400">
          Feeds Teams Active and Resource Allocation on the Dashboard. Roles: Build, Survey, Design, Test, Cabling.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            value={newTeamName}
            onChange={(e) => setNewTeamName(e.target.value)}
            placeholder="Team / crew name"
            className="flex-1 min-w-[120px] bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
          />
          <select
            value={newTeamRole}
            onChange={(e) => setNewTeamRole(e.target.value)}
            className="min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
          >
            {["Build", "Survey", "Design", "Test", "Cabling"].map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <input
            value={newTeamCrew}
            onChange={(e) => setNewTeamCrew(e.target.value)}
            placeholder="Crew / ref (optional)"
            className="w-32 min-h-11 bg-neutral-800 border border-neutral-700 rounded-lg px-3 py-2 text-sm focus:border-amber-500 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => {
              if (!newTeamName.trim()) return;
              const t: TeamMember = {
                id: `team-${Date.now()}`,
                name: newTeamName.trim(),
                role: newTeamRole,
                crew: newTeamCrew.trim(),
              };
              setWsCfg({ ...wsCfg, teams: [...wsCfg.teams, t] });
              setNewTeamName("");
              setNewTeamCrew("");
            }}
            className="bg-blue-600 hover:bg-blue-500 px-3 py-1.5 rounded text-sm"
          >
            Add team
          </button>
        </div>
        {wsCfg.teams.length > 0 ? (
          <div className="space-y-1">
            {wsCfg.teams.map((t) => (
              <div key={t.id} className="flex items-center justify-between gap-3 text-xs bg-neutral-800 border border-neutral-700 rounded-xl px-3 py-3">
                <span>{t.name} · {t.role}{t.crew ? ` · ${t.crew}` : ""}</span>
                <button
                  type="button"
                  onClick={() => setWsCfg({ ...wsCfg, teams: wsCfg.teams.filter((x) => x.id !== t.id) })}
                  className="text-red-400 hover:text-red-300"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-xs text-neutral-500">No teams yet. Add crews above, then tap Save All Settings.</div>
        )}
      </section>

      <section className="bg-app-card border border-app-border rounded-2xl p-4 sm:p-5 space-y-4 shadow-sm">
        <h2 className="font-semibold">📬 Morning Brief Auto-Delivery</h2>
        <p className="text-xs text-neutral-400">
          Automated delivery runs on the Vercel server (Vercel Cron), not in this browser. the cron doesn't see localStorage, so it reads from cloud storage using server-side env vars. Configure once in your Vercel project → <span className="text-neutral-200">Settings → Environment Variables</span>:
        </p>
        <ul className="text-xs text-neutral-300 space-y-1 font-mono bg-neutral-950 border border-neutral-800 rounded p-3 break-all">
          <li>SUPABASE_URL = <span className="text-neutral-500">your cloud project URL</span></li>
          <li>SUPABASE_ANON_KEY = <span className="text-neutral-500">your cloud access key</span></li>
          <li>WORKSPACE_ID = <span className="text-neutral-500">same as workspace key above</span></li>
          <li>WEBHOOK_URL = <span className="text-neutral-500">https://discord.com/api/webhooks/…</span></li>
          <li>CRON_SECRET = <span className="text-neutral-500">any random string (recommended, secures the endpoint)</span></li>
        </ul>
      </section>

      <div className="flex flex-wrap gap-2 items-center">
        <button onClick={handleSave} className="btn-gold-metallic min-h-11 px-5 py-2.5 rounded-lg text-sm font-medium">
          Save All Settings
        </button>
        <button onClick={handleClear} className="bg-neutral-800 hover:bg-red-900/50 border border-neutral-700 px-4 py-2 rounded text-sm">
          Clear Keys from Browser
        </button>
        {savedMsg && <span className="text-xs text-green-400">{savedMsg}</span>}
      </div>

      <div className="text-xs text-neutral-500 bg-neutral-900/50 border border-neutral-800 rounded p-3">
        Security: ALTNEX stores keys only in this browser's localStorage. They are sent only to your own ALTNEX `/api/*` functions on Vercel over HTTPS, which call the third-party provider directly. Never commit keys to GitHub or put them in code files.
      </div>
    </div>
  );
}