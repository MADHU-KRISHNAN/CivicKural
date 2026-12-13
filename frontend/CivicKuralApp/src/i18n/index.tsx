import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import en from './en.json';
import ta from './ta.json';

export type Language = 'en' | 'ta';

export const LANG_STORAGE_KEY = 'civickural_lang';

type Dictionary = typeof en;

// Recursively extract dot-separated translation keys from en.json
type NestedKeyOf<ObjectType extends object> = {
  [Key in keyof ObjectType & string]: ObjectType[Key] extends object
    ? `${Key}.${NestedKeyOf<ObjectType[Key]>}`
    : Key;
}[keyof ObjectType & string];

export type TranslationKey = NestedKeyOf<Dictionary>;

const dictionaries: Record<Language, Dictionary> = {
  en,
  ta,
};

export function getStoredLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  try {
    const stored = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (stored === 'ta' || stored === 'en') {
      return stored;
    }
  } catch {
    // Ignore storage read errors in restricted environments
  }
  return 'en';
}

function resolveKey(dict: Dictionary, key: string): string {
  const parts = key.split('.');
  let current: unknown = dict;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return key;
    }
  }
  return typeof current === 'string' ? current : key;
}

export function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, token) => {
    return vars[token] !== undefined ? String(vars[token]) : `{{${token}}}`;
  });
}

export function translate(
  lang: Language,
  key: TranslationKey | string,
  vars?: Record<string, string | number>
): string {
  const raw = resolveKey(dictionaries[lang], key);
  const fallback = raw === key && lang !== 'en' ? resolveKey(dictionaries.en, key) : raw;
  return interpolate(fallback, vars);
}

interface I18nContextValue {
  lang: Language;
  setLang: (next: Language) => void;
  toggleLang: () => void;
  t: (key: TranslationKey | string, vars?: Record<string, string | number>) => string;
  tCategory: (category: string) => string;
  tPriority: (priority: string) => string;
  tStatus: (status: string) => string;
  tRole: (role: string) => string;
}

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => getStoredLanguage());

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LANG_STORAGE_KEY, lang);
      } catch {
        // Ignore storage write errors
      }
    }
  }, [lang]);

  const setLang = useCallback((next: Language) => {
    setLangState(next);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'en' ? 'ta' : 'en'));
  }, []);

  const t = useCallback(
    (key: TranslationKey | string, vars?: Record<string, string | number>) => translate(lang, key, vars),
    [lang]
  );

  const tCategory = useCallback(
    (category: string) => {
      const key = `categories.${category}`;
      const translated = translate(lang, key);
      return translated === key ? category : translated;
    },
    [lang]
  );

  const tPriority = useCallback(
    (priority: string) => {
      const key = `priorities.${priority}`;
      const translated = translate(lang, key);
      return translated === key ? priority : translated;
    },
    [lang]
  );

  const tStatus = useCallback(
    (status: string) => {
      const key = `statuses.${status}`;
      const translated = translate(lang, key);
      return translated === key ? status : translated;
    },
    [lang]
  );

  const tRole = useCallback(
    (role: string) => {
      const key = `roles.${role}`;
      const translated = translate(lang, key);
      return translated === key ? role : translated;
    },
    [lang]
  );

  return (
    <I18nContext.Provider
      value={{ lang, setLang, toggleLang, t, tCategory, tPriority, tStatus, tRole }}
    >
      {children}
    </I18nContext.Provider>
  );
};

export function useTranslation(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useTranslation must be used within an I18nProvider');
  }
  return ctx;
}
