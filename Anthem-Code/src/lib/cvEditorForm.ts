/**
 * CV editor form: the fields, how they come out of a profile row, and the save payload.
 * Shared by the old editor (components/profile/ProfileAboutEditor) and the new-look sheet
 * (redesign/profile/CvEditorSheet) so both save exactly the same thing.
 */
import {
  experienceItemSchema,
  formatExperiencePeriod,
  normalizeExperienceItem,
  type ExperienceItem,
  type ProfileInput,
  type SocialLinkItem,
} from "@/lib/validators";
import { parseSocialLinks } from "@/lib/parseSocialLinks";
import { readAboutEditLang, type AboutEditCopy } from "@/lib/aboutEditCopy";
import {
  parseProfileCv,
  partitionSkillsAndSoftware,
  profileCvToJson,
  composeFullName,
  isSimpleEmail,
  isSimpleThaiPhone,
  defaultCvShowPhoto,
  type AwardItem,
  type CertificationItem,
  type CvAddressDetail,
  type CvTemplate,
  type CvHeadingFont,
  type CvDocLang,
  type CvMilitaryStatus,
  type ReferenceItem,
  type CvLanguageItem,
  type CvVisibility,
  type CvVisibilityKey,
  type EducationItem,
} from "@/lib/profileCv";
import {
  formatProfileAddressShort,
  parseProfileAddressOrLocation,
  profileAddressToJson,
  type ProfileAddress,
} from "@/lib/profileAddress";

export type CvProfileLike = {
  display_name?: string | null;
  username?: string | null;
  avatar_url?: string | null;
  cv_photo_url?: string | null;
  cv?: unknown;
  bio?: string | null;
  role?: string | null;
  email?: string | null;
  website?: string | null;
  line_id?: string | null;
  phone?: string | null;
  skills?: unknown;
  experience?: unknown;
  social_links?: unknown;
  location?: string | null;
  profile_address?: unknown;
};

export type CvFormState = {
  firstName: string;
  lastName: string;
  nameEn: string;
  docLang: CvDocLang;
  nationality: string;
  military: CvMilitaryStatus | null;
  references: ReferenceItem[];
  desiredRole: string;
  birthDate: string;
  contactEmail: string;
  contactLine: string;
  contactPhone: string;
  visibility: CvVisibility;
  addressDetail: CvAddressDetail;
  about: string;
  website: string;
  socialLinks: SocialLinkItem[];
  skills: string[];
  experience: ExperienceItem[];
  cvPhotoUrl: string;
  cvTemplate: CvTemplate;
  cvHeadingFont: CvHeadingFont;
  cvShowPhoto: boolean;
  education: EducationItem[];
  cvTools: string[];
  cvLanguages: CvLanguageItem[];
  certifications: CertificationItem[];
  awards: AwardItem[];
  portfolioUrl: string;
  profileAddress: ProfileAddress;
};

export type CvSectionId =
  | "layout"
  | "identity"
  | "contact"
  | "details"
  | "skills"
  | "experience"
  | "education"
  | "certification"
  | "awards"
  | "languages"
  | "references";

/** Sections whose whole list has one "show on CV" switch. */
export const CV_SECTION_VIS_KEY: Partial<Record<CvSectionId, CvVisibilityKey>> = {
  experience: "experience",
  education: "education",
  certification: "certification",
  awards: "awards",
  languages: "languages",
  references: "references",
};

const parseSkills = (raw: unknown): string[] =>
  Array.isArray(raw) ? raw.filter((s): s is string => typeof s === "string") : [];

const parseExperience = (raw: unknown): ExperienceItem[] =>
  Array.isArray(raw)
    ? raw.map(normalizeExperienceItem).filter((x): x is ExperienceItem => !!x)
    : [];

