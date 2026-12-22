import type { Strings } from '@tounsoo/todae';
import { ko } from '@tounsoo/todae/strings/ko';
import type { Locale } from './config';

/** The strings to give StringsProvider for a locale. English is Todae's default, so it sets none. */
export const TODAE_STRINGS: Record<Locale, Partial<Strings>> = { en: {}, ko };
