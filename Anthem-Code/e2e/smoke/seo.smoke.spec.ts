import { test, expect } from "@playwright/test";

/**
 * SEO smoke — static index.html + SPA SeoHead updates after hydration.
 * Run with: bun run e2e:seo  (or included in e2e:smoke via *.smoke.spec.ts)
 */
test.describe("SEO @public", () => {
  test("home has description and OG meta after hydration", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/samecor/i);
    await expect(page.locator('meta[name="description"]').first()).toHaveAttribute("content", /.+/);
    await expect(page.locator('meta[property="og:title"]').first()).toHaveAttribute("content", /SAMECOR/i);
    await expect(page.locator('meta[name="twitter:card"]').first()).toHaveAttribute(
      "content",
      "summary_large_image",
    );
  });

  test("home injects JSON-LD WebSite schema", async ({ page }) => {
    await page.goto("/");
    // New design: #sc-seo-jsonld (lib/usePageSeo); old site: #seo-jsonld (components/SeoHead).
    const jsonLd = page.locator('script[type="application/ld+json"]#sc-seo-jsonld, script[type="application/ld+json"]#seo-jsonld');
    await expect(jsonLd).toHaveCount(1);
    const text = await jsonLd.textContent();
    expect(text).toContain('"@type":"WebSite"');
    expect(text).toContain("SAMECOR");
  });

  test("home has absolute canonical in static HTML", async ({ page }) => {
    // The served HTML, before any script: crawlers that do not run JS read this one.
    const res = await page.request.get("/");
    expect(await res.text()).toMatch(/<link rel="canonical" href="https:\/\/[^"]+"/);
  });

  test("hiring board is deferred at launch", async ({ page }) => {
    await page.goto("/hiring");
    // Old site: a "not open yet" page. New design: the board was cut, so /hiring is the 404 page.
    await expect(page.getByRole("heading", { name: /ยังไม่เปิดในเวอร์ชันนี้|Page not found/ }).first()).toBeVisible();
  });
});
