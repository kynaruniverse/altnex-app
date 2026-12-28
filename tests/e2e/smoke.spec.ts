import { test, expect } from "@playwright/test";

test.describe("ALTNEX smoke tests", () => {
  test("homepage loads with ALTNEX branding", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/ALTNEX/);
    await expect(page.locator("text=ALTNEX").first()).toBeVisible();
  });

  test("all app routes render without page errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    for (const route of ["/", "/thp", "/otdr-auditor", "/permit-sentinel", "/command-center", "/settings", "/field", "/build-plan"]) {
      await page.goto(route);
      await page.waitForLoadState("networkidle");
      // innerText ignores <script> tags (Next.js embeds the 404 boundary template in the RSC payload)
      const visibleText = await page.locator("body").innerText();
      expect(visibleText).not.toContain("Application error");
      expect(visibleText).not.toContain("404: This page");
      await expect(page.locator("h1.next-error-h1")).toHaveCount(0);
    }
    expect(errors).toHaveLength(0);
  });

  test("permit sentinel: Load Sample populates 4 permits and 3 blockages", async ({ page }) => {
    await page.goto("/permit-sentinel");
    await page.getByRole("button", { name: /Load Sample/i }).click();
    await expect(page.locator("text=Total Permits")).toBeVisible();
    await expect(page.locator("table").first().locator("tbody tr")).toHaveCount(4);
    await expect(page.locator("text=Permits (4 / 4)")).toBeVisible();
    await expect(page.locator("text=A55 Blockages (3)")).toBeVisible();
  });

  test("permit sentinel: section tabs switch correctly and expose active state", async ({ page }) => {
    await page.goto("/permit-sentinel");

    const complianceTab = page.getByRole("tab", { name: /Permits & Compliance/i });
    const a55Tab = page.getByRole("tab", { name: /A55 & A55b/i });

    await expect(complianceTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("tabpanel")).toBeVisible();

    await a55Tab.click();

    await expect(a55Tab).toHaveAttribute("aria-selected", "true");
    await expect(complianceTab).toHaveAttribute("aria-selected", "false");
    await expect(page.getByRole("tabpanel")).toBeVisible();

    await expect(
      page.getByRole("heading", { name: /A55 Traffic Management Stoppage Form/i })
    ).toBeVisible();

    await complianceTab.click();

    await expect(complianceTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("heading", { name: /Street Manager exports/i })).toBeVisible();
  });

  test("permit sentinel: tables remain horizontally scrollable on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/permit-sentinel");

    await page.getByRole("button", { name: /Load Sample/i }).click();

    const table = page.locator("table").first();
    await expect(table).toBeVisible();

    const canScrollHorizontally = await table.evaluate((element) => {
      const container = element.parentElement;
      return container ? container.scrollWidth > container.clientWidth : false;
    });

    expect(canScrollHorizontally).toBe(true);
  });

  test("work packages: tabs switch correctly and sample data is available", async ({ page }) => {
    await page.goto("/jobs");

    await page.getByRole("button", { name: /Load samples/i }).click();

    const wpTab = page.getByRole("tab", { name: /Work Packages/i });
    const dpTab = page.getByRole("tab", { name: /Daily Progress/i });
    const tasksTab = page.getByRole("tab", { name: /^Tasks$/i });

    await expect(wpTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("WP-CIV-01")).toBeVisible();

    await dpTab.click();

    await expect(dpTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("heading", { name: /Log daily progress/i })).toBeVisible();

    await tasksTab.click();

    await expect(tasksTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("heading", { name: "Tasks", exact: true })).toBeVisible();

    await wpTab.click();

    await expect(wpTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("WP-CIV-01")).toBeVisible();
  });

  test("field view: progress and A55b tabs work correctly on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    await page.goto("/jobs");
    await page.getByRole("button", { name: /Load samples/i }).click();

    await page.goto("/field");

    const progressTab = page.getByRole("tab", { name: "Daily Progress" });
    const a55bTab = page.getByRole("tab", { name: "A55b Evidence" });

    await expect(page.getByRole("heading", { name: "Field View" })).toBeVisible();
    await expect(progressTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("Open work packages for Crew A")).toBeVisible();
    await expect(page.getByRole("button", { name: /WP-CIV-01/ })).toBeVisible();

    await a55bTab.click();

    await expect(a55bTab).toHaveAttribute("aria-selected", "true");
    await expect(progressTab).toHaveAttribute("aria-selected", "false");
    await expect(page.getByText(/No active A55 reports/i)).toBeVisible();

    await progressTab.click();

    await expect(progressTab).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("button", { name: /WP-CIV-01/ })).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );

    expect(hasHorizontalOverflow).toBe(false);
  });

  test("build plan: GeoPackage import screen renders correctly on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/build-plan");

    await expect(
      page.getByRole("heading", { name: "Build Plan · GeoPackage Baseline" })
    ).toBeVisible();

    await expect(
      page.getByRole("heading", { name: "Import GeoPackage (.gpkg)" })
    ).toBeVisible();

    await expect(
      page.getByRole("button", { name: "Upload .gpkg" })
    ).toBeVisible();

    await expect(
      page.getByText("No map geometry loaded yet")
    ).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );

    expect(hasHorizontalOverflow).toBe(false);
  });

  test("settings: all configuration sections render correctly on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/settings");

    await expect(
      page.getByRole("heading", { name: "Settings & Integrations" })
    ).toBeVisible();

    for (const heading of [
      "Cloud Sync",
      "Street Manager API (optional)",
      "AI assistant (optional)",
      "Workspace, Targets & OTDR Thresholds",
      "Teams & Crews",
      "Morning Brief Auto-Delivery",
    ]) {
      await expect(page.getByRole("heading", { name: heading })).toBeVisible();
    }

    await expect(
      page.getByRole("button", { name: "Save All Settings" })
    ).toBeVisible();

    await expect(
      page.getByRole("button", { name: "Clear Keys from Browser" })
    ).toBeVisible();

    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );

    expect(hasHorizontalOverflow).toBe(false);
  });

  test("backup restore: rejects a backup from another workspace without changing data", async ({ page }) => {
    await page.goto("/");

    const before = await page.evaluate(() =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith("altnex.main."))
        .sort()
    );

    await page.locator('input[type="file"]').setInputFiles({
      name: "wrong-workspace.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({
        version: 3,
        workspace_id: "different-workspace",
      })),
    });

    await expect(
      page.locator('div[role="alert"]').filter({ hasText: "Workspace   mismatch" })
    ).toBeVisible();

    const after = await page.evaluate(() =>
      Object.keys(localStorage)
        .filter((key) => key.startsWith("altnex.main."))
        .sort()
    );

    expect(after).toEqual(before);
  });

  test("backup restore: valid backup displays preview and can be cancelled", async ({ page }) => {
    await page.goto("/");

    const backup = {
      version: 3,
      exported_at: "2026-12-28T12:00:00.000Z",
      workspace_id: "main",
      note: "Test backup",
      snapshots: {
        thp: null,
        otdr: null,
        permits: null,
      },
      history: [],
      aux: {
        tasks: [],
        workpackages: [],
        dailyprogress: [],
        workspace: {
          projectName: "Test",
          areaName: "Test",
          projectTargetThp: 100,
          sectorTargetThp: 50,
          otdrThresholds: {
            splice_max_db: 0.3,
            connector_max_db: 0.5,
            splitter_max_db: 11,
            cable_loss_max_db_km: 0.25,
            budget_max_db: 23,
          },
          teams: [],
          stages: {},
          last_updated: "",
        },
        map: {
          version: 1,
          source: "",
          imported_at: "",
          layers: [],
          points: [],
          lines: [],
          polygons: [],
        },
      },
    };

    await page.locator('input[type="file"]').setInputFiles({
      name: "valid-backup.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(backup)),
    });

    await expect(page.getByRole("heading", { name: "Restore preview" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Confirm Restore" })).toBeVisible();

    await page.getByRole("button", { name: "Cancel" }).click();

    await expect(page.getByRole("heading", { name: "Restore preview" })).toHaveCount(0);
  });
  
  test("cross-module: permit data appears in Command Center", async ({ page }) => {
    await page.goto("/permit-sentinel");
    await page.getByRole("button", { name: /Load Sample/i }).click();
    await expect(page.locator("text=Total Permits")).toBeVisible();

    await page.goto("/command-center");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("text=Get started")).not.toBeVisible();
    await expect(page.locator("text=Permit Risk")).toBeVisible();
    await expect(page.locator("text=/4 permits/")).toBeVisible();
  });

  test("command center: empty state offers module links", async ({ page }) => {
    await page.goto("/command-center");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.locator("text=Get started")).toBeVisible();
    await expect(page.locator("main").getByRole("link", { name: /THP Progress/i })).toBeVisible();
  });

  test("copilot: /help command responds in Command Center", async ({ page }) => {
    await page.goto("/permit-sentinel");
    await page.getByRole("button", { name: /Load Sample/i }).click();
    await expect(page.locator("text=Total Permits")).toBeVisible();

    await page.goto("/command-center");
    await page.waitForLoadState("networkidle");
    const input = page.getByPlaceholder(/Ask a question/i);
    await input.fill("/help");
    await input.press("Enter");
    await expect(page.locator("text=What I can do")).toBeVisible();
  });

  test("otdr auditor: sample geotagged photo passes geo-audit", async ({ page }) => {
    await page.goto("/otdr-auditor");
    await page.getByRole("button", { name: /Test Sample Geotagged Photo/i }).click();
    await expect(page.locator("text=SAMPLE_GPS_PHOTO.jpg")).toBeVisible();
    await expect(page.locator("text=5.6m from expected")).toBeVisible();
  });

  test("morning-brief endpoint responds 501 when env vars are missing", async ({ request }) => {
    const res = await request.get("/api/morning-brief");
    expect(res.status()).toBe(501);
    const body = await res.json();
    expect(body.error).toContain("Endpoint not configured");
  });
});