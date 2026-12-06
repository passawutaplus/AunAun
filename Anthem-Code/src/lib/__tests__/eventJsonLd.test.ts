import { describe, expect, it } from "vitest";
import { eventJsonLd } from "../eventJsonLd";

const base = {
  id: "11111111-1111-4111-8111-111111111111", slug: null, title: "Quiet Forms", starts_on: "2026-12-10", ends_on: "2026-12-20",
  location_name: "BACC", organizer_name: "Quiet Forms Studio", website_url: null, cover_url: null, gallery_urls: [],
  fee_type: "free", fee_note: null, ticket_url: null, registration_url: null,
};

describe("eventJsonLd organizer", () => {
  it("always has organizer.url (Search Console)", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ld = eventJsonLd(base as any, { origin: "https://samecor.com", description: "x" }) as { url: string; organizer: { url?: string } };
    expect(ld.organizer.url).toBe(ld.url);
  });
  it("uses the organizer's own site when there is one", () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const ld = eventJsonLd({ ...base, website_url: "https://quietforms.co" } as any, { origin: "https://samecor.com", description: "x" }) as { organizer: { url?: string } };
    expect(ld.organizer.url).toBe("https://quietforms.co");
  });
});
