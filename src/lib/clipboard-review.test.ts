import { clipboardReviewDue, CLIPBOARD_REVIEW_AT } from "./clipboard-review";

const today = new Date(2026, 11, 6);
describe("clipboardReviewDue", () => {
  it("only for a long Clipboard", () => {
    expect(clipboardReviewDue(CLIPBOARD_REVIEW_AT, null, today)).toBe(false);
    expect(clipboardReviewDue(CLIPBOARD_REVIEW_AT + 1, null, today)).toBe(true);
  });
  it("at most every two weeks", () => {
    expect(clipboardReviewDue(80, "2026-11-30", today)).toBe(false);
    expect(clipboardReviewDue(80, "2026-11-22", today)).toBe(true);
  });
});
