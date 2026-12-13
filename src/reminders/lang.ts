import i18n from '../i18n';
import { getDb, getSetting } from '../db';

const LANGS = ['en', 'hi', 'mr'];

/** Notification and alert words follow the app language, not the phone language. */
export async function appLanguage(userId: string): Promise<string> {
  const db = await getDb();
  const lang = await getSetting(db, `language:${userId}`);
  return lang && LANGS.includes(lang) ? lang : (i18n.language && LANGS.includes(i18n.language) ? i18n.language : 'en');
}
