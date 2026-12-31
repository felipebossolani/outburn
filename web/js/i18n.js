// All copy comes from i18n/*.json. The simulation never sees a language.
export const LANGUAGES = ['en', 'pt-BR', 'es'];

export function matchLanguage(tag) {
  const wanted = String(tag ?? '').toLowerCase();
  if (!wanted) return null;
  return LANGUAGES.find((l) => l.toLowerCase() === wanted)
    ?? LANGUAGES.find((l) => l.slice(0, 2) === wanted.slice(0, 2)) ?? null;
}

export function pickLanguage({ query, saved, preferred }) {
  for (const tag of [query, saved, ...(preferred ?? [])]) {
    const found = matchLanguage(tag);
    if (found) return found;
  }
  return 'en';
}

export function savedLanguage() {
  try { return localStorage.getItem('outburn.lang'); } catch { return null; }
}

export async function loadCopy(language) {
  const response = await fetch(`i18n/${language}.json`);
  if (!response.ok) throw new Error(`missing copy for ${language}`);
  const copy = await response.json();
  return {
    language,
    text(key, values = {}) {
      if (!(key in copy)) throw new Error(`missing i18n key: ${key}`);
      return copy[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
    },
    number: (value, digits = 0) => new Intl.NumberFormat(language, {
      minimumFractionDigits: digits, maximumFractionDigits: digits,
    }).format(value),
  };
}

/** Fills every [data-i18n] element, the page metadata and the lang attribute. */
export function applyCopy(copy) {
  document.documentElement.lang = copy.language;
  document.title = copy.text('meta.title');
  document.querySelector('meta[name="description"]').content = copy.text('meta.description');
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = copy.text(node.dataset.i18n);
  for (const node of document.querySelectorAll('[data-i18n-label]')) node.setAttribute('aria-label', copy.text(node.dataset.i18nLabel));
}
