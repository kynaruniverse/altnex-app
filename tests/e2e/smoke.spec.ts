import { test, expect } from "@playwright/test";

test.describe("ALTNEX smoke tests", () => {
  test("homepage loads with ALTNEX branding", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/ALTNEX/);
    await expect(page.locator("text=ALTNEX").first()).toBeVisible();
  });

  test("all four routes render without page errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));

    for (const route of ["/", "/otdr-auditor", "/permit-sentinel", "/command-center"]) {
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
    // First table on the page is the Permits table (S74, FPN, NC tables come after)
    await expect(page.locator("table").first().locator("tbody tr")).toHaveCount(4);
    await expect(page.locator("text=Permits (4 / 4)")).toBeVisible();
    await expect(page.locator("text=A55 Blockages (3)")).toBeVisible();
  });

  test("cross-module: permit data appears in Command Center", async ({ page }) => {
    await page.goto("/permit-sentinel");
    await page.getByRole("button", { name: /Load Sample/i }).click();
    await expect(page.locator("text=Total Permits")).toBeVisible();

    await page.goto("/command-center");
    await page.waitForLoadState("networkidle");
    await expect(page.locator("text=Get started")).not.toBeVisible();
    await expect(page.locator("text=Permit Risk")).toBeVisible();
    await expect(page.locator("text=4 permits tracked")).toBeVisible();
  });

  test("command center: empty state offers module links", async ({ page }) => {
    await page.goto("/command-center");
    await page.evaluate(() => localStorage.clear());
    await page.reload();
    await expect(page.locator("text=Get started")).toBeVisible();
    await expect(page.getByRole("link", { name: /THP Progress/i })).toBeVisible();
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