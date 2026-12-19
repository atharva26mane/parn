import { FEEDBACK_MAX, sendFeedback, type FeedbackRow } from './feedback';

describe('sendFeedback', () => {
  it('needs 3 letters, trims, keeps to the server limit and sends the kind and version', async () => {
    const rows: FeedbackRow[] = [];
    const insert = async (r: FeedbackRow) => { rows.push(r); return null; };
    expect(await sendFeedback(insert, 'u', 'bug', '  hi ', '1.2.0')).toBe('empty');
    expect(rows).toHaveLength(0);
    expect(await sendFeedback(insert, 'u', 'bug', '  the widget is late  ', '1.2.0')).toBe('sent');
    expect(rows[0]).toEqual({ user_id: 'u', kind: 'bug', message: 'the widget is late', app_version: '1.2.0' });
    await sendFeedback(insert, 'u', 'feature', 'x'.repeat(FEEDBACK_MAX + 50), '1.2.0');
    expect(rows[1].message).toHaveLength(FEEDBACK_MAX);
  });

  it('says failed on a server error or when offline', async () => {
    expect(await sendFeedback(async () => 'denied', 'u', 'feature', 'more themes', '1')).toBe('failed');
    expect(await sendFeedback(async () => { throw new Error('offline'); }, 'u', 'feature', 'more themes', '1')).toBe('failed');
  });
});
