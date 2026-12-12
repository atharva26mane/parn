// AI quick sorting of one line into the user's own categories (when keywords can't decide).
// Ported from Daily Log (aiClassify). Only the prompt and the answer check live here; the call goes
// through Parn's own AI Edge Function.

export type ClassifyCategory = { id: string; name: string; hint?: string; keywords: string[]; hidden?: boolean };

export function classifyPrompt(text: string, categories: ClassifyCategory[]): string {
  const lines = categories
    .filter((c) => !c.hidden)
    .map((c) => `- ${c.id}: ${c.name}${c.hint ? ` (${c.hint})` : ''}${c.keywords.length ? `; words: ${c.keywords.slice(0, 12).join(', ')}` : ''}`)
    .join('\n');
  return (
    "You sort one short personal diary line into ONE of the user's own categories. The line may mix English with Hindi or Marathi words (katori, paani, sambar, chapati).\n" +
    `Categories (answer with the id):\n${lines}\n` +
    'If the line fits none of them, or is too unclear, answer "unsure". Do not guess.\n' +
    `Line: "${String(text).replace(/"/g, "'").slice(0, 300)}"`
  );
}

/** The JSON shape asked of the model. */
export const CLASSIFY_SCHEMA = { type: 'OBJECT', properties: { category: { type: 'STRING' } }, required: ['category'] } as const;

/** A visible category id, or null for "unsure" or anything not on the list. */
export function readClassify(raw: unknown, categories: ClassifyCategory[]): string | null {
  let v: unknown = raw;
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v);
    } catch {
      return null;
    }
  }
  const id = v && typeof v === 'object' ? (v as { category?: unknown }).category : null;
  if (typeof id !== 'string') return null;
  const clean = id.trim().toLowerCase();
  return categories.some((c) => !c.hidden && c.id === clean) ? clean : null;
}