export function cvFormFromProfile(profile: CvProfileLike): CvFormState {
  const cv = parseProfileCv(profile.cv);
  const { craftSkills, software } = partitionSkillsAndSoftware(parseSkills(profile.skills), cv.tools);
  return {
    firstName: cv.firstName,
    lastName: cv.lastName,
    nameEn: cv.nameEn,
    docLang: cv.docLang,
    nationality: cv.nationality,
    military: cv.military,
    references: cv.references,
    desiredRole: cv.desiredRole,
    birthDate: cv.birthDate,
    contactEmail: cv.contactEmail,
    contactLine: cv.contactLine || (profile.line_id ?? "").trim(),
    contactPhone: cv.contactPhone || (profile.phone ?? "").trim(),
    visibility: cv.visibility,
    addressDetail: cv.addressDetail,
    about: cv.about.trim() || (profile.bio ?? "").trim(),
    website: profile.website ?? "",
    socialLinks: parseSocialLinks(profile.social_links),
    skills: craftSkills,
    experience: parseExperience(profile.experience),
    cvPhotoUrl: profile.cv_photo_url ?? "",
    cvTemplate: cv.template,
    cvHeadingFont: cv.headingFont,
    cvShowPhoto: defaultCvShowPhoto(profile.cv, readAboutEditLang()),
    education: cv.education,
    cvTools: software,
    cvLanguages: cv.languages,
    certifications: cv.certifications,
    awards: cv.awards,
    portfolioUrl: cv.portfolioUrl,
    profileAddress: parseProfileAddressOrLocation(profile.profile_address, profile.location),
  };
}

/** Number shown beside a section's name (items in it), or null when there is nothing to count. */
export function cvSectionCount(id: CvSectionId, form: CvFormState): number | null {
  if (id === "experience") return form.experience.length || null;
  if (id === "education") return form.education.length || null;
  if (id === "certification") return form.certifications.length || null;
  if (id === "awards") return form.awards.length || null;
  if (id === "languages") return form.cvLanguages.length || null;
  if (id === "references") return form.references.filter((r) => r.name.trim()).length || null;
  if (id === "skills") {
    const n = form.skills.length + form.cvTools.length;
    return n || null;
  }
  return null;
}

