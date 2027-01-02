/**
 * Test accounts must not reach Google: left out of the sitemap (scripts/generate-sitemap.mjs) and "noindex"
 * on their profile, for bots (api/seo-preview.js) and in the app (redesign/pages/Profile.tsx).
 */

/** Team test accounts whose handle does not say so. */
const KNOWN_TEST_HANDLES = new Set(["zzz", "sss_221f6f"]);

/** Starts with a test word (test, tester_app, qa-upload-1) or has "-test-" inside (sg-test-178…). */
const TEST_HANDLE = /^(test|tester|demo|qa|dummy|sample)([_.\-0-9]|$)|[_.-]test[_.-]/i;

export function isTestHandle(handle) {
  return typeof handle === "string" && (KNOWN_TEST_HANDLES.has(handle.toLowerCase()) || TEST_HANDLE.test(handle));
}

/** For "noindex": someone who wrote a bio is a real person, whatever the handle ("sample.studio"). */
export function isTestProfile(profile) {
  return isTestHandle(profile?.username) && !String(profile?.bio ?? "").trim();
}
