import { NextRequest, NextResponse } from "next/server";
import { generateBriefing } from "@/lib/briefing";
import { StoreSchema } from "@/lib/store";
import { buildWebhookPayload } from "@/lib/webhook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function fetchSnapshots(
  url: string,
  anonKey: string,
  workspaceId: string
): Promise<StoreSchema> {
  const res = await fetch(
    `${url.replace(/\/$/, "")}/rest/v1/altnex_snapshots?workspace_id=eq.${encodeURIComponent(workspaceId)}&select=module,data,updated_at`,
    {
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        "X-Workspace-Id": workspaceId,
      },
    }
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Supabase fetch HTTP ${res.status}: ${detail.slice(0, 200)}`);
  }
  const rows = (await res.json()) as Array<{
    module: string;
    data: any;
    updated_at: string;
  }>;
  const store: StoreSchema = { thp: null, otdr: null, permits: null };
  for (const row of rows) {
    if (row.module === "thp") store.thp = row.data;
    else if (row.module === "otdr") store.otdr = row.data;
    else if (row.module === "permits") store.permits = row.data;
  }
  return store;
}

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  if (!cronSecret) {
    return NextResponse.json(
      {
        error: "Endpoint not configured",
        hint: "Set CRON_SECRET in Vercel env vars. The endpoint fails closed until configured.",
      },
      { status: 501 }
    );
  }
  const auth = req.headers.get("authorization") || "";
  if (auth !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = process.env.SUPABASE_URL?.trim();
  const anonKey = process.env.SUPABASE_ANON_KEY?.trim();
  const workspaceId = (process.env.WORKSPACE_ID || "main").trim();
  const webhookUrl = process.env.WEBHOOK_URL?.trim();

  const missing: string[] = [];
  if (!url) missing.push("SUPABASE_URL");
  if (!anonKey) missing.push("SUPABASE_ANON_KEY");
  if (!webhookUrl) missing.push("WEBHOOK_URL");

  if (missing.length > 0) {
    return NextResponse.json(
      {
        error: "Missing environment variables",
        missing,
        hint: "Add these in Vercel → Project Settings → Environment Variables, then redeploy.",
      },
      { status: 501 }
    );
  }

  try {
    const store = await fetchSnapshots(url!, anonKey!, workspaceId);
    const briefing = generateBriefing(store);

    const dry = req.nextUrl.searchParams.get("dry") === "1";
    const built = buildWebhookPayload(webhookUrl!, briefing.copyText);

    if (dry) {
      return NextResponse.json({
        ok: true,
        dry_run: true,
        workspace: workspaceId,
        headline: briefing.headline,
        length_chars: briefing.copyText.length,
        webhook_url_redacted: webhookUrl!.replace(/\/[^/]+$/, "/…"),
        payload_preview: built.payload,
        brief_text: briefing.copyText,
      });
    }

    const webhookRes = await fetch(built.url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(built.payload),
    });

    if (!webhookRes.ok) {
      const text = await webhookRes.text().catch(() => "");
      return NextResponse.json(
        {
          error: `Webhook POST failed: HTTP ${webhookRes.status}`,
          detail: text.slice(0, 300),
        },
        { status: 502 }
      );
    }

    return NextResponse.json({
      ok: true,
      workspace: workspaceId,
      headline: briefing.headline,
      length_chars: briefing.copyText.length,
      delivered: true,
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}