/** Craft skills + software as one list, keeping the order the profile already had. */
function mergeSkillsKeepOrder(craft: string[], software: string[], before: string[]): string[] {
  const seen = new Set<string>();
  const merged = [...craft, ...software].filter((s) => {
    const k = s.trim().toLowerCase();
    if (!k || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  const rank = new Map(before.map((s, i) => [s.trim().toLowerCase(), i]));
  const at = (s: string) => rank.get(s.trim().toLowerCase()) ?? Number.MAX_SAFE_INTEGER;
  return merged.map((s, i) => ({ s, i })).sort((x, y) => at(x.s) - at(y.s) || x.i - y.i).map((x) => x.s);
}

/** The cv object exactly as it is saved — also what the live preview renders. */
export function buildCvFromForm(
  form: CvFormState,
  existingWorkArrangement: ReturnType<typeof parseProfileCv>["workArrangement"],
) {
  return profileCvToJson({
    education: form.education,
    tools: form.cvTools,
    workArrangement: existingWorkArrangement,
    languages: form.cvLanguages,
    certifications: form.certifications,
    awards: form.awards,
    portfolioUrl: form.portfolioUrl,
    firstName: form.firstName,
    lastName: form.lastName,
    fullName: composeFullName(form.firstName, form.lastName),
    nameEn: form.nameEn,
    docLang: form.docLang,
    nationality: form.nationality,
    military: form.military,
    references: form.references,
    birthDate: form.birthDate,
    desiredRole: form.desiredRole,
    contactEmail: form.contactEmail,
    contactLine: form.contactLine,
    contactPhone: form.contactPhone,
    contactPublic:
      form.visibility.contactEmail || form.visibility.contactLine || form.visibility.contactPhone,
    about: form.about,
    addressDetail: form.addressDetail,
    template: form.cvTemplate,
    headingFont: form.cvHeadingFont,
    showPhoto: form.cvShowPhoto,
    visibility: form.visibility,
  });
}

/** Profile row as the live CV preview reads it, from the form being edited. */
export function cvPreviewProfile(form: CvFormState, profile: CvProfileLike) {
  const address = profileAddressToJson(form.profileAddress);
  return {
    display_name: profile.display_name ?? null,
    username: profile.username ?? null,
    avatar_url: profile.avatar_url ?? null,
    cv_photo_url: form.cvPhotoUrl || null,
    cv: buildCvFromForm(form, parseProfileCv(profile.cv).workArrangement),
    role: profile.role ?? null,
    location: formatProfileAddressShort(address),
    profile_address: address,
    bio: profile.bio ?? null,
    website: form.website.trim() || null,
    line_id: profile.line_id ?? null,
    facebook: null,
    instagram: null,
  };
}

export type CvSavePlan =
  | { error: null; patch: Partial<ProfileInput> }
  /** Something to fix first: open `section` and say `message`. */
  | { error: { section: CvSectionId; message: string }; patch: null };

/**
 * Checks the form and builds the profile update the editor saves.
 * `keepSoftwareInSkills` (new design): `skills` is the profile's "tools" list, so software picked
 * in the CV stays in it too (in its old order) instead of moving only into the CV's own list.
 */
export function planCvSave(
  form: CvFormState,
  profile: CvProfileLike,
  t: Pick<AboutEditCopy, "experienceIncomplete" | "invalidEmail" | "invalidPhone">,
  keepSoftwareInSkills = false,
): CvSavePlan {
  const cleanedExperience = form.experience
    .map((it) => {
      const isCurrent = !!it.isCurrent;
      const composed = formatExperiencePeriod(it);
      return {
        title: it.title.trim(),
        company: (it.company ?? "").trim(),
        periodStart: (it.periodStart ?? "").trim(),
        periodEnd: isCurrent ? "" : (it.periodEnd ?? "").trim(),
        isCurrent,
        employmentType: it.employmentType ?? null,
        period: composed || (it.period ?? "").trim(),
        highlights: (it.highlights ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 4),
        description:
          (it.highlights ?? []).map((s) => s.trim()).filter(Boolean).join("\n") ||
          (it.description ?? "").trim(),
      };
    })
    .filter((it) => it.title);
  for (const item of cleanedExperience) {
    const parsedItem = experienceItemSchema.safeParse(item);
    if (!parsedItem.success) {
      return {
        error: { section: "experience", message: parsedItem.error.issues[0]?.message ?? t.experienceIncomplete },
        patch: null,
      };
    }
  }
  const existingCv = parseProfileCv(profile.cv);
  const cv = buildCvFromForm(form, existingCv.workArrangement);
  if (form.contactEmail.trim() && !isSimpleEmail(form.contactEmail)) {
    return { error: { section: "contact", message: t.invalidEmail }, patch: null };
  }
  if (form.contactPhone.trim() && !isSimpleThaiPhone(form.contactPhone)) {
    return { error: { section: "contact", message: t.invalidPhone }, patch: null };
  }
  const address = profileAddressToJson(form.profileAddress);
  return {
    error: null,
    patch: {
      cvAbout: cv.about,
      website: form.website.trim(),
      socialLinks: form.socialLinks,
      skills: keepSoftwareInSkills
        ? mergeSkillsKeepOrder(form.skills, cv.tools, parseSkills(profile.skills))
        : form.skills,
      experience: cleanedExperience,
      cvPhotoUrl: form.cvPhotoUrl,
      education: cv.education,
      cvTools: cv.tools,
      workArrangement: cv.workArrangement,
      cvLanguages: cv.languages,
      cvCertifications: cv.certifications,
      cvAwards: cv.awards,
      portfolioUrl: cv.portfolioUrl,
      cvFullName: cv.fullName,
      cvFirstName: cv.firstName,
      cvLastName: cv.lastName,
      cvBirthDate: cv.birthDate,
      cvNameEn: cv.nameEn,
      cvDocLang: cv.docLang,
      cvNationality: cv.nationality,
      cvMilitary: cv.military,
      cvReferences: cv.references,
      cvDesiredRole: cv.desiredRole,
      cvContactEmail: cv.contactEmail,
      cvContactLine: cv.contactLine,
      cvContactPhone: cv.contactPhone,
      cvContactPublic: cv.contactPublic,
      cvAddressDetail: cv.addressDetail,
      cvTemplate: cv.template,
      cvHeadingFont: cv.headingFont,
      cvShowPhoto: cv.showPhoto,
      cvVisibility: cv.visibility,
      profileAddress: address,
      location: formatProfileAddressShort(address),
    },
  };
}
