import { describe, expect, it } from "vitest";
import { ABOUT_EDIT_COPY } from "@/lib/aboutEditCopy";
import { cvFormFromProfile, cvSectionCount, planCvSave } from "@/lib/cvEditorForm";

const t = ABOUT_EDIT_COPY.th;
const profile = {
  username: "qa.user",
  display_name: "QA",
  bio: "สวัสดี",
  website: "https://example.test",
  line_id: "qa.line",
  skills: ["Photoshop", "Package Design", "Illustrator"],
  experience: [{ title: "Designer", company: "WP ALL", periodStart: "2020-01", isCurrent: true }],
  cv: {
    firstName: "สมชาย",
    lastName: "ใจดี",
    tools: ["Photoshop", "Illustrator"],
    languages: [{ name: "Thai", level: "native" }],
    references: [{ name: "คุณเอ", role: "AD", contact: "" }],
  },
};

describe("cvEditorForm (shared by the old editor and the new-look sheet)", () => {
  it("reads a profile into the form", () => {
    const f = cvFormFromProfile(profile);
    expect(f.firstName).toBe("สมชาย");
    expect(f.about).toBe("สวัสดี");
    expect(f.contactLine).toBe("qa.line");
    expect(f.skills).toEqual(["Package Design"]);
    expect(f.cvTools).toEqual(["Photoshop", "Illustrator"]);
    expect(cvSectionCount("skills", f)).toBe(3);
    expect(cvSectionCount("references", f)).toBe(1);
    expect(cvSectionCount("identity", f)).toBeNull();
  });

  it("sends a bad email back to the contact section", () => {
    const f = { ...cvFormFromProfile(profile), contactEmail: "not-an-email" };
    const plan = planCvSave(f, profile, t);
    expect(plan.error).toEqual({ section: "contact", message: t.invalidEmail });
    expect(plan.patch).toBeNull();
  });

  it("builds the update; the new design keeps software in the profile's tools in their old order", () => {
    const f = cvFormFromProfile(profile);
    const old = planCvSave(f, profile, t);
    const next = planCvSave(f, profile, t, true);
    expect(old.error).toBeNull();
    expect(old.patch?.skills).toEqual(["Package Design"]);
    expect(next.patch?.skills).toEqual(["Photoshop", "Package Design", "Illustrator"]);
    expect(next.patch?.cvFirstName).toBe("สมชาย");
    expect(next.patch?.cvTools).toEqual(["Photoshop", "Illustrator"]);
    expect(next.patch?.experience?.[0]).toMatchObject({ title: "Designer", isCurrent: true, periodEnd: "" });
    const { skills: _a, ...restOld } = old.patch ?? {};
    const { skills: _b, ...restNew } = next.patch ?? {};
    expect(restNew).toEqual(restOld);
  });
});
