"use client";

import { useState } from "react";
import {
  AltnexSettings,
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  clearSettings,
} from "@/lib/settings";
import { testSupabaseConnection } from "@/lib/supabaseSync";
import { syncStoreFromSupabase } from "@/lib/store";

export default function SettingsPanel() {
  const [settings, setSettings] = useState<AltnexSettings>(() => loadSettings());
  const [savedMsg, setSavedMsg] = useState("");
  const [supabaseTest, setSupabaseTest] = useState("");
  const [smTest, setSmTest] = useState("");
  const [syncing, setSyncing] = useState(false);

  function update<K extends keyof AltnexSettings>(key: K, value: AltnexSettings[K]) {
    setSettings((prev) => ({ ...prev, [key]: value }));
    setSavedMsg("");
  }

  function handleSave() {
    saveSettings(settings);
    setSavedMsg("Saved to this browser ✓");
  }

  function handleClear() {
    if (!confirm("Clear all API keys and Supabase settings from this browser?")) return;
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Settings & Integrations</h1>
        <p className="text-sm text-neutral-400 mt-1">
          Keys are stored only in this browser (localStorage) and sent only to your own ALTNEX serverless functions over HTTPS.
        </p>
      </div>

      <section className="bg-neutral-900 border border-neutral-800 rounded-lg p-4 space-y-3">
        <h2 className="font-semibold">☁️ Supabase Cloud Sync</h2>
        <p className="text-xs text-neutral-400">
          Optional. Once configured, module uploads write to both localStorage and your Supabase table, so the Command Center can sync across devices.
          First-time setup: open the SQL Editor in your Supabase project and run{" "}
          <code className="bg-neutral-800 px-1 rounded">supabase/schema.sql</code> from this repo. Idempotent — safe to re-run
          after future code updates.
        </p>

        <div className="grid grid-cols-1 gap-3">
          <div>
            <label className="text-xs text-neutral-400 block mb-1">
              Workspace ID — shared team secret. Anyone with this ID and your Supabase URL can read/write this workspace.
            </label>
            <div className="flex gap-2">
              <input
                value={settings.workspaceId}
                onChange={(e) => update("workspaceId", e.target.value)}
                placeholder="main"
                className="flex-1 bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm font-mono"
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
            <label className="text-xs text-neutral-400 block mb-1">Supabase Project URL</label>
            <input
              value={settings.supabaseUrl}
              onChange={(e) => update("supabaseUrl", e.target.value)}
              placeholder="https://xxxx.supabase.co"
              className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Supabase Anon / Public Key</label>
            <input
              type="password"
              value={settings.supabaseAnonKey}
              onChange={(e) => update("supabaseAnonKey", e.target.value)}
              placeholder="eyJ..."
              className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button onClick={handleSave} className="bg-blue-600 hover:bg-blue-500 px-3 py-1.5 rounded text-sm">
            Save Settings
          </button>
          <button onClick={handleTestSupabase} className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-3 py-1.5 rounded text-sm">
            Test Connection
          </button>
          <button onClick={handlePullSupabase} disabled={syncing} className="bg-neutral-800 hover:bg-neutral-700 border border-neutral-700 px-3 py-1.5 rounded text-sm disabled:opacity-40">
            {syncing ? "Syncing..." : "Sync Now (Pull/Push)"}
          </button>
        </div>
        {supabaseTest && <div className="text-xs text-neutral-300 bg-neutral-800 rounded px-2 py-1.5">{supabaseTest}</div>}
      </section>

      <section className="bg-neutral-900 border border-neutral-800 rounded-lg p-4 space-y-3">
        <h2 className="font-semibold">🚧 Street Manager API (Bring Your Own Key)</h2>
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
              className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">API Secret / Password (if issued by DfT)</label>
            <input
              type="password"
              value={settings.streetManagerSecret}
              onChange={(e) => update("streetManagerSecret", e.target.value)}
              className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
            />
          </div>
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Base URL (optional override; defaults to DfT sandbox)</label>
            <input
              value={settings.streetManagerBaseUrl}
              onChange={(e) => update("streetManagerBaseUrl", e.target.value)}
              placeholder="https://api.sandbox.streetmanager.dft.gov.uk/streetmanager"
              className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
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

      <section className="bg-neutral-900 border border-neutral-800 rounded-lg p-4 space-y-3">
        <h2 className="font-semibold">🤖 AI Co-Pilot LLM (Bring Your Own Key)</h2>
        <p className="text-xs text-neutral-400">
          Optional. Leave on "Rule-based" to use ALTNEX with zero keys. Choose Anthropic or OpenAI and paste your own key to enable free-form LLM answers; rule-based fallback still handles errors automatically.
        </p>

        <div className="grid grid-cols-1 gap-3">
          <div>
            <label className="text-xs text-neutral-400 block mb-1">Provider</label>
            <select
              value={settings.llmProvider}
              onChange={(e) => update("llmProvider", e.target.value as AltnexSettings["llmProvider"])}
              className="w-full bg-neutral-800 border border-neutral-700 rounded px-2 py-1.5 text-sm"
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

      <div className="flex flex-wrap gap-2 items-center">
        <button onClick={handleSave} className="bg-blue-600 hover:bg-blue-500 px-4 py-2 rounded text-sm font-medium">
          Save All Settings
        </button>
        <button onClick={handleClear} className="bg-neutral-800 hover:bg-red-900/50 border border-neutral-700 px-4 py-2 rounded text-sm">
          Clear Keys from Browser
        </button>
        {savedMsg && <span className="text-xs text-green-400">{savedMsg}</span>}
      </div>

      <section className="bg-neutral-900 border border-neutral-800 rounded-lg p-4 space-y-3">
        <h2 className="font-semibold">📬 Morning Brief Auto-Delivery</h2>
        <p className="text-xs text-neutral-400">
          Automated delivery runs on the Vercel server (Vercel Cron), not in this browser — the cron doesn't see localStorage, so it reads from Supabase using server-side env vars. Configure it once in your Vercel project → <span className="text-neutral-200">Settings → Environment Variables</span>:
        </p>
        <ul className="text-xs text-neutral-300 space-y-1 font-mono bg-neutral-950 border border-neutral-800 rounded p-3 break-all">
          <li>SUPABASE_URL = <span className="text-neutral-500">your Supabase project URL</span></li>
          <li>SUPABASE_ANON_KEY = <span className="text-neutral-500">your anon key</span></li>
          <li>WORKSPACE_ID = <span className="text-neutral-500">same as workspace ID above</span></li>
          <li>WEBHOOK_URL = <span className="text-neutral-500">https://discord.com/api/webhooks/…</span></li>
          <li>CRON_SECRET = <span className="text-neutral-500">any random string (recommended — secures the endpoint)</span></li>
        </ul>
        <p className="text-xs text-neutral-400">
          After adding env vars, redeploy (push any commit, or use Vercel → Deployments → Redeploy). Then hit{" "}
          <code className="bg-neutral-800 px-1 rounded">/api/morning-brief?dry=1</code> in a browser to preview
          the payload without sending — and <code className="bg-neutral-800 px-1 rounded">/api/morning-brief</code>{" "}
          to send now.
        </p>
        <p className="text-xs text-neutral-500">
          The scheduled job fires daily at <span className="text-neutral-300">07:30 UTC</span>. Discord and Slack
          webhooks auto-detect; anything else receives a generic JSON <code className="bg-neutral-800 px-1 rounded">&#123;"text": "…"&#125;</code> POST.
        </p>
      </section>

      <div className="text-xs text-neutral-500 bg-neutral-900/50 border border-neutral-800 rounded p-3">
        Security: ALTNEX stores keys only in this browser's localStorage. They are sent only to your own ALTNEX `/api/*` functions on Vercel over HTTPS, which call the third-party provider directly. Never commit keys to GitHub or put them in code files.
      </div>
    </div>
  );
}