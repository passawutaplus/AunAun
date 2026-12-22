export type ProfilePublicField = "bio" | "skills" | "location" | "socials" | "joined";

export const PROFILE_PUBLIC_FIELDS: { key: ProfilePublicField; label: string }[] = [
  { key: "bio", label: "คำแนะนำตัว" },
  { key: "skills", label: "สกิล" },
  { key: "location", label: "ที่อยู่ / พื้นที่" },
  { key: "socials", label: "ลิงก์โซเชียล" },
  { key: "joined", label: "วันที่สมัคร" },
];

export type ProfileVisibility = Record<ProfilePublicField, boolean>;

export const DEFAULT_PROFILE_VISIBILITY: ProfileVisibility = {
  bio: true,
  skills: true,
  location: true,
  socials: true,
  joined: true,
};

const storageKey = (userId: string) => `aplus1:profile-visibility:${userId}`;

export function loadProfileVisibility(userId: string | null | undefined): ProfileVisibility {
  if (!userId || typeof window === "undefined") return { ...DEFAULT_PROFILE_VISIBILITY };
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return { ...DEFAULT_PROFILE_VISIBILITY };
    const parsed = JSON.parse(raw) as Partial<ProfileVisibility>;
    return { ...DEFAULT_PROFILE_VISIBILITY, ...parsed };
  } catch {
    return { ...DEFAULT_PROFILE_VISIBILITY };
  }
}

export function saveProfileVisibility(userId: string, value: ProfileVisibility): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(storageKey(userId), JSON.stringify(value));
}

export function parseProfileVisibility(raw: unknown): ProfileVisibility {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_PROFILE_VISIBILITY };
  const o = raw as Partial<ProfileVisibility>;
  return { ...DEFAULT_PROFILE_VISIBILITY, ...o };
}

/** How much of the address others see (Settings → Privacy). The database enforces it in `profiles_public`. */
export type LocationDetail = "hidden" | "province" | "full";
export const LOCATION_DETAILS: readonly LocationDetail[] = ["hidden", "province", "full"];

/** `location: false` = hidden; the full address only when it was picked; everything else = province. */
export function locationDetailOf(raw: unknown): LocationDetail {
  const o = (raw && typeof raw === "object" ? raw : {}) as { location?: unknown; location_detail?: unknown };
  if (o.location === false) return "hidden";
  return o.location_detail === "full" ? "full" : "province";
}

/** What a choice saves; `location` stays the on/off key the older pages read. */
export const locationPatch = (detail: LocationDetail) => ({
  location: detail !== "hidden",
  location_detail: detail === "full" ? "full" : "province",
});
