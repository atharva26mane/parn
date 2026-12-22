// Add entry's AI category pick (Daily Log Next lib/ai/classify sortOnSave, PR "AI picks the category on Save").
// Only for a new line whose category was not picked by hand, only with AI help on, and only when the words alone do
// not settle it. Parn rule 3: the AI only suggests. The sheet shows its pick and the person taps to save with it.
import type { TFunction } from 'i18next';
import { callAi, type AiBody, type Invoke } from '../ai/client';
import { visibleCategories, type Category, type CategoryState } from '../logic/categories';

/** DLN's short AI timeout for sorting one line. */
export const SORT_TIMEOUT_MS = 8000;

const catName = (t: TFunction, c: Category) => c.name ?? t(`categories.${c.id}.name`);
const catHint = (t: TFunction, c: Category) => c.hint ?? (c.custom ? '' : t(`categories.${c.id}.hint`, { defaultValue: '' }));

/** DLN classifyBody: the request for sorting one line into one of the visible categories, or "unsure". */
export function sortBody(text: string, st: CategoryState, t: TFunction): { body: AiBody; ids: string[] } {
  const vis = visibleCategories(st);
  const ids = vis.map((c) => c.id);
  const lines = vis
    .map((c) => {
      const hint = catHint(t, c);
      const words = (st.keywords[c.id] ?? []).slice(0, 12);
      return `- ${c.id}: ${catName(t, c)}${hint ? ` (${hint})` : ''}${words.length ? `; words: ${words.join(', ')}` : ''}`;
    })
    .join('\n');
  const prompt =
    "You sort one short personal diary line into ONE of the user's own categories. The line may mix English with Hindi or Marathi words (katori, paani, sambar, chapati).\n" +
    'Categories (answer with the id):\n' +
    lines +
    '\nIf the line fits none of them, or is too unclear, answer "unsure". Do not guess.\n' +
    `Line: "${text.replace(/"/g, "'")}"`;
  return {
    ids,
    body: {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: { type: 'OBJECT', properties: { category: { type: 'STRING', enum: [...ids, 'unsure'] } }, required: ['category'] },
      },
    },
  };
}

export type SortAnswer = { cat: string } | { why: 'unsure' } | { why: 'down' };

/** DLN readClassifyAnswer: a known id, "unsure", or a bad answer (read as unsure, so the person picks). */
export function readSort(raw: string, ids: readonly string[]): SortAnswer {
  let cat = '';
  try {
    const j = JSON.parse(raw) as { category?: unknown } | null;
    cat = j && typeof j.category === 'string' ? j.category.trim() : '';
  } catch {
    return { why: 'unsure' };
  }
  return ids.includes(cat) ? { cat } : { why: 'unsure' };
}

/** Asks the AI once. "down" when the AI could not be reached; then the words pick the category, as in DLN. */
export async function aiSort(invoke: Invoke, text: string, st: CategoryState, t: TFunction): Promise<SortAnswer> {
  const { body, ids } = sortBody(text, st, t);
  const a = await callAi(invoke, body, SORT_TIMEOUT_MS);
  return 'text' in a ? readSort(a.text, ids) : { why: 'down' };
}

/** The app's own AI function, loaded only when a line is really sent. */
export function appInvoke(): Invoke {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return (require('../ai/invoke') as typeof import('../ai/invoke')).supabaseInvoke;
}
