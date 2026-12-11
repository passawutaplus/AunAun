/** Text of the Feedback page kept for a moment: across the login page, or filled by "แจ้งปัญหานี้" on a toast. */
export const FEEDBACK_DRAFT_KEY = "sc-feedback-draft";

export function keepFeedbackDraft(text: string): void {
  try {
    sessionStorage.setItem(FEEDBACK_DRAFT_KEY, text);
  } catch {
    // private mode: the text is simply not kept
  }
}
