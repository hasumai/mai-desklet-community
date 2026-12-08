import english from './locales/en.mjs';
import japanese from './locales/ja.mjs';
import spanish from './locales/es.mjs';

const catalogs = { en: english, ja: japanese, es: spanish };
export const languageKey = 'mai-desklet-ui-language';
export const isLanguage = value => ['zh-CN', 'en', 'ja', 'es'].includes(value);

export function preferredLanguage(languages = []) {
  for (const value of languages) {
    const code = String(value).toLowerCase().split('-')[0];
    if (code === 'zh') return 'zh-CN';
    if (Object.hasOwn(catalogs, code)) return code;
  }
  return 'en';
}

let selectedLanguage;
function readLanguage() {
  if (typeof window === 'undefined') return 'zh-CN';
  try {
    const saved = window.localStorage.getItem(languageKey);
    if (isLanguage(saved)) return saved;
  } catch { /* Read-only profiles can still use the system language. */ }
  return preferredLanguage(window.navigator.languages || [window.navigator.language]);
}

// Each renderer reloads when the preference changes.
export function uiLocale() {
  return selectedLanguage ??= readLanguage();
}

export function messageFor(locale, source, ...values) {
  const key = source.trim();
  const catalog = catalogs[locale];
  const message = catalog && Object.hasOwn(catalog, key)
    ? source.replace(key, () => catalog[key])
    : source;
  return message.replace(/\{(\d+)\}/g, (token, index) =>
    index < values.length ? String(values[index]) : token);
}

// Only pass application-authored labels here. Interpolated values can be user data.
export const uiText = (source, ...values) => messageFor(uiLocale(), source, ...values);

export function regionLocale() {
  if (typeof window === 'undefined') return 'zh-CN';
  const system = window.islandDesktop?.systemRegion || window.navigator.language;
  try { return new Intl.Locale(system).toString(); } catch { return uiLocale(); }
}

export function firstWeekday(preference = 'system', region = regionLocale()) {
  if (preference === 'monday') return 1;
  if (preference === 'sunday') return 0;
  const locale = new Intl.Locale(region);
  const info = locale.getWeekInfo?.() ?? locale.weekInfo;
  return (info?.firstDay ?? (['US','JP','CA','MX'].includes(locale.maximize().region) ? 7 : 1)) % 7;
}

export function timeOptions(preference) {
  if (preference === '12h') return {hour12:true};
  if (preference === '24h') return {hourCycle:'h23'};
  return {};
}

const mlPerUsOunce = 29.5735295625;
export function volumeNumber(ml, unit) {
  return unit === 'oz' ? Number((ml / mlPerUsOunce).toFixed(2)) : ml;
}
export function millilitres(value, unit) {
  return Math.round(unit === 'oz' ? value * mlPerUsOunce : value);
}
