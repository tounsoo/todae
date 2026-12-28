import { DEFAULT_LOCALE, type Locale } from './config';
import ko from './props/ko.json';

export type PropTranslations = Record<string, Record<string, Partial<Record<Locale, string>>>>;

export const PROP_TRANSLATIONS: Partial<Record<Locale, PropTranslations>> = { ko };

export function propDescription(locale: Locale, component: string, prop: string, english: string): { text: string; lang: Locale } {
  const entry = PROP_TRANSLATIONS[locale]?.[component]?.[prop];
  const text = entry?.[locale];
  return locale !== DEFAULT_LOCALE && text && entry[DEFAULT_LOCALE] === english
    ? { text, lang: locale }
    : { text: english, lang: DEFAULT_LOCALE };
}
