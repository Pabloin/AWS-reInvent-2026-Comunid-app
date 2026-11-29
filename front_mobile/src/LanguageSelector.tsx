import { useLanguage } from "./translations";

export function LanguageSelector() {
  const { language, setLanguage, copy, t } = useLanguage();
  return (
    <nav className="language-selector" aria-label={copy.language}>
      {(["en", "es", "pt"] as const).map((option) => (
        <button key={option} type="button" lang={option} aria-label={t(`language.${option}`)} aria-pressed={language === option} onClick={() => setLanguage(option)}>
          {option.toUpperCase()}
        </button>
      ))}
    </nav>
  );
}
