import { describe, expect, it } from "vitest";
import { isMapsShortLink, looksLikeMapsLink, placeFromMapsUrl } from "../mapsPlace";

describe("placeFromMapsUrl", () => {
  it("reads /maps/place/<name>", () => {
    expect(placeFromMapsUrl("https://www.google.com/maps/place/Bangkok+Art+and+Culture+Centre/@13.74,100.53,17z/data=!3m1")).toBe("Bangkok Art and Culture Centre");
    expect(placeFromMapsUrl("https://www.google.co.th/maps/place/%E0%B8%AB%E0%B8%AD%E0%B8%A8%E0%B8%B4%E0%B8%A5%E0%B8%9B%E0%B9%8C/@1,2")).toBe("หอศิลป์");
  });
  it("reads ?q= and skips bare coordinates", () => {
    expect(placeFromMapsUrl("https://maps.google.com/?q=Jim+Thompson+House")).toBe("Jim Thompson House");
    expect(placeFromMapsUrl("https://maps.google.com/?q=13.75,100.50")).toBe("");
  });
  it("tells links apart", () => {
    expect(isMapsShortLink("https://maps.app.goo.gl/AbC123")).toBe(true);
    expect(looksLikeMapsLink("https://maps.app.goo.gl/AbC123")).toBe(true);
    expect(looksLikeMapsLink("https://www.google.com/maps/place/X")).toBe(true);
    expect(looksLikeMapsLink("Siam Paragon")).toBe(false);
    expect(looksLikeMapsLink("https://example.com/maps/x")).toBe(false);
  });
});
