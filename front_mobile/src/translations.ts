import { useSyncExternalStore } from "react";
import es from "./locales/es.json";
import en from "./locales/en.json";
import pt from "./locales/pt.json";

export type Language = "es" | "en" | "pt";
const catalogs: Record<Language, Record<string, string>> = { es, en, pt };
const languageKey = "comunid:language";
const eventName = "comunid-language";
function storedLanguage(): Language {
  try { const value = localStorage.getItem(languageKey); return value === "en" || value === "pt" ? value : "es"; } catch { return "es"; }
}
let language = storedLanguage();
export const getLanguage = () => language;
const sourceByTranslation = new Map<string, string>();
for (const catalog of Object.values(catalogs)) for (const [source, value] of Object.entries(catalog)) sourceByTranslation.set(value, source);
export function t(source: string, values: Record<string, string | number> = {}): string {
  const key = catalogs.es[source] !== undefined ? source : sourceByTranslation.get(source) || source;
  return (catalogs[language][key] || source).replace(/\{(\w+)\}/g, (match, name: string) => values[name] === undefined ? match : String(values[name]));
}
function updateDocumentLanguage() {
  document.documentElement.lang = language === "pt" ? "pt-BR" : language;
  document.querySelector('meta[name="description"]')?.setAttribute("content", t("Descubrí a las personas que hacen tu comunidad."));
}
export function setLanguage(value: Language) {
  language = value;
  try { localStorage.setItem(languageKey, value); } catch { /* Language still works for this session. */ }
  updateDocumentLanguage();
  window.dispatchEvent(new Event(eventName));
}
function subscribe(notify: () => void) {
  const sync = () => { language = storedLanguage(); updateDocumentLanguage(); notify(); };
  window.addEventListener(eventName, notify);
  window.addEventListener("storage", sync);
  return () => { window.removeEventListener(eventName, notify); window.removeEventListener("storage", sync); };
}
export function useLanguage() {
  const current = useSyncExternalStore(subscribe, () => language, () => language);
  return { language: current, setLanguage, t,
    copy: { community: t("ui.community"), adventure: t("ui.adventure"), intro: t("ui.intro"), start: t("ui.start"), discover: t("ui.discover"), scan: t("ui.scan"), passport: t("ui.passport"), language: t("ui.language") },
    text: { chooseCountry: t("badge.chooseCountry"), badgeMissing: t("badge.badgeMissing"), myQr: t("badge.myQr"), myBadge: t("badge.myBadge"), showQr: t("badge.showQr"), localQrPreview: t("badge.localQrPreview") },
  };
}
if (typeof document !== "undefined") updateDocumentLanguage();
