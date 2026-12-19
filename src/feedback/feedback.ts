// Send feedback (Daily Log Next lib/admin/feedback sendFeedback): a message goes to Parn's feedback table
// (0008: kind, message 1-1000 letters, app version). People can send, never read back. No admin page in Parn.
export const FEEDBACK_MIN = 3;
export const FEEDBACK_MAX = 1000;

export type FeedbackKind = 'feature' | 'bug';
export type FeedbackResult = 'sent' | 'empty' | 'failed';

export type FeedbackRow = { user_id: string; kind: FeedbackKind; message: string; app_version: string };
/** The insert, passed in: returns an error message or null. */
export type InsertFeedback = (row: FeedbackRow) => Promise<string | null>;

export async function sendFeedback(insert: InsertFeedback, userId: string, kind: FeedbackKind, text: string, version: string): Promise<FeedbackResult> {
  const message = text.trim().slice(0, FEEDBACK_MAX);
  if (message.length < FEEDBACK_MIN) return 'empty';
  try {
    return (await insert({ user_id: userId, kind, message, app_version: version })) ? 'failed' : 'sent';
  } catch {
    return 'failed';
  }
}